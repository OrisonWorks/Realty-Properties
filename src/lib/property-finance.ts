import { db } from "./db";
import { collectionStats, propertyInvoiceWhere } from "./billing";
import { fmtPeriod, lastPeriods } from "./format";

/** Income & expense statement for one property and month. */
export async function propertyStatement(propertyId: string, period: string) {
  const [invoices, ledger] = await Promise.all([
    db.invoice.findMany({ where: { period, status: { not: "VOID" }, ...propertyInvoiceWhere(propertyId) }, include: { lease: true } }),
    db.ledgerEntry.findMany({ where: { propertyId, period }, orderBy: { createdAt: "asc" } }),
  ]);
  let rent = 0;
  let service = 0;
  for (const i of invoices) {
    const r = i.lease ? Math.min(i.amount, i.lease.monthlyRent) : i.amount;
    rent += r;
    service += i.amount - r;
  }
  const incomeEntries = ledger.filter((e) => e.kind === "INCOME");
  const expenseEntries = ledger.filter((e) => e.kind === "EXPENSE");
  const group = (es: typeof ledger) => {
    const m = new Map<string, number>();
    for (const e of es) m.set(e.category, (m.get(e.category) ?? 0) + e.amount);
    return [...m.entries()];
  };
  const income: [string, number][] = [["Rental Income (Billed)", rent], ["Service Charges", service], ...group(incomeEntries)];
  const expenses = group(expenseEntries);
  const totalIncome = income.reduce((s, [, v]) => s + v, 0);
  const totalExpenses = expenses.reduce((s, [, v]) => s + v, 0);
  return {
    income,
    expenses,
    totalIncome,
    totalExpenses,
    net: totalIncome - totalExpenses,
    otherIncome: incomeEntries.reduce((s, e) => s + e.amount, 0),
    ledger,
  };
}

/** Monthly billed vs collected trend + rates. */
export async function collectionTrend(months: number, propertyId?: string | null) {
  const periods = lastPeriods(months);
  const stats = await Promise.all(periods.map((p) => collectionStats({ propertyId, period: p })));
  return periods.map((p, i) => ({
    period: p,
    label: fmtPeriod(p).slice(0, 3),
    billed: stats[i].billed,
    collected: stats[i].collected,
    collection: Number(stats[i].collectionRate.toFixed(1)),
    onTime: Number(stats[i].onTimeRate.toFixed(1)),
  }));
}
