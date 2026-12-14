"use server";

import { db, nextRef } from "@/lib/db";
import { requireTenant } from "@/lib/auth";
import { notifyStaff } from "@/lib/notify";
import { audit } from "@/lib/audit";
import { getProvider, completePayment, failPayment, onlinePaymentsEnabled, sandboxPaymentsAllowed } from "@/lib/payments";
import { tenantBalance } from "@/lib/billing";
import { attempt, go, str, num, need, UserError } from "./util";

const EDITABLE_CONTACT = ["contactPerson", "primaryPhone", "altPhone"] as const;
const APPROVAL_FIELDS: Record<string, string> = { businessName: "Business Name", businessType: "Business Type", email: "Email Address" };

export async function updateContactAction(fd: FormData) {
  const { user, tenant } = await requireTenant();
  await attempt("/tenant/details", async () => {
    const data: Record<string, string> = {};
    for (const k of EDITABLE_CONTACT) data[k] = str(fd, k);
    if (!data.primaryPhone) throw new UserError("Primary contact number is required");
    await db.tenant.update({ where: { id: tenant.id }, data });
    await audit(user.id, "CONTACT_UPDATED", `Tenant:${tenant.id}`, JSON.stringify(data));
  }, "Contact information updated");
}

export async function requestChangeAction(fd: FormData) {
  const { user, tenant } = await requireTenant();
  await attempt("/tenant/details", async () => {
    const field = str(fd, "field");
    if (!(field in APPROVAL_FIELDS)) throw new UserError("Choose a field to change");
    const newValue = need(str(fd, "newValue"), "New value");
    const oldValue = String(tenant[field as keyof typeof tenant] ?? "");
    if (newValue === oldValue) throw new UserError("The new value is the same as the current value");
    const pending = await db.changeRequest.findFirst({ where: { tenantId: tenant.id, field, status: "PENDING" } });
    if (pending) throw new UserError(`You already have a pending request for ${APPROVAL_FIELDS[field]}`);
    await db.changeRequest.create({ data: { tenantId: tenant.id, field, oldValue, newValue, reason: str(fd, "reason") } });
    await notifyStaff({
      title: `Change request: ${tenant.businessName}`,
      body: `${APPROVAL_FIELDS[field]}: "${oldValue}" → "${newValue}"`,
      link: "/manager/approvals",
    });
    await audit(user.id, "CHANGE_REQUESTED", `Tenant:${tenant.id}`, `${field} -> ${newValue}`);
  }, "Change request sent. You will be notified once the property manager decides.");
}

export async function submitQueryAction(fd: FormData) {
  const { user, tenant } = await requireTenant();
  await attempt("/tenant/notices", async () => {
    const type = need(str(fd, "type"), "Query type");
    const message = need(str(fd, "message"), "Message");
    const subject = str(fd, "subject") || message.slice(0, 60);
    const unitId = str(fd, "unitId");
    const lease = await db.lease.findFirst({
      where: { tenantId: tenant.id, ...(unitId ? { unitId } : {}) },
      include: { unit: true },
      orderBy: { startDate: "desc" },
    });
    const q = await db.query.create({
      data: {
        ref: await nextRef("query", "QRY"),
        tenantId: tenant.id,
        propertyId: lease?.unit.propertyId,
        type,
        subject,
        message,
        priority: ["Maintenance", "Security", "Emergency"].includes(type) ? "HIGH" : type === "Billing" ? "MEDIUM" : "LOW",
      },
    });
    await notifyStaff({ title: `New query ${q.ref}: ${tenant.businessName}`, body: subject, link: `/manager/queries/${q.id}`, email: true });
    await audit(user.id, "QUERY_CREATED", `Query:${q.id}`);
  }, "Your query has been submitted. Reference numbers are shown under My Queries.");
}

export async function tenantReplyAction(fd: FormData) {
  const { user, tenant } = await requireTenant();
  const id = str(fd, "queryId");
  await attempt(`/tenant/queries/${id}`, async () => {
    const q = await db.query.findFirst({ where: { id, tenantId: tenant.id } });
    if (!q) throw new UserError("Query not found");
    const message = need(str(fd, "message"), "Message");
    await db.queryReply.create({ data: { queryId: q.id, authorId: user.id, message } });
    if (q.status === "RESOLVED") await db.query.update({ where: { id: q.id }, data: { status: "OPEN" } });
    else await db.query.update({ where: { id: q.id }, data: { updatedAt: new Date() } });
    await notifyStaff({ title: `Reply on ${q.ref}`, body: `${tenant.businessName}: ${message.slice(0, 120)}`, link: `/manager/queries/${q.id}` });
  }, "Reply sent");
}

export async function reportSalesAction(fd: FormData) {
  const { tenant } = await requireTenant();
  await attempt("/tenant/details", async () => {
    const period = str(fd, "period");
    if (!/^\d{4}-\d{2}$/.test(period)) throw new UserError("Choose a month");
    const amount = num(fd, "amount");
    await db.salesReport.upsert({
      where: { tenantId_period: { tenantId: tenant.id, period } },
      create: { tenantId: tenant.id, period, amount },
      update: { amount },
    });
  }, "Sales figure saved");
}

/** Starts a payment. Card/mobile go to the gateway; bank transfer shows instructions. */
export async function startPaymentAction(fd: FormData) {
  const { user, tenant } = await requireTenant();
  let dest = "/tenant/pay";
  await attempt("/tenant/pay", async () => {
    const choice = str(fd, "amountChoice");
    const balance = await tenantBalance(tenant.id);
    let amount: number;
    if (choice === "full") amount = balance;
    else if (choice === "current") amount = num(fd, "currentAmount");
    else amount = num(fd, "otherAmount");
    amount = Math.round(amount * 100) / 100;
    if (!(amount > 0)) throw new UserError("Enter an amount greater than zero");
    if (amount > 10_000_000) throw new UserError("Amount too large");

    const method = str(fd, "method");
    if (!["VISA", "BANK_TRANSFER", "MOBILE_MONEY"].includes(method)) throw new UserError("Choose a payment method");
    if (method !== "BANK_TRANSFER" && !onlinePaymentsEnabled()) throw new UserError("Card and mobile money payments are not available yet. Please pay by bank transfer.");
    const reference = need(str(fd, "reference"), "Payment reference");
    const phone = str(fd, "phone");
    if (method === "MOBILE_MONEY" && !/^\+?\d[\d\s]{8,14}$/.test(phone)) throw new UserError("Enter the mobile money number to charge");

    const payment = await db.payment.create({
      data: { tenantId: tenant.id, amount, method, reference, phone: phone || null, status: "PENDING", channel: "ONLINE" },
    });
    await audit(user.id, "PAYMENT_STARTED", `Payment:${payment.id}`, `${amount} ${method}`);

    if (method === "BANK_TRANSFER") {
      dest = `/tenant/pay/bank/${payment.id}`;
      return dest;
    }
    const res = await getProvider().initiate({ paymentId: payment.id, amount, method: method as "VISA" | "MOBILE_MONEY", phone, email: tenant.email, reference });
    await db.payment.update({ where: { id: payment.id }, data: { providerRef: res.providerRef } });
    dest = res.redirectUrl;
    return dest;
  });
}

/** Sandbox gateway confirmation (only active when PAYMENT_PROVIDER=sandbox). */
export async function sandboxCompleteAction(fd: FormData) {
  const { tenant } = await requireTenant();
  if ((process.env.PAYMENT_PROVIDER || "sandbox") !== "sandbox" || !sandboxPaymentsAllowed()) go("/tenant/pay", { error: "Sandbox payments are disabled" });
  const id = str(fd, "paymentId");
  const p = await db.payment.findFirst({ where: { id, tenantId: tenant.id } });
  if (!p) go("/tenant/pay", { error: "Payment not found" });
  if (str(fd, "outcome") === "success") {
    const done = await completePayment(p.id);
    go(`/tenant/pay/done/${done.id}`);
  }
  await failPayment(p.id, "Cancelled by user");
  go("/tenant/pay", { error: "Payment was cancelled. No money was taken." });
}

/** Tenant confirms they've made a bank transfer; a manager verifies against the bank statement. */
export async function bankTransferSubmittedAction(fd: FormData) {
  const { tenant } = await requireTenant();
  const id = str(fd, "paymentId");
  const p = await db.payment.findFirst({ where: { id, tenantId: tenant.id, status: "PENDING" } });
  if (!p) go("/tenant/pay", { error: "Payment not found" });
  await db.payment.update({ where: { id }, data: { notes: `Tenant reports transfer made. Bank ref: ${str(fd, "bankRef") || "—"}` } });
  await notifyStaff({
    title: `Bank transfer to verify: ${tenant.businessName}`,
    body: `ZMW ${p.amount.toLocaleString()} – ref ${p.reference}`,
    link: "/manager/accounts#pending",
    email: true,
  });
  go("/tenant/account?tab=payments", { ok: "Thank you. Your transfer will be confirmed by the property manager once it reflects, and a receipt will be issued." });
}

export async function cancelPendingPaymentAction(fd: FormData) {
  const { tenant } = await requireTenant();
  const id = str(fd, "paymentId");
  const p = await db.payment.findFirst({ where: { id, tenantId: tenant.id, status: "PENDING" } });
  if (p) await failPayment(p.id, "Cancelled by tenant");
  go("/tenant/account?tab=payments", { ok: "Pending payment cancelled" });
}
