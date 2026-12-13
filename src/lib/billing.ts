import { db, nextRef } from "./db";
import { fmtPeriod, periodOf, zmw } from "./format";
import { notifyTenant, notifyStaff } from "./notify";
import { getSettings, flag } from "./settings";

const DAY = 24 * 60 * 60 * 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Due date for a period: configured day of month, clamped to month length. */
export function dueDateFor(period: string, dueDay: number) {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return new Date(y, m - 1, Math.min(dueDay, last), 23, 59, 59);
}

/** Positive = arrears owed; negative = credit (paid ahead). */
export async function tenantBalance(tenantId: string) {
  const [inv, pay] = await Promise.all([
    db.invoice.aggregate({ where: { tenantId, status: { not: "VOID" } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { tenantId, status: "COMPLETED" }, _sum: { amount: true } }),
  ]);
  return round2((inv._sum.amount ?? 0) - (pay._sum.amount ?? 0));
}

/** Arrears = unpaid amounts on invoices whose due date has passed. */
export async function overdueAmount(tenantId: string) {
  const invs = await db.invoice.findMany({
    where: { tenantId, status: { in: ["UNPAID", "PARTIAL"] }, dueDate: { lt: new Date() } },
    select: { amount: true, amountPaid: true },
  });
  return round2(invs.reduce((s, i) => s + i.amount - i.amountPaid, 0));
}

export async function overdueByTenant() {
  const invs = await db.invoice.findMany({
    where: { status: { in: ["UNPAID", "PARTIAL"] }, dueDate: { lt: new Date() } },
    select: { tenantId: true, amount: true, amountPaid: true },
  });
  const map = new Map<string, number>();
  for (const i of invs) map.set(i.tenantId, round2((map.get(i.tenantId) ?? 0) + i.amount - i.amountPaid));
  return map;
}

export async function balancesByTenant() {
  const [inv, pay] = await Promise.all([
    db.invoice.groupBy({ by: ["tenantId"], where: { status: { not: "VOID" } }, _sum: { amount: true } }),
    db.payment.groupBy({ by: ["tenantId"], where: { status: "COMPLETED" }, _sum: { amount: true } }),
  ]);
  const map = new Map<string, number>();
  for (const i of inv) map.set(i.tenantId, i._sum.amount ?? 0);
  for (const p of pay) map.set(p.tenantId, (map.get(p.tenantId) ?? 0) - (p._sum.amount ?? 0));
  for (const [k, v] of map) map.set(k, round2(v));
  return map;
}

/**
 * Re-applies all completed payments to invoices oldest-first (FIFO) and updates
 * amountPaid / status / paidAt. Idempotent: safe to call after any change.
 */
export async function reallocate(tenantId: string) {
  const [invoices, payments] = await Promise.all([
    db.invoice.findMany({ where: { tenantId, status: { not: "VOID" } }, orderBy: [{ dueDate: "asc" }, { issuedAt: "asc" }] }),
    db.payment.findMany({ where: { tenantId, status: "COMPLETED" }, orderBy: { paidAt: "asc" } }),
  ]);
  const queue = payments.map((p) => ({ left: p.amount, at: p.paidAt ?? p.createdAt }));
  let qi = 0;
  const updates = invoices.map((inv) => {
    let need = inv.amount;
    let paidAt: Date | null = null;
    while (need > 0.004 && qi < queue.length) {
      const take = Math.min(need, queue[qi].left);
      need -= take;
      queue[qi].left -= take;
      paidAt = queue[qi].at;
      if (queue[qi].left <= 0.004) qi++;
    }
    const amountPaid = round2(inv.amount - Math.max(0, need));
    const status = amountPaid >= inv.amount - 0.004 ? "PAID" : amountPaid > 0 ? "PARTIAL" : "UNPAID";
    return db.invoice.update({
      where: { id: inv.id },
      data: { amountPaid, status, paidAt: status === "PAID" ? paidAt : null },
    });
  });
  await db.$transaction(updates);
}

/** Creates invoices for every active lease covering `period`. Returns how many were created. */
export async function generateInvoicesForPeriod(period: string) {
  const settings = await getSettings();
  const [y, m] = period.split("-").map(Number);
  const monthStart = new Date(y, m - 1, 1);
  const monthEnd = new Date(y, m, 0, 23, 59, 59);
  const leases = await db.lease.findMany({
    where: { status: "ACTIVE", startDate: { lte: monthEnd }, endDate: { gte: monthStart } },
    include: { unit: { include: { property: true } }, invoices: { where: { period } } },
  });
  let created = 0;
  for (const lease of leases) {
    if (lease.invoices.length) continue;
    const created1 = await createLeaseInvoice(lease.id, period, Number(settings.invoiceDueDay));
    if (created1) created++;
  }
  return created;
}

export async function createLeaseInvoice(leaseId: string, period: string, dueDay?: number) {
  const lease = await db.lease.findUniqueOrThrow({ where: { id: leaseId }, include: { unit: { include: { property: true } } } });
  const exists = await db.invoice.findUnique({ where: { leaseId_period: { leaseId, period } } });
  if (exists) return null;
  const day = dueDay ?? Number((await getSettings()).invoiceDueDay);
  const amount = lease.monthlyRent + lease.serviceCharge;
  const inv = await db.invoice.create({
    data: {
      number: await nextRef("invoice", "INV", 4, true),
      tenantId: lease.tenantId,
      leaseId,
      period,
      description: `Rent${lease.serviceCharge ? " + Service Charge" : ""} – Shop ${lease.unit.code}, ${lease.unit.property.name}`,
      amount,
      dueDate: dueDateFor(period, day),
    },
  });
  await reallocate(lease.tenantId);
  await notifyTenant(lease.tenantId, {
    title: `New invoice ${inv.number}`,
    body: `Your invoice for ${fmtPeriod(period)} of ${zmw(amount)} is due on ${inv.dueDate.toDateString()}.`,
    link: "/tenant/account",
    email: true,
  });
  return inv;
}

export type StatementLine = { date: Date; description: string; ref: string; debit: number; credit: number; balance: number };

/** Statement of account for a tenant between from..to (inclusive), with opening balance. */
export async function tenantStatement(tenantId: string, from: Date, to: Date = new Date()) {
  const [invoices, payments] = await Promise.all([
    db.invoice.findMany({ where: { tenantId, status: { not: "VOID" } } }),
    db.payment.findMany({ where: { tenantId, status: "COMPLETED" } }),
  ]);
  const entries = [
    ...invoices.map((i) => ({ date: i.issuedAt, description: i.description, ref: i.number, debit: i.amount, credit: 0 })),
    ...payments.map((p) => ({
      date: p.paidAt ?? p.createdAt,
      description: `Payment – ${p.method.replace("_", " ").toLowerCase()}${p.reference ? ` (${p.reference})` : ""}`,
      ref: p.receiptNo ?? "",
      debit: 0,
      credit: p.amount,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  let opening = 0;
  const lines: StatementLine[] = [];
  let bal = 0;
  for (const e of entries) {
    if (e.date < from) {
      opening += e.debit - e.credit;
      continue;
    }
    if (e.date > to) continue;
    if (lines.length === 0) bal = opening;
    bal += e.debit - e.credit;
    lines.push({ ...e, balance: round2(bal) });
  }
  const totalDebit = lines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = lines.reduce((s, l) => s + l.credit, 0);
  return { opening: round2(opening), lines, totalDebit, totalCredit, closing: round2(opening + totalDebit - totalCredit) };
}

/** Invoices filtered to a property (via lease -> unit). */
export function propertyInvoiceWhere(propertyId?: string | null) {
  return propertyId ? { lease: { unit: { propertyId } } } : {};
}

export type CollectionStats = {
  billed: number;
  collected: number;
  outstanding: number;
  collectionRate: number;
  onTimeRate: number;
  avgCollectionDays: number;
};

export async function collectionStats(opts: { propertyId?: string | null; period?: string; periods?: string[] }): Promise<CollectionStats> {
  const where = {
    status: { not: "VOID" },
    ...propertyInvoiceWhere(opts.propertyId),
    ...(opts.period ? { period: opts.period } : opts.periods ? { period: { in: opts.periods } } : {}),
  };
  const invs = await db.invoice.findMany({ where, select: { amount: true, amountPaid: true, dueDate: true, paidAt: true, issuedAt: true, status: true } });
  const billed = invs.reduce((s, i) => s + i.amount, 0);
  const collected = invs.reduce((s, i) => s + i.amountPaid, 0);
  const paid = invs.filter((i) => i.status === "PAID" && i.paidAt);
  const onTime = paid.filter((i) => i.paidAt! <= i.dueDate).length;
  // Only invoices that are settled or already past due can be judged on/late.
  const judged = invs.filter((i) => i.status === "PAID" || i.dueDate < new Date()).length;
  const avgDays = paid.length ? paid.reduce((s, i) => s + Math.max(0, (i.paidAt!.getTime() - i.issuedAt.getTime()) / DAY), 0) / paid.length : 0;
  return {
    billed: round2(billed),
    collected: round2(collected),
    outstanding: round2(billed - collected),
    collectionRate: billed ? (collected / billed) * 100 : 0,
    onTimeRate: judged ? (onTime / judged) * 100 : 0,
    avgCollectionDays: Math.round(avgDays),
  };
}

/** Outstanding amounts bucketed by days past due. */
export async function ageing(propertyId?: string | null) {
  const invs = await db.invoice.findMany({
    where: { status: { in: ["UNPAID", "PARTIAL"] }, ...propertyInvoiceWhere(propertyId) },
    select: { amount: true, amountPaid: true, dueDate: true },
  });
  const b = { "Not yet due": 0, "0–30 Days": 0, "31–60 Days": 0, "61–90 Days": 0, "> 90 Days": 0 };
  const now = Date.now();
  for (const i of invs) {
    const days = (now - i.dueDate.getTime()) / DAY;
    const out = i.amount - i.amountPaid;
    if (days <= 0) b["Not yet due"] += out;
    else if (days <= 30) b["0–30 Days"] += out;
    else if (days <= 60) b["31–60 Days"] += out;
    else if (days <= 90) b["61–90 Days"] += out;
    else b["> 90 Days"] += out;
  }
  return Object.entries(b).map(([bucket, amount]) => ({ bucket, amount: round2(amount) }));
}

/** Records a once-only automation event; returns false if it already happened. */
async function once(key: string) {
  const exists = await db.auditLog.findFirst({ where: { action: "AUTOMATION", entity: key } });
  if (exists) return false;
  await db.auditLog.create({ data: { action: "AUTOMATION", entity: key } });
  return true;
}

/**
 * Daily automation: invoice generation, rent reminders, overdue notices,
 * compliance expiry alerts and lease expiry. Safe to run repeatedly.
 */
export async function runAutomation(now = new Date()) {
  const s = await getSettings();
  const result = { invoicesCreated: 0, reminders: 0, overdue: 0, complianceAlerts: 0, leasesExpired: 0 };

  // Lease expiry
  const expired = await db.lease.updateMany({ where: { status: "ACTIVE", endDate: { lt: now } }, data: { status: "EXPIRED" } });
  result.leasesExpired = expired.count;

  if (flag(s.autoGenerateInvoices)) result.invoicesCreated = await generateInvoicesForPeriod(periodOf(now));

  if (flag(s.sendPaymentReminders)) {
    const soon = new Date(now.getTime() + Number(s.reminderDaysBefore) * DAY);
    const due = await db.invoice.findMany({ where: { status: { in: ["UNPAID", "PARTIAL"] }, dueDate: { gte: now, lte: soon } } });
    for (const i of due) {
      if (!(await once(`reminder:${i.id}`))) continue;
      await notifyTenant(i.tenantId, {
        title: `Rent reminder: ${i.number}`,
        body: `${zmw(i.amount - i.amountPaid)} for ${fmtPeriod(i.period)} is due on ${i.dueDate.toDateString()}.`,
        link: "/tenant/pay",
        email: true,
      });
      result.reminders++;
    }
  }

  if (flag(s.overdueNotifications)) {
    const overdue = await db.invoice.findMany({ where: { status: { in: ["UNPAID", "PARTIAL"] }, dueDate: { lt: now } }, include: { tenant: true } });
    let total = 0;
    for (const i of overdue) {
      if (!(await once(`overdue:${i.id}`))) continue;
      total += i.amount - i.amountPaid;
      await notifyTenant(i.tenantId, {
        title: `Overdue: ${i.number}`,
        body: `Your payment of ${zmw(i.amount - i.amountPaid)} for ${fmtPeriod(i.period)} is overdue. Please settle your account.`,
        link: "/tenant/pay",
        email: true,
      });
      result.overdue++;
    }
    if (result.overdue) {
      await notifyStaff({ title: `${result.overdue} invoice(s) became overdue`, body: `${zmw(total)} newly overdue.`, link: "/manager/accounts" });
    }
  }

  if (flag(s.complianceExpiryAlerts)) {
    await db.complianceRecord.updateMany({ where: { dueDate: { lt: now }, status: { not: "NOT_COMPLIANT" } }, data: { status: "NOT_COMPLIANT" } });
    const soon = new Date(now.getTime() + Number(s.complianceAlertDays) * DAY);
    const recs = await db.complianceRecord.findMany({
      where: { dueDate: { gte: now, lte: soon } },
      include: { property: true, complianceType: true },
    });
    for (const r of recs) {
      if (!(await once(`compliance:${r.id}:${r.dueDate.toISOString().slice(0, 10)}`))) continue;
      await notifyStaff({
        title: `Compliance due: ${r.complianceType.name}`,
        body: `${r.property.name} – ${r.complianceType.name} is due on ${r.dueDate.toDateString()}.`,
        link: `/manager/properties/${r.propertyId}/finance`,
        email: true,
      });
      result.complianceAlerts++;
    }
  }
  return result;
}
