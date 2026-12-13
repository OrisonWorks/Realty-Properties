import Link from "next/link";
import { Building2, Store, Users, PieChart, Coins, TrendingUp, RefreshCw, ShieldCheck, FileText, Download, CheckCircle2, Clock, XCircle, Wrench, Megaphone, MessageSquare, CalendarCheck } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { collectionStats } from "@/lib/billing";
import { collectionTrend } from "@/lib/property-finance";
import { propertySummaries } from "@/lib/queries";
import { turnoverStats, REPORTS } from "@/lib/reports";
import { fmtDate, fmtPeriod, lastPeriods, periodOf, zmw0 } from "@/lib/format";
import { PageHeader, StatRow, Stat, Card, StatusBadge, Empty } from "@/components/ui";
import { BilledCollectedChart, CollectionDonut, PercentBars } from "@/components/Charts";
import { SERIES } from "@/lib/chart-colors";

export const metadata = { title: "Reports and Compliances" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const periods = lastPeriods(12).reverse();
  const period = periods.includes(sp.period ?? "") ? sp.period! : periodOf();
  const since = new Date(Date.now() - 365 * 864e5);
  const [props, stats, yearStats, trend, turnover, compliance, maint, noticesPublished, queriesHandled] = await Promise.all([
    propertySummaries(),
    collectionStats({ period }),
    collectionStats({ periods: lastPeriods(12) }),
    collectionTrend(6),
    turnoverStats(),
    db.complianceRecord.findMany({ include: { property: true, complianceType: true }, orderBy: { dueDate: "asc" } }),
    db.query.count({ where: { type: "Maintenance", createdAt: { gte: since } } }),
    db.notice.count({ where: { publishedAt: { gte: since } } }),
    db.query.count({ where: { status: "RESOLVED", updatedAt: { gte: since } } }),
  ]);
  const units = props.reduce((s, p) => s + p.unitCount, 0);
  const occ = props.reduce((s, p) => s + p.occupied, 0);
  const c = (s: string) => compliance.filter((r) => r.status === s).length;
  const cPct = (s: string) => (compliance.length ? ((c(s) / compliance.length) * 100).toFixed(1) : "0.0");

  return (
    <>
      <PageHeader
        title="Reports and Compliance Overview"
        subtitle="Overall performance, tenant activity, rental collections and compliance across all managed properties."
        crumbs={[{ label: "Reports and Compliances" }]}
        actions={
          <form className="flex gap-2">
            <select name="period" defaultValue={period} className="input w-auto">{periods.map((p) => <option key={p} value={p}>{fmtPeriod(p)}</option>)}</select>
            <button className="btn-outline">Apply</button>
          </form>
        }
      />
      <StatRow>
        <Stat icon={<Building2 className="h-7 w-7" />} label="Total Properties" value={props.length} />
        <Stat icon={<Store className="h-7 w-7" />} label="Total Shops/Units" value={units} />
        <Stat icon={<Users className="h-7 w-7" />} label="Total Tenants" value={turnover.tenants} />
        <Stat icon={<PieChart className="h-7 w-7" />} label="Occupancy Rate" value={`${units ? ((occ / units) * 100).toFixed(1) : 0}%`} />
        <Stat icon={<Coins className="h-7 w-7" />} label="Rentals Collected" value={zmw0(stats.collected)} sub={fmtPeriod(period)} tone="green" />
        <Stat icon={<Coins className="h-7 w-7" />} label="Outstanding Rentals" value={zmw0(stats.outstanding)} sub={`(${stats.billed ? (100 - stats.collectionRate).toFixed(1) : 0}%)`} tone="accent" />
      </StatRow>

      <div className="mb-5 grid gap-5 lg:grid-cols-2 2xl:grid-cols-4">
        <Card title="Rental Collection Trend" icon={<TrendingUp className="h-4 w-4" />} bodyClass="p-3"><BilledCollectedChart data={trend} height={200} /></Card>
        <Card title="Tenant Turnover" icon={<RefreshCw className="h-4 w-4" />}>
          <div className="flex items-center gap-5">
            <div className="grid h-28 w-28 shrink-0 place-items-center rounded-full border-8 border-brand-light text-center">
              <div><div className="text-xl font-bold text-ink">{turnover.rate.toFixed(1)}%</div><div className="text-[10px] text-muted">Turnover Rate</div></div>
            </div>
            <dl className="space-y-1.5 text-sm">
              <div className="flex gap-4"><dt className="text-ink/80">Tenant Exits</dt><dd className="ml-auto font-bold">{turnover.exits.length}</dd></div>
              <div className="flex gap-4"><dt className="text-ink/80">New Tenants</dt><dd className="ml-auto font-bold">{turnover.newLeases.length}</dd></div>
              <div className="flex gap-4"><dt className="text-ink/80">Net Change</dt><dd className="ml-auto font-bold">{turnover.newLeases.length - turnover.exits.length}</dd></div>
            </dl>
          </div>
          <p className="mt-3 text-xs text-muted">Last 12 months. Turnover rate = exits ÷ current tenants.</p>
        </Card>
        <Card title="Occupancy by Property" icon={<Building2 className="h-4 w-4" />}>
          <PercentBars rows={props.map((p) => ({ label: p.name, value: p.occupancy }))} />
        </Card>
        <Card title="Collection Summary" icon={<Coins className="h-4 w-4" />}>
          <div className="flex flex-wrap items-center gap-4">
            <CollectionDonut collected={stats.collected} outstanding={stats.outstanding} size={130} />
            <dl className="space-y-1.5 text-sm">
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: SERIES.collected }} /> Collected <b className="ml-auto pl-2">{stats.collectionRate.toFixed(1)}%</b></div>
              <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: SERIES.outstanding }} /> Outstanding <b className="ml-auto pl-2">{stats.billed ? (100 - stats.collectionRate).toFixed(1) : 0}%</b></div>
              <div className="pt-1 text-xs text-muted">Total billed <b className="block text-sm text-ink">{zmw0(stats.billed)}</b></div>
            </dl>
          </div>
        </Card>
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-2">
        <Card title="Compliance Summary (All Properties)" icon={<ShieldCheck className="h-4 w-4" />}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Box icon={<CheckCircle2 className="h-6 w-6 text-emerald-600" />} label="Compliant" value={c("COMPLIANT")} sub={`(${cPct("COMPLIANT")}%)`} />
            <Box icon={<Clock className="h-6 w-6 text-amber-600" />} label="Pending" value={c("PENDING")} sub={`(${cPct("PENDING")}%)`} />
            <Box icon={<XCircle className="h-6 w-6 text-accent" />} label="Not Compliant" value={c("NOT_COMPLIANT")} sub={`(${cPct("NOT_COMPLIANT")}%)`} />
            <Box icon={<ShieldCheck className="h-6 w-6 text-brand" />} label="Total" value={compliance.length} sub="Requirements" />
          </div>
        </Card>
        <Card title="Key Period Statistics (12 months)" icon={<CalendarCheck className="h-4 w-4" />}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Box icon={<CalendarCheck className="h-6 w-6 text-brand" />} label="On-Time Collection" value={`${yearStats.onTimeRate.toFixed(1)}%`} />
            <Box icon={<Clock className="h-6 w-6 text-brand" />} label="Avg. Collection Period" value={`${yearStats.avgCollectionDays} days`} />
            <Box icon={<RefreshCw className="h-6 w-6 text-brand" />} label="Tenant Turnover" value={`${turnover.rate.toFixed(1)}%`} />
            <Box icon={<Wrench className="h-6 w-6 text-brand" />} label="Maintenance Requests" value={maint} />
            <Box icon={<Megaphone className="h-6 w-6 text-brand" />} label="Notices Published" value={noticesPublished} />
            <Box icon={<MessageSquare className="h-6 w-6 text-brand" />} label="Queries Resolved" value={queriesHandled} />
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Recommended Reports" icon={<FileText className="h-4 w-4" />} bodyClass="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Report</th><th>Description</th><th>Download</th></tr></thead>
            <tbody>
              {Object.entries(REPORTS).map(([k, r]) => (
                <tr key={k}>
                  <td className="font-medium">{r.name}</td>
                  <td className="text-xs text-muted">{r.description}</td>
                  <td className="whitespace-nowrap">
                    <a href={`/api/reports/${k}?period=${period}`} className="btn-outline btn-sm"><Download className="h-3.5 w-3.5" /> PDF</a>{" "}
                    <a href={`/api/reports/${k}?period=${period}&format=csv`} className="btn-ghost btn-sm">CSV</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Compliance Register (Overall)" icon={<ShieldCheck className="h-4 w-4" />} bodyClass="max-h-[420px] overflow-auto">
          {compliance.length === 0 ? <Empty>No compliance records. Add them from each property&apos;s Finances & Compliance page.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Requirement</th><th>Property</th><th>Status</th><th>Next Due Date</th><th></th></tr></thead>
              <tbody>
                {compliance.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium">{r.complianceType.name}</td><td>{r.property.name}</td><td><StatusBadge status={r.status} /></td>
                    <td className={`whitespace-nowrap ${r.dueDate < new Date() ? "font-semibold text-accent" : ""}`}>{r.dueDate < new Date() ? "Overdue" : fmtDate(r.dueDate)}</td>
                    <td><Link href={`/manager/properties/${r.propertyId}/finance`} className="btn-outline btn-sm">View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}

function Box({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
      {icon}
      <div><div className="text-xs text-muted">{label}</div><div className="text-lg font-bold text-ink">{value} {sub && <span className="text-xs font-normal text-muted">{sub}</span>}</div></div>
    </div>
  );
}
