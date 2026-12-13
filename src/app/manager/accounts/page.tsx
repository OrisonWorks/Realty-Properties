import Link from "next/link";
import { Coins, CalendarCheck, Clock, TrendingUp, PieChart, Building2, Hourglass, Lightbulb, Download, CheckCircle2, Wallet, FilePlus2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { collectionStats, ageing } from "@/lib/billing";
import { collectionTrend } from "@/lib/property-finance";
import { propertySummaries } from "@/lib/queries";
import { fmtDate, fmtPeriod, label, lastPeriods, periodOf, zmw, zmw0 } from "@/lib/format";
import { PageHeader, StatRow, Stat, Card, Empty, StatusBadge } from "@/components/ui";
import { RatesChart, CollectionDonut, SimpleBars } from "@/components/Charts";
import { SERIES } from "@/lib/chart-colors";
import { SubmitButton } from "@/components/SubmitButton";
import { confirmPaymentAction, rejectPaymentAction, generateInvoicesAction } from "@/lib/actions/manager";

export const metadata = { title: "Accounts" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ period?: string; property?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const periods = lastPeriods(12).reverse();
  const period = periods.includes(sp.period ?? "") ? sp.period! : periodOf();
  const propertyId = sp.property || null;
  const props = await propertySummaries();
  const [stats, trend, ageingData, perProperty, pending, recent] = await Promise.all([
    collectionStats({ propertyId, period }),
    collectionTrend(6, propertyId),
    ageing(propertyId),
    Promise.all(props.map(async (p) => ({ p, s: await collectionStats({ propertyId: p.id, period }) }))),
    db.payment.findMany({ where: { status: "PENDING", method: "BANK_TRANSFER" }, include: { tenant: true }, orderBy: { createdAt: "asc" } }),
    db.payment.findMany({ where: { status: "COMPLETED" }, include: { tenant: true }, orderBy: { paidAt: "desc" }, take: 10 }),
  ]);
  const totalUnits = props.reduce((s, p) => s + p.unitCount, 0);
  const occupied = props.reduce((s, p) => s + p.occupied, 0);
  const above90 = perProperty.filter((x) => x.s.collectionRate >= 90).length;
  const back = `/manager/accounts?period=${period}${propertyId ? `&property=${propertyId}` : ""}`;

  return (
    <>
      <PageHeader
        title="Accounts Overview"
        subtitle="Overall financial performance across all managed properties."
        crumbs={[{ label: "Accounts" }]}
        actions={
          <>
            <form className="flex flex-wrap gap-2">
              <select name="period" defaultValue={period} className="input w-auto">{periods.map((p) => <option key={p} value={p}>{fmtPeriod(p)}</option>)}</select>
              <select name="property" defaultValue={sp.property ?? ""} className="input w-auto"><option value="">All Properties</option>{props.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <button className="btn-outline">Apply</button>
            </form>
            <a href={`/api/reports/collections?period=${period}`} className="btn-outline"><Download className="h-4 w-4" /> Download Report</a>
          </>
        }
      />
      <StatRow>
        <Stat icon={<Coins className="h-7 w-7" />} label="Rentals Billed" value={zmw0(stats.billed)} sub={`(${fmtPeriod(period)})`} />
        <Stat icon={<Coins className="h-7 w-7" />} label="Rentals Collected" value={zmw0(stats.collected)} sub={`(${stats.collectionRate.toFixed(1)}%)`} tone="green" />
        <Stat icon={<Coins className="h-7 w-7" />} label="Amount Outstanding" value={zmw0(stats.outstanding)} sub={`(${stats.billed ? (100 - stats.collectionRate).toFixed(1) : "0.0"}%)`} tone="accent" />
        <Stat icon={<CalendarCheck className="h-7 w-7" />} label="On-Time Collection" value={`${stats.onTimeRate.toFixed(1)}%`} sub="(of invoices)" />
        <Stat icon={<Clock className="h-7 w-7" />} label="Avg. Collection Period" value={`${stats.avgCollectionDays} days`} sub="(invoice → paid)" />
      </StatRow>

      {pending.length > 0 && (
        <Card title={<span id="pending" className="flex items-center gap-2"><Wallet className="h-4 w-4" /> Bank Transfers Awaiting Confirmation ({pending.length})</span>} className="mb-5 ring-2 ring-amber-300" bodyClass="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Tenant</th><th>Reference</th><th>Notes</th><th className="text-right">Amount</th><th>Action</th></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.id}>
                  <td>{fmtDate(p.createdAt)}</td>
                  <td><Link href={`/manager/tenants/${p.tenantId}`} className="font-medium text-brand hover:underline">{p.tenant.businessName}</Link><div className="text-[11px] text-muted">{p.tenant.accountNo}</div></td>
                  <td>{p.reference}</td>
                  <td className="text-xs text-muted">{p.notes || "Tenant has not yet confirmed the transfer"}</td>
                  <td className="text-right font-semibold">{zmw(p.amount)}</td>
                  <td>
                    <div className="flex gap-1">
                      <form action={confirmPaymentAction}><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="back" value={back} /><SubmitButton className="btn-primary btn-sm"><CheckCircle2 className="h-3.5 w-3.5" /> Confirm received</SubmitButton></form>
                      <form action={rejectPaymentAction}><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="back" value={back} /><SubmitButton className="btn-ghost btn-sm text-accent" confirm="Mark this transfer as not received?">Not received</SubmitButton></form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <div className="mb-5 grid gap-5 xl:grid-cols-[1.3fr_1fr_0.9fr]">
        <Card title="Collection Performance Trend" icon={<TrendingUp className="h-4 w-4" />} bodyClass="p-3"><RatesChart data={trend} /></Card>
        <Card title="Collection Summary" icon={<PieChart className="h-4 w-4" />}>
          <div className="flex flex-wrap items-center gap-5">
            <CollectionDonut collected={stats.collected} outstanding={stats.outstanding} />
            <dl className="space-y-2 text-sm">
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: SERIES.collected }} /> Collected ({stats.collectionRate.toFixed(1)}%) <b className="ml-auto pl-3">{zmw0(stats.collected)}</b></div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: SERIES.outstanding }} /> Outstanding <b className="ml-auto pl-3">{zmw0(stats.outstanding)}</b></div>
              <div className="flex items-center gap-2 border-t border-line pt-2 font-semibold">Total Billed <b className="ml-auto pl-3">{zmw0(stats.billed)}</b></div>
            </dl>
          </div>
        </Card>
        <Card title="Key Account Statistics" icon={<Coins className="h-4 w-4" />}>
          <dl className="space-y-1.5 text-sm">
            {([
              ["Total Properties", props.length],
              ["Total Shops/Units", totalUnits],
              ["Total Tenants", props.reduce((s, p) => s + p.tenants, 0)],
              ["Overall Occupancy Rate", `${totalUnits ? ((occupied / totalUnits) * 100).toFixed(1) : 0}%`],
              ["On-Time Collection Rate", `${stats.onTimeRate.toFixed(1)}%`],
              ["Avg. Collection Period", `${stats.avgCollectionDays} days`],
            ] as const).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-ink/80">{k}</dt><dd className="font-bold">{v}</dd></div>)}
          </dl>
        </Card>
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-2 2xl:grid-cols-[1.6fr_1fr_0.9fr]">
        <Card title="Accounts by Property (Summary)" icon={<Building2 className="h-4 w-4" />} bodyClass="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Property</th><th className="text-right">Billed (ZMW)</th><th className="text-right">Collected</th><th className="text-right">Outstanding</th><th className="text-right">Rate</th></tr></thead>
            <tbody>
              {perProperty.map(({ p, s }) => (
                <tr key={p.id}>
                  <td><Link href={`/manager/properties/${p.id}/finance?period=${period}`} className="font-medium text-brand hover:underline">{p.name}</Link></td>
                  <td className="text-right">{n0(s.billed)}</td><td className="text-right">{n0(s.collected)}</td><td className="text-right">{n0(s.outstanding)}</td>
                  <td className={`text-right font-semibold ${s.billed && s.collectionRate < 90 ? "text-amber-700" : "text-emerald-700"}`}>{s.collectionRate.toFixed(1)}%</td>
                </tr>
              ))}
              <tr className="font-bold"><td>Total</td><td className="text-right">{n0(perProperty.reduce((a, x) => a + x.s.billed, 0))}</td><td className="text-right">{n0(perProperty.reduce((a, x) => a + x.s.collected, 0))}</td><td className="text-right">{n0(perProperty.reduce((a, x) => a + x.s.outstanding, 0))}</td><td className="text-right">{stats.collectionRate.toFixed(1)}%</td></tr>
            </tbody>
          </table>
        </Card>
        <Card title="Ageing of Outstanding Rentals" icon={<Hourglass className="h-4 w-4" />} bodyClass="p-3">
          <SimpleBars data={ageingData.map((a) => ({ label: a.bucket, value: a.amount }))} color={SERIES.ageing} />
          <p className="px-2 text-xs text-muted">Unpaid invoices by days past their due date.</p>
        </Card>
        <Card title="Account Insights" icon={<Lightbulb className="h-4 w-4" />}>
          <ul className="space-y-2 text-sm">
            <Insight>{stats.collectionRate.toFixed(1)}% of total rentals collected this period.</Insight>
            <Insight>{stats.onTimeRate.toFixed(1)}% of invoices were paid on or before the due date.</Insight>
            <Insight>{zmw0(stats.outstanding)} ({stats.billed ? (100 - stats.collectionRate).toFixed(1) : 0}%) remains outstanding for {fmtPeriod(period)}.</Insight>
            <Insight>{above90} of {props.length} properties are above 90% collection rate.</Insight>
            <Insight>Average collection period is {stats.avgCollectionDays} days.</Insight>
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <Card title="Recent Payments" icon={<Wallet className="h-4 w-4" />} bodyClass="overflow-x-auto">
          {recent.length === 0 ? <Empty>No payments yet.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Date</th><th>Receipt</th><th>Tenant</th><th>Method</th><th className="text-right">Amount</th><th>Status</th></tr></thead>
              <tbody>
                {recent.map((p) => (
                  <tr key={p.id}><td>{fmtDate(p.paidAt)}</td><td><a className="text-brand hover:underline" href={`/api/docs/receipt/${p.id}`}>{p.receiptNo}</a></td><td><Link className="hover:underline" href={`/manager/tenants/${p.tenantId}`}>{p.tenant.businessName}</Link></td><td>{label(p.method)}</td><td className="text-right">{zmw(p.amount, false)}</td><td><StatusBadge status={p.status} /></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Billing Run" icon={<FilePlus2 className="h-4 w-4" />}>
          <p className="mb-3 text-sm text-muted">Monthly invoices are generated automatically each day for active leases. Run it manually for a specific month if needed — existing invoices are never duplicated.</p>
          <form action={generateInvoicesAction} className="flex gap-2">
            <input type="hidden" name="back" value={back} />
            <select name="period" defaultValue={periodOf()} className="input">{lastPeriods(3, new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)).reverse().map((p) => <option key={p} value={p}>{fmtPeriod(p)}</option>)}</select>
            <SubmitButton>Generate</SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}

const n0 = (n: number) => Math.round(n).toLocaleString("en-ZM");

function Insight({ children }: { children: React.ReactNode }) {
  return <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> <span>{children}</span></li>;
}
