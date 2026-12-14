import { Fragment, Suspense } from "react";
import Link from "next/link";
import { Calendar, CreditCard, Download, FileText, Receipt, BarChart3, Store, Maximize2, Clock, Info } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { tenantBalance, tenantStatement, overdueAmount } from "@/lib/billing";
import { BalanceBadge } from "@/components/BalanceBadge";
import { tenantLeases } from "@/lib/queries";
import { fmtDate, fmtPeriod, label, zmw } from "@/lib/format";
import { PageHeader, StatusBadge, Empty } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { cancelPendingPaymentAction } from "@/lib/actions/tenant";

export const metadata = { title: "Account Details" };

const TABS = [
  ["invoices", "Invoices", FileText],
  ["receipts", "Receipts", Receipt],
  ["payments", "Payment History", Clock],
  ["statement", "Statement of Account", BarChart3],
] as const;

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tab?: string; months?: string }> }) {
  const { tenant } = await requireTenant();
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "invoices";
  const months = [3, 6, 12, 24].includes(Number(sp.months)) ? Number(sp.months) : 12;
  const from = new Date(new Date().getFullYear(), new Date().getMonth() - months + 1, 1);

  const [leases, balance, overdue, invoices, payments, statement, nextDue] = await Promise.all([
    tenantLeases(tenant.id),
    tenantBalance(tenant.id),
    overdueAmount(tenant.id),
    db.invoice.findMany({ where: { tenantId: tenant.id, issuedAt: { gte: from } }, orderBy: { dueDate: "desc" } }),
    db.payment.findMany({ where: { tenantId: tenant.id, createdAt: { gte: from } }, orderBy: { createdAt: "desc" } }),
    tenantStatement(tenant.id, from),
    db.invoice.findFirst({ where: { tenantId: tenant.id, status: { in: ["UNPAID", "PARTIAL"] } }, orderBy: { dueDate: "asc" } }),
  ]);
  const receipts = payments.filter((p) => p.status === "COMPLETED");
  const q = (t: string) => `/tenant/account?tab=${t}&months=${months}`;
  // This page is large and streams in several chunks; a Suspense boundary lets hydration wait for them
  // instead of failing with React error #418. Not on Payment History: a form inside a Suspense boundary
  // makes Next stall the redirect back to the same page after submitting (button stuck on "Please wait…").
  const PageBoundary = tab === "payments" ? Fragment : Suspense;

  return (
    <PageBoundary>
      <PageHeader title="Account Details" subtitle="View your invoices, receipts and statement of account." />

      <div className="card mb-4 flex flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3 text-sm">
        {leases.map((l) => (
          <span key={l.id} className="flex items-center gap-2"><Store className="h-5 w-5 text-brand" /><b>Shop {l.unit.code}</b> <span className="text-muted">{l.unit.property.name}</span> <Maximize2 className="ml-2 h-4 w-4 text-brand" /> {l.unit.sqm} m²</span>
        ))}
        <span className="flex items-center gap-2"><Store className="h-5 w-5 text-brand" /> <b>Business:</b> {tenant.businessName}</span>
      </div>

      <div className="card mb-5 grid items-center gap-4 p-4 md:grid-cols-[1fr_1fr_auto]">
        <div>
          <BalanceBadge balance={balance} overdue={overdue} large />
          {overdue > 0 && balance > overdue && <p className="mt-1 text-xs text-muted">Total balance incl. current period: {zmw(balance)}</p>}
        </div>
        <div className="flex items-center gap-3 px-2">
          <Calendar className="h-7 w-7 text-brand" />
          <div><div className="text-xs text-muted">Next Payment Due</div><div className="font-bold text-brand">{nextDue ? fmtDate(nextDue.dueDate) : "Nothing due"}</div></div>
        </div>
        <Link href="/tenant/pay" className="btn-primary"><CreditCard className="h-4 w-4" /> Make Payment →</Link>
      </div>

      <div className="card overflow-hidden">
        <div className="grid grid-cols-2 md:grid-cols-4">
          {TABS.map(([k, l, Icon]) => (
            <Link key={k} href={q(k)} className={`flex items-center justify-center gap-2 px-3 py-3 text-sm font-semibold ${tab === k ? "bg-brand text-white" : "bg-brand-light/60 text-brand hover:bg-brand-light"}`}>
              <Icon className="h-4 w-4" /> {l}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
          <div className="text-sm text-muted">Showing the last {months} months</div>
          <div className="flex items-center gap-1 text-xs">
            Period:
            {[3, 6, 12, 24].map((m) => (
              <Link key={m} href={`/tenant/account?tab=${tab}&months=${m}`} className={`rounded-md px-2 py-1 font-semibold ${m === months ? "bg-brand text-white" : "text-brand hover:bg-brand-light"}`}>{m}m</Link>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          {tab === "invoices" && (invoices.length === 0 ? <Empty>No invoices in this period.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Invoice No.</th><th>Period</th><th>Description</th><th className="text-right">Amount (ZMW)</th><th className="text-right">Paid</th><th>Due Date</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td className="font-medium">{i.number}</td><td>{fmtPeriod(i.period)}</td><td>{i.description}</td>
                    <td className="text-right">{zmw(i.amount, false)}</td><td className="text-right">{zmw(i.amountPaid, false)}</td>
                    <td>{fmtDate(i.dueDate)}</td><td><StatusBadge status={i.status} /></td>
                    <td><a href={`/api/docs/invoice/${i.id}`} className="btn-outline btn-sm"><Download className="h-3.5 w-3.5" /> Download</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}

          {tab === "receipts" && (receipts.length === 0 ? <Empty>No receipts in this period.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Receipt No.</th><th>Date</th><th>Method</th><th>Reference</th><th className="text-right">Amount (ZMW)</th><th>Action</th></tr></thead>
              <tbody>
                {receipts.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium">{p.receiptNo}</td><td>{fmtDate(p.paidAt)}</td><td>{label(p.method)}</td><td>{p.reference || "—"}</td>
                    <td className="text-right">{zmw(p.amount, false)}</td>
                    <td><a href={`/api/docs/receipt/${p.id}`} className="btn-outline btn-sm"><Download className="h-3.5 w-3.5" /> Download</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}

          {tab === "payments" && (payments.length === 0 ? <Empty>No payments in this period.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th className="text-right">Amount (ZMW)</th><th>Status</th><th>Notes</th><th></th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{fmtDate(p.createdAt)}</td><td>{label(p.method)}</td><td>{p.reference || "—"}</td>
                    <td className="text-right">{zmw(p.amount, false)}</td><td><StatusBadge status={p.status} /></td>
                    <td className="max-w-xs text-xs text-muted">{p.status === "PENDING" && p.method === "BANK_TRANSFER" ? "Awaiting confirmation by property manager" : p.notes}</td>
                    <td>
                      {p.status === "PENDING" && (
                        <form action={cancelPendingPaymentAction}>
                          <input type="hidden" name="paymentId" value={p.id} />
                          <SubmitButton className="btn-ghost btn-sm text-accent" confirm="Cancel this pending payment?">Cancel</SubmitButton>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}

          {tab === "statement" && (
            <table className="tbl">
              <thead><tr><th>Date</th><th>Ref</th><th>Description</th><th className="text-right">Debit</th><th className="text-right">Credit</th><th className="text-right">Balance</th></tr></thead>
              <tbody>
                <tr><td>{fmtDate(from)}</td><td></td><td className="font-medium">Opening balance</td><td></td><td></td><td className="text-right font-medium">{zmw(statement.opening, false)}</td></tr>
                {statement.lines.map((l, i) => (
                  <tr key={i}>
                    <td>{fmtDate(l.date)}</td><td>{l.ref}</td><td>{l.description}</td>
                    <td className="text-right">{l.debit ? zmw(l.debit, false) : ""}</td>
                    <td className="text-right">{l.credit ? zmw(l.credit, false) : ""}</td>
                    <td className="text-right">{zmw(l.balance, false)}</td>
                  </tr>
                ))}
                <tr className="font-bold"><td></td><td></td><td>Closing balance</td><td className="text-right">{zmw(statement.totalDebit, false)}</td><td className="text-right">{zmw(statement.totalCredit, false)}</td><td className={`text-right ${statement.closing > 0 ? "text-accent" : "text-brand"}`}>{zmw(statement.closing, false)}</td></tr>
              </tbody>
            </table>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-brand-light/50 px-5 py-3">
          <div className="flex items-center gap-2 text-sm text-brand"><Info className="h-5 w-5" /><div><b>Statement of Account</b><div className="text-xs text-muted">Download your {months}-month statement of account.</div></div></div>
          <a href={`/api/docs/statement?months=${months}`} className="btn-primary"><Download className="h-4 w-4" /> Download {months}-Month Statement</a>
        </div>
      </div>
    </PageBoundary>
  );
}
