"use server";

import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { db, nextRef } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notifyTenant, sendEmail } from "@/lib/notify";
import { saveUpload } from "@/lib/storage";
import { completePayment, failPayment } from "@/lib/payments";
import { createLeaseInvoice, generateInvoicesForPeriod, reallocate, dueDateFor } from "@/lib/billing";
import { getSettings } from "@/lib/settings";
import { periodOf, fmtPeriod, zmw } from "@/lib/format";
import { attempt, str, optStr, num, date, need, file, UserError, go } from "./util";

const back = (fd: FormData, fallback: string) => str(fd, "back") || fallback;

/* ───────────────────────── Properties & units ───────────────────────── */

export async function createPropertyAction(fd: FormData) {
  const user = await requireStaff();
  let id = "";
  await attempt("/manager/properties", async () => {
    const p = await db.property.create({
      data: {
        name: need(str(fd, "name"), "Property name"),
        location: need(str(fd, "location"), "Location"),
        address: str(fd, "address"),
        type: str(fd, "type") || "Retail Mall",
        description: str(fd, "description"),
        managementSince: date(fd, "managementSince", false) ?? new Date(),
        imagePath: await saveUpload(file(fd, "image"), "properties", [".png", ".jpg", ".jpeg", ".webp"]),
      },
    });
    id = p.id;
    await audit(user.id, "PROPERTY_CREATED", `Property:${p.id}`, p.name);
    return `/manager/properties/${id}`;
  }, "Property created. Add its units/shops below.");
}

export async function updatePropertyAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  await attempt(`/manager/properties/${id}`, async () => {
    const image = await saveUpload(file(fd, "image"), "properties", [".png", ".jpg", ".jpeg", ".webp"]);
    await db.property.update({
      where: { id },
      data: {
        name: need(str(fd, "name"), "Property name"),
        location: need(str(fd, "location"), "Location"),
        address: str(fd, "address"),
        type: str(fd, "type"),
        description: str(fd, "description"),
        status: str(fd, "status") || "ACTIVE",
        managementSince: date(fd, "managementSince"),
        ...(image ? { imagePath: image } : {}),
      },
    });
    await audit(user.id, "PROPERTY_UPDATED", `Property:${id}`);
  }, "Property updated");
}

export async function addUnitAction(fd: FormData) {
  const user = await requireStaff();
  const propertyId = str(fd, "propertyId");
  await attempt(`/manager/properties/${propertyId}`, async () => {
    const u = await db.unit.create({
      data: {
        propertyId,
        code: need(str(fd, "code"), "Shop number").toUpperCase(),
        sqm: num(fd, "sqm", { min: 0.01 }),
        monthlyRent: num(fd, "monthlyRent"),
        serviceCharge: num(fd, "serviceCharge"),
      },
    });
    await audit(user.id, "UNIT_CREATED", `Unit:${u.id}`, u.code);
  }, "Unit added");
}

export async function updateUnitAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  const u = await db.unit.findUniqueOrThrow({ where: { id } });
  await attempt(`/manager/properties/${u.propertyId}`, async () => {
    await db.unit.update({
      where: { id },
      data: { code: need(str(fd, "code"), "Shop number").toUpperCase(), sqm: num(fd, "sqm", { min: 0.01 }), monthlyRent: num(fd, "monthlyRent"), serviceCharge: num(fd, "serviceCharge") },
    });
    await audit(user.id, "UNIT_UPDATED", `Unit:${id}`);
  }, "Unit updated (existing leases keep their agreed rent)");
}

export async function deleteUnitAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  const u = await db.unit.findUniqueOrThrow({ where: { id }, include: { _count: { select: { leases: true } } } });
  await attempt(`/manager/properties/${u.propertyId}`, async () => {
    if (u._count.leases > 0) throw new UserError("This unit has lease history and cannot be deleted");
    await db.unit.delete({ where: { id } });
    await audit(user.id, "UNIT_DELETED", `Unit:${id}`, u.code);
  }, "Unit deleted");
}

/* ───────────────────────── Tenants & leases ───────────────────────── */

function tempPassword() {
  return crypto.randomBytes(6).toString("base64url");
}

async function createLease(tenantId: string, fd: FormData) {
  const unitId = need(str(fd, "unitId"), "Unit");
  const unit = await db.unit.findUniqueOrThrow({ where: { id: unitId } });
  const active = await db.lease.findFirst({ where: { unitId, status: "ACTIVE" } });
  if (active) throw new UserError(`Shop ${unit.code} already has an active lease`);
  const startDate = date(fd, "startDate");
  const endDate = date(fd, "endDate");
  if (endDate <= startDate) throw new UserError("Lease end date must be after the start date");
  const rentRaw = str(fd, "monthlyRent");
  const scRaw = str(fd, "serviceCharge");
  const lease = await db.lease.create({
    data: {
      agreementNo: await nextRef("lease", "LSE"),
      tenantId,
      unitId,
      startDate,
      endDate,
      monthlyRent: rentRaw ? num(fd, "monthlyRent") : unit.monthlyRent,
      serviceCharge: scRaw ? num(fd, "serviceCharge") : unit.serviceCharge,
      documentPath: await saveUpload(file(fd, "document"), "leases", [".pdf", ".png", ".jpg", ".jpeg"]),
    },
  });
  // Bill the current month immediately if the lease has started.
  const now = new Date();
  if (startDate <= now && endDate >= now) await createLeaseInvoice(lease.id, periodOf(now));
  return lease;
}

export async function createTenantAction(fd: FormData) {
  const user = await requireStaff();
  const backTo = back(fd, "/manager/properties");
  await attempt(backTo, async () => {
    const email = need(str(fd, "email"), "Email").toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new UserError("Enter a valid email address");
    if (await db.user.findUnique({ where: { email } })) throw new UserError("A user with that email already exists");
    const password = str(fd, "password") || tempPassword();
    if (password.length < 8) throw new UserError("Password must be at least 8 characters");

    const tenant = await db.tenant.create({
      data: {
        accountNo: await nextRef("tenant", "TEN", 6),
        businessName: need(str(fd, "businessName"), "Business name"),
        businessType: str(fd, "businessType"),
        contactPerson: str(fd, "contactPerson"),
        primaryPhone: str(fd, "primaryPhone"),
        altPhone: str(fd, "altPhone"),
        email,
        since: date(fd, "startDate", false) ?? new Date(),
      },
    });
    await db.user.create({
      data: { email, name: str(fd, "contactPerson") || tenant.businessName, role: "TENANT", tenantId: tenant.id, passwordHash: await bcrypt.hash(password, 10) },
    });
    if (str(fd, "unitId")) {
      try {
        await createLease(tenant.id, fd);
      } catch (e) {
        await db.tenant.delete({ where: { id: tenant.id } }); // roll back (cascades to user)
        throw e;
      }
    }

    const s = await getSettings();
    await sendEmail(
      email,
      "Your Realty Project Sales tenant portal account",
      `Welcome ${tenant.businessName}!\n\nYour tenant portal is ready.\nLogin: ${process.env.APP_URL ?? ""}/login\nEmail: ${email}\nTemporary password: ${password}\n\nPlease change your password after first login.\n\n${s.companyName}\n${s.companyPhone1}`,
    );
    await audit(user.id, "TENANT_CREATED", `Tenant:${tenant.id}`, tenant.businessName);
    return `/manager/tenants/${tenant.id}?ok=${encodeURIComponent(`Tenant created. Login details emailed to ${email}${str(fd, "password") ? "" : ` (temporary password: ${password})`}`)}`;
  });
}

export async function updateTenantAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  await attempt(`/manager/tenants/${id}`, async () => {
    const email = need(str(fd, "email"), "Email").toLowerCase();
    const clash = await db.user.findFirst({ where: { email, NOT: { tenantId: id } } });
    if (clash) throw new UserError("Another user already uses that email");
    await db.tenant.update({
      where: { id },
      data: {
        businessName: need(str(fd, "businessName"), "Business name"),
        businessType: str(fd, "businessType"),
        contactPerson: str(fd, "contactPerson"),
        primaryPhone: str(fd, "primaryPhone"),
        altPhone: str(fd, "altPhone"),
        email,
        status: str(fd, "status") || "ACTIVE",
      },
    });
    await db.user.updateMany({ where: { tenantId: id }, data: { email, active: str(fd, "status") !== "INACTIVE" } });
    await audit(user.id, "TENANT_UPDATED", `Tenant:${id}`);
  }, "Tenant updated");
}

export async function addLeaseAction(fd: FormData) {
  const user = await requireStaff();
  const tenantId = str(fd, "tenantId");
  await attempt(`/manager/tenants/${tenantId}`, async () => {
    const l = await createLease(tenantId, fd);
    await audit(user.id, "LEASE_CREATED", `Lease:${l.id}`);
  }, "Lease added");
}

export async function uploadLeaseDocAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "leaseId");
  const lease = await db.lease.findUniqueOrThrow({ where: { id } });
  await attempt(`/manager/tenants/${lease.tenantId}`, async () => {
    const path = await saveUpload(file(fd, "document"), "leases", [".pdf", ".png", ".jpg", ".jpeg"]);
    if (!path) throw new UserError("Choose a file to upload");
    await db.lease.update({ where: { id }, data: { documentPath: path } });
    await audit(user.id, "LEASE_DOC_UPLOADED", `Lease:${id}`);
  }, "Lease agreement uploaded");
}

export async function endLeaseAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "leaseId");
  const lease = await db.lease.findUniqueOrThrow({ where: { id } });
  await attempt(`/manager/tenants/${lease.tenantId}`, async () => {
    await db.lease.update({ where: { id }, data: { status: "TERMINATED", endDate: date(fd, "endDate", false) ?? new Date() } });
    await audit(user.id, "LEASE_TERMINATED", `Lease:${id}`);
  }, "Lease terminated; the unit is now vacant");
}

export async function renewLeaseAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "leaseId");
  const lease = await db.lease.findUniqueOrThrow({ where: { id } });
  await attempt(`/manager/tenants/${lease.tenantId}`, async () => {
    const endDate = date(fd, "endDate");
    if (endDate <= lease.endDate) throw new UserError("New end date must be after the current end date");
    await db.lease.update({
      where: { id },
      data: { endDate, status: "ACTIVE", monthlyRent: num(fd, "monthlyRent"), serviceCharge: num(fd, "serviceCharge") },
    });
    await audit(user.id, "LEASE_RENEWED", `Lease:${id}`, endDate.toISOString());
  }, "Lease updated");
}

export async function sendTenantMessageAction(fd: FormData) {
  const user = await requireStaff();
  const tenantId = str(fd, "tenantId");
  await attempt(`/manager/tenants/${tenantId}`, async () => {
    const title = need(str(fd, "title"), "Title");
    const body = need(str(fd, "message"), "Message");
    await notifyTenant(tenantId, { title, body, link: "/tenant/notifications", email: true });
    await audit(user.id, "TENANT_MESSAGED", `Tenant:${tenantId}`, title);
  }, "Notice sent to tenant (portal + email)");
}

/* ───────────────────────── Money ───────────────────────── */

export async function recordPaymentAction(fd: FormData) {
  const user = await requireStaff();
  const tenantId = str(fd, "tenantId");
  await attempt(back(fd, `/manager/tenants/${tenantId}`), async () => {
    const amount = num(fd, "amount", { min: 0.01 });
    const method = str(fd, "method");
    if (!["CASH", "CHEQUE", "BANK_TRANSFER", "MOBILE_MONEY", "VISA", "OTHER"].includes(method)) throw new UserError("Choose a payment method");
    const p = await db.payment.create({
      data: {
        tenantId,
        amount,
        method,
        channel: "MANUAL",
        reference: str(fd, "reference"),
        notes: str(fd, "notes"),
        status: "PENDING",
        recordedById: user.id,
      },
    });
    const paidAt = date(fd, "paidAt", false);
    await completePayment(p.id, { byUserId: user.id });
    if (paidAt) {
      await db.payment.update({ where: { id: p.id }, data: { paidAt } });
      await reallocate(tenantId);
    }
  }, "Payment recorded and receipt issued");
}

export async function confirmPaymentAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "paymentId");
  await attempt(back(fd, "/manager/accounts"), async () => {
    await completePayment(id, { byUserId: user.id });
  }, "Payment confirmed and receipt issued");
}

export async function rejectPaymentAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "paymentId");
  await attempt(back(fd, "/manager/accounts"), async () => {
    const p = await failPayment(id, str(fd, "reason") || "Not received");
    await notifyTenant(p.tenantId, { title: "Payment not confirmed", body: `Your ${p.method.replace("_", " ").toLowerCase()} of ${zmw(p.amount)} (ref ${p.reference}) could not be matched. Please contact us.`, link: "/tenant/account?tab=payments", email: true });
    await audit(user.id, "PAYMENT_REJECTED", `Payment:${id}`);
  }, "Payment marked as not received");
}

export async function reversePaymentAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "paymentId");
  const p = await db.payment.findUniqueOrThrow({ where: { id } });
  await attempt(`/manager/tenants/${p.tenantId}`, async () => {
    const reason = need(str(fd, "reason"), "Reason");
    await db.payment.update({ where: { id }, data: { status: "FAILED", notes: `Reversed: ${reason}` } });
    await reallocate(p.tenantId);
    await audit(user.id, "PAYMENT_REVERSED", `Payment:${id}`, reason);
  }, "Payment reversed");
}

export async function createInvoiceAction(fd: FormData) {
  const user = await requireStaff();
  const tenantId = str(fd, "tenantId");
  await attempt(`/manager/tenants/${tenantId}`, async () => {
    const s = await getSettings();
    const period = str(fd, "period") || periodOf();
    const leaseId = optStr(fd, "leaseId");
    const inv = await db.invoice.create({
      data: {
        number: await nextRef("invoice", "INV", 4, true),
        tenantId,
        leaseId,
        period,
        description: need(str(fd, "description"), "Description"),
        amount: num(fd, "amount", { min: 0.01 }),
        dueDate: date(fd, "dueDate", false) ?? dueDateFor(period, Number(s.invoiceDueDay)),
      },
    }).catch((e) => {
      if (e.code === "P2002") throw new UserError("That lease already has an invoice for this period. Leave the lease blank for a separate charge.");
      throw e;
    });
    await reallocate(tenantId);
    await notifyTenant(tenantId, { title: `New invoice ${inv.number}`, body: `${inv.description}: ${zmw(inv.amount)}`, link: "/tenant/account", email: true });
    await audit(user.id, "INVOICE_CREATED", `Invoice:${inv.id}`);
  }, "Invoice issued");
}

export async function voidInvoiceAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "invoiceId");
  const inv = await db.invoice.findUniqueOrThrow({ where: { id } });
  await attempt(`/manager/tenants/${inv.tenantId}`, async () => {
    await db.invoice.update({ where: { id }, data: { status: "VOID", amountPaid: 0, paidAt: null } });
    await reallocate(inv.tenantId);
    await audit(user.id, "INVOICE_VOIDED", `Invoice:${id}`, inv.number);
  }, `Invoice ${inv.number} voided`);
}

export async function generateInvoicesAction(fd: FormData) {
  const user = await requireStaff();
  const period = str(fd, "period") || periodOf();
  await attempt(back(fd, "/manager/accounts"), async () => {
    const n = await generateInvoicesForPeriod(period);
    await audit(user.id, "INVOICES_GENERATED", `Period:${period}`, `${n} created`);
    // The return address usually carries ?period=…, so append with the right separator.
    const dest = back(fd, "/manager/accounts");
    return `${dest}${dest.includes("?") ? "&" : "?"}ok=${encodeURIComponent(`${n} invoice(s) generated for ${fmtPeriod(period)}`)}`;
  });
}

/* ───────────────────────── Notices & queries ───────────────────────── */

export async function createNoticeAction(fd: FormData) {
  const user = await requireStaff();
  await attempt(back(fd, "/manager/notices"), async () => {
    const propertyId = optStr(fd, "propertyId");
    const n = await db.notice.create({
      data: {
        number: await nextRef("notice", "NP", 3),
        title: need(str(fd, "title"), "Title"),
        type: need(str(fd, "type"), "Type"),
        message: need(str(fd, "message"), "Message"),
        propertyId,
        audience: str(fd, "audience") || "ALL_TENANTS",
        publishedAt: date(fd, "publishedAt", false) ?? new Date(),
        expiresAt: date(fd, "expiresAt", false),
        attachmentPath: await saveUpload(file(fd, "attachment"), "notices"),
        createdById: user.id,
      },
    });
    // Notify affected tenants
    const tenants = await db.tenant.findMany({
      where: { status: "ACTIVE", leases: { some: { status: "ACTIVE", ...(propertyId ? { unit: { propertyId } } : {}) } } },
      select: { id: true },
    });
    let targets = tenants.map((t) => t.id);
    if (n.audience === "IN_ARREARS") {
      const { overdueByTenant } = await import("@/lib/billing");
      const bal = await overdueByTenant();
      targets = targets.filter((id) => (bal.get(id) ?? 0) > 0);
    }
    await Promise.all(targets.map((id) => notifyTenant(id, { title: `Notice: ${n.title}`, body: n.message.slice(0, 300), link: "/tenant/notices", email: true })));
    await audit(user.id, "NOTICE_PUBLISHED", `Notice:${n.id}`, `${n.title} → ${targets.length} tenants`);
  }, "Notice published and tenants notified");
}

export async function updateNoticeAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  await attempt(back(fd, "/manager/notices"), async () => {
    await db.notice.update({
      where: { id },
      data: { title: need(str(fd, "title"), "Title"), message: need(str(fd, "message"), "Message"), type: str(fd, "type"), expiresAt: date(fd, "expiresAt", false) },
    });
    await audit(user.id, "NOTICE_UPDATED", `Notice:${id}`);
  }, "Notice updated");
}

export async function setNoticeStatusAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  const status = str(fd, "status");
  await attempt(back(fd, "/manager/notices"), async () => {
    if (status === "DELETE") {
      await db.notice.delete({ where: { id } });
    } else {
      await db.notice.update({ where: { id }, data: { status: status === "ARCHIVED" ? "ARCHIVED" : "ACTIVE" } });
    }
    await audit(user.id, `NOTICE_${status}`, `Notice:${id}`);
  }, status === "DELETE" ? "Notice deleted" : "Notice updated");
}

export async function respondQueryAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "queryId");
  await attempt(back(fd, `/manager/queries/${id}`), async () => {
    const q = await db.query.findUniqueOrThrow({ where: { id } });
    const message = str(fd, "message");
    const status = str(fd, "status") || q.status;
    const priority = str(fd, "priority") || q.priority;
    if (!message && status === q.status && priority === q.priority) throw new UserError("Write a response or change the status");
    if (message) await db.queryReply.create({ data: { queryId: id, authorId: user.id, message } });
    await db.query.update({ where: { id }, data: { status, priority } });
    if (message || status !== q.status) {
      await notifyTenant(q.tenantId, {
        title: `Update on your query ${q.ref}`,
        body: message ? message.slice(0, 300) : `Status changed to ${status.replace("_", " ").toLowerCase()}.`,
        link: `/tenant/queries/${id}`,
        email: true,
      });
    }
    await audit(user.id, "QUERY_RESPONDED", `Query:${id}`, status);
  }, "Query updated and tenant notified");
}

export async function staffLogQueryAction(fd: FormData) {
  const user = await requireStaff();
  const tenantId = str(fd, "tenantId");
  await attempt(back(fd, `/manager/tenants/${tenantId}`), async () => {
    const lease = await db.lease.findFirst({ where: { tenantId }, include: { unit: true }, orderBy: { startDate: "desc" } });
    const q = await db.query.create({
      data: {
        ref: await nextRef("query", "QRY"),
        tenantId,
        propertyId: lease?.unit.propertyId,
        type: str(fd, "type") || "General",
        subject: need(str(fd, "subject"), "Subject"),
        message: need(str(fd, "message"), "Details"),
        priority: str(fd, "priority") || "MEDIUM",
      },
    });
    await audit(user.id, "QUERY_LOGGED", `Query:${q.id}`);
  }, "Query logged on behalf of tenant");
}

/* ───────────────────────── Approvals ───────────────────────── */

export async function decideChangeRequestAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  const decision = str(fd, "decision");
  await attempt("/manager/approvals", async () => {
    const cr = await db.changeRequest.findUniqueOrThrow({ where: { id } });
    if (cr.status !== "PENDING") throw new UserError("This request was already decided");
    if (decision === "APPROVED") {
      if (cr.field === "email") {
        const email = cr.newValue.toLowerCase();
        if (await db.user.findUnique({ where: { email } })) throw new UserError("That email is already in use by another account");
        await db.tenant.update({ where: { id: cr.tenantId }, data: { email } });
        await db.user.updateMany({ where: { tenantId: cr.tenantId }, data: { email } });
      } else if (cr.field === "businessName" || cr.field === "businessType") {
        await db.tenant.update({ where: { id: cr.tenantId }, data: { [cr.field]: cr.newValue } });
      }
    }
    await db.changeRequest.update({ where: { id }, data: { status: decision === "APPROVED" ? "APPROVED" : "DECLINED", reviewedById: user.id, reviewedAt: new Date() } });
    await notifyTenant(cr.tenantId, {
      title: `Change request ${decision === "APPROVED" ? "approved" : "declined"}`,
      body: `Your request to change ${cr.field} to "${cr.newValue}" was ${decision === "APPROVED" ? "approved" : "declined"}.${str(fd, "note") ? ` Note: ${str(fd, "note")}` : ""}`,
      link: "/tenant/details",
      email: true,
    });
    await audit(user.id, `CHANGE_${decision}`, `ChangeRequest:${id}`);
  }, decision === "APPROVED" ? "Change approved and applied" : "Change declined");
}

/* ───────────────────────── Compliance & ledger ───────────────────────── */

export async function upsertComplianceAction(fd: FormData) {
  const user = await requireStaff();
  const propertyId = str(fd, "propertyId");
  await attempt(back(fd, `/manager/properties/${propertyId}/finance`), async () => {
    const complianceTypeId = need(str(fd, "complianceTypeId"), "Compliance requirement");
    const cert = await saveUpload(file(fd, "certificate"), "compliance");
    const data = {
      status: str(fd, "status") || "PENDING",
      dueDate: date(fd, "dueDate"),
      notes: str(fd, "notes"),
      ...(cert ? { certificatePath: cert } : {}),
    };
    await db.complianceRecord.upsert({
      where: { propertyId_complianceTypeId: { propertyId, complianceTypeId } },
      create: { propertyId, complianceTypeId, ...data },
      update: data,
    });
    await audit(user.id, "COMPLIANCE_UPDATED", `Property:${propertyId}`, complianceTypeId);
  }, "Compliance record saved");
}

export async function deleteComplianceAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  const r = await db.complianceRecord.findUniqueOrThrow({ where: { id } });
  await attempt(`/manager/properties/${r.propertyId}/finance`, async () => {
    await db.complianceRecord.delete({ where: { id } });
    await audit(user.id, "COMPLIANCE_DELETED", `Property:${r.propertyId}`);
  }, "Compliance record removed");
}

export async function addLedgerEntryAction(fd: FormData) {
  const user = await requireStaff();
  const propertyId = str(fd, "propertyId");
  await attempt(back(fd, `/manager/properties/${propertyId}/finance`), async () => {
    const kind = str(fd, "kind") === "INCOME" ? "INCOME" : "EXPENSE";
    const e = await db.ledgerEntry.create({
      data: {
        propertyId,
        kind,
        period: str(fd, "period") || periodOf(),
        category: need(str(fd, "category"), "Category"),
        description: str(fd, "description") || str(fd, "category"),
        amount: num(fd, "amount", { min: 0.01 }),
      },
    });
    await audit(user.id, "LEDGER_ENTRY", `Property:${propertyId}`, `${kind} ${e.amount}`);
  }, "Entry recorded");
}

export async function deleteLedgerEntryAction(fd: FormData) {
  const user = await requireStaff();
  const id = str(fd, "id");
  const e = await db.ledgerEntry.findUniqueOrThrow({ where: { id } });
  await db.ledgerEntry.delete({ where: { id } });
  await audit(user.id, "LEDGER_ENTRY_DELETED", `Property:${e.propertyId}`);
  go(back(fd, `/manager/properties/${e.propertyId}/finance`), { ok: "Entry removed" });
}
