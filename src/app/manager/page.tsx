import Link from "next/link";
import { Building2, Store, Users, MessageSquare, ArrowRight, Wallet, ClipboardCheck, AlertTriangle } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { propertySummaries } from "@/lib/queries";
import { collectionStats } from "@/lib/billing";
import { periodOf, fmtPeriod, zmw0 } from "@/lib/format";
import { PageHeader, StatRow, Stat, Card } from "@/components/ui";
import { PropertyCard } from "@/components/PropertyCard";
import { QueriesTable } from "@/components/QueriesTable";

export const metadata = { title: "Property Manager Dashboard" };

export default async function ManagerDashboard() {
  await requireStaff();
  const period = periodOf();
  const [props, activeTenants, openQueries, queries, approvals, pendingPayments, stats, compliance] = await Promise.all([
    propertySummaries(),
    db.tenant.count({ where: { status: "ACTIVE", leases: { some: { status: "ACTIVE" } } } }),
    db.query.count({ where: { status: { not: "RESOLVED" } } }),
    db.query.findMany({ where: { status: { not: "RESOLVED" } }, include: { tenant: true, property: true }, orderBy: [{ createdAt: "desc" }], take: 6 }),
    db.changeRequest.count({ where: { status: "PENDING" } }),
    db.payment.count({ where: { status: "PENDING", method: "BANK_TRANSFER", notes: { startsWith: "Tenant reports" } } }),
    collectionStats({ period }),
    db.complianceRecord.count({ where: { status: { not: "COMPLIANT" } } }),
  ]);
  const totalUnits = props.reduce((s, p) => s + p.unitCount, 0);

  return (
    <>
      <PageHeader title="Property Manager Dashboard" subtitle="Overview of managed properties, tenants, accounts and queries." />
      <StatRow>
        <Stat icon={<Building2 className="h-8 w-8" />} label="Properties Managed" value={props.length} />
        <Stat icon={<Store className="h-8 w-8" />} label="Total Shops/Units" value={totalUnits} />
        <Stat icon={<Users className="h-8 w-8" />} label="Active Tenants" value={activeTenants} />
        <Stat icon={<MessageSquare className="h-8 w-8" />} label="Open Queries" value={openQueries} tone={openQueries ? "accent" : "brand"} />
      </StatRow>

      {(approvals > 0 || pendingPayments > 0 || compliance > 0) && (
        <div className="mb-5 grid gap-3 md:grid-cols-3">
          {pendingPayments > 0 && <Alert href="/manager/accounts#pending" icon={<Wallet className="h-5 w-5" />} text={`${pendingPayments} bank transfer(s) awaiting confirmation`} />}
          {approvals > 0 && <Alert href="/manager/approvals" icon={<ClipboardCheck className="h-5 w-5" />} text={`${approvals} tenant change request(s) to review`} />}
          {compliance > 0 && <Alert href="/manager/reports" icon={<AlertTriangle className="h-5 w-5" />} text={`${compliance} compliance item(s) pending or not compliant`} />}
        </div>
      )}

      <Card
        title={<span className="flex items-center gap-2"><Building2 className="h-4 w-4" /> Managed Properties</span>}
        actions={<Link href="/manager/properties" className="text-sm font-semibold text-brand hover:underline">View All Properties →</Link>}
        className="mb-5"
      >
        {props.length === 0 ? (
          <p className="text-sm text-muted">No properties yet. <Link className="font-semibold text-brand underline" href="/manager/properties">Add your first property</Link>.</p>
        ) : (
          <div className="flex snap-x gap-4 overflow-x-auto pb-2 [&>*]:snap-start">
            {props.map((p) => <PropertyCard key={p.id} p={p} />)}
          </div>
        )}
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <Card
          title={<span className="flex items-center gap-2"><MessageSquare className="h-4 w-4" /> Open Queries <span className="rounded-full bg-accent px-2 text-xs text-white">{openQueries}</span></span>}
          actions={<Link href="/manager/notices?tab=queries" className="text-sm font-semibold text-brand hover:underline">View All Queries →</Link>}
          bodyClass=""
        >
          <QueriesTable queries={queries} />
        </Card>
        <Card title={`Collections · ${fmtPeriod(period)}`} icon={<Wallet className="h-4 w-4" />}>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Billed</dt><dd className="font-semibold">{zmw0(stats.billed)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Collected</dt><dd className="font-semibold text-emerald-700">{zmw0(stats.collected)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Outstanding</dt><dd className="font-semibold text-accent">{zmw0(stats.outstanding)}</dd></div>
            <div className="flex justify-between border-t border-line pt-2"><dt className="text-muted">Collection rate</dt><dd className="font-bold text-brand">{stats.collectionRate.toFixed(1)}%</dd></div>
          </dl>
          <Link href="/manager/accounts" className="btn-outline btn-sm mt-4 w-full">Open Accounts <ArrowRight className="h-3 w-3" /></Link>
        </Card>
      </div>
    </>
  );
}

function Alert({ href, icon, text }: { href: string; icon: React.ReactNode; text: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100">
      {icon} <span className="flex-1">{text}</span> <ArrowRight className="h-4 w-4" />
    </Link>
  );
}
