import Link from "next/link";
import { Users, Store, CheckCircle2, AlertCircle, MessageSquare, FileText, Search, Plus, ChevronRight, Bell } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { balancesByTenant, overdueByTenant } from "@/lib/billing";
import { noticeStatus } from "@/lib/queries";
import { zmw0 } from "@/lib/format";
import { PageHeader, StatRow, Stat, Badge, Empty, Pager } from "@/components/ui";
import { Modal } from "@/components/Modal";
import { AddTenantForm } from "@/components/AddTenantForm";

export const metadata = { title: "Tenant List" };
const PER_PAGE = 12;

export default async function PropertyTenants({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; unit?: string; pay?: string; qs?: string; page?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const [property, leases, balances, notices, overdueMap] = await Promise.all([
    db.property.findUniqueOrThrow({ where: { id }, include: { units: { orderBy: { code: "asc" }, include: { leases: { where: { status: "ACTIVE" }, select: { id: true } } } } } }),
    db.lease.findMany({
      where: { status: "ACTIVE", unit: { propertyId: id } },
      include: { unit: true, tenant: { include: { queries: { where: { status: { not: "RESOLVED" } }, select: { id: true } } } } },
    }),
    balancesByTenant(),
    db.notice.findMany({ where: { OR: [{ propertyId: id }, { propertyId: null }] }, select: { status: true, expiresAt: true } }),
    overdueByTenant(),
  ]);

  // group leases by tenant
  const map = new Map<string, { tenant: (typeof leases)[number]["tenant"]; units: (typeof leases)[number]["unit"][]; rent: number }>();
  for (const l of leases) {
    const e = map.get(l.tenantId) ?? { tenant: l.tenant, units: [], rent: 0 };
    e.units.push(l.unit);
    e.rent += l.monthlyRent + l.serviceCharge;
    map.set(l.tenantId, e);
  }
  const rows = [...map.values()].map((r) => ({ ...r, balance: balances.get(r.tenant.id) ?? 0, overdue: overdueMap.get(r.tenant.id) ?? 0, openQueries: r.tenant.queries.length })).sort((a, b) => a.units[0].code.localeCompare(b.units[0].code, undefined, { numeric: true }));
  const inArrears = rows.filter((r) => r.overdue > 0).length;
  const openQ = rows.reduce((s, r) => s + r.openQueries, 0);

  const q = (sp.q ?? "").toLowerCase();
  const filtered = rows.filter(
    (r) =>
      (!q || r.tenant.businessName.toLowerCase().includes(q) || r.tenant.contactPerson.toLowerCase().includes(q)) &&
      (!sp.unit || r.units.some((u) => u.id === sp.unit)) &&
      (!sp.pay || (sp.pay === "arrears" ? r.overdue > 0 : r.overdue <= 0)) &&
      (!sp.qs || (sp.qs === "open" ? r.openQueries > 0 : r.openQueries === 0)),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const shown = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const vacant = property.units.filter((u) => u.leases.length === 0);
  const pct = (n: number) => (rows.length ? ((n / rows.length) * 100).toFixed(1) : "0.0");
  const qsFor = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    u.set("page", String(p));
    return `?${u}`;
  };

  return (
    <>
      <PageHeader
        title={`Tenant List – ${property.name}`}
        subtitle={`All tenants and tenancy details for ${property.name}.`}
        crumbs={[{ href: `/manager/properties/${id}`, label: property.name }, { label: "Tenant List" }]}
        actions={
          <Modal label={<><Plus className="h-4 w-4" /> Add Tenant</>} title={`Add Tenant – ${property.name}`} className="btn-primary" wide>
            <AddTenantForm back={`/manager/properties/${id}/tenants`} units={vacant.map((u) => ({ ...u, propertyName: property.name }))} />
          </Modal>
        }
      />
      <StatRow>
        <Stat icon={<Users className="h-7 w-7" />} label="Total Tenants" value={rows.length} />
        <Stat icon={<Store className="h-7 w-7" />} label="Total Shops/Units" value={property.units.length} />
        <Stat icon={<CheckCircle2 className="h-7 w-7" />} label="Up to Date" value={<>{rows.length - inArrears} <span className="text-xs font-normal">({pct(rows.length - inArrears)}%)</span></>} tone="green" />
        <Stat icon={<AlertCircle className="h-7 w-7" />} label="In Arrears" value={<>{inArrears} <span className="text-xs font-normal">({pct(inArrears)}%)</span></>} tone="accent" />
        <Stat icon={<MessageSquare className="h-7 w-7" />} label="Open Queries" value={openQ} />
        <Stat icon={<FileText className="h-7 w-7" />} label="Active Notices" value={notices.filter((n) => noticeStatus(n) === "ACTIVE").length} />
      </StatRow>

      <form className="card mb-4 flex flex-wrap gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted" />
          <input name="q" defaultValue={sp.q} placeholder="Search tenant (name or business)…" className="input pl-9" />
        </div>
        <select name="unit" defaultValue={sp.unit ?? ""} className="input w-auto"><option value="">All Units/Shops</option>{property.units.map((u) => <option key={u.id} value={u.id}>Shop {u.code}</option>)}</select>
        <select name="pay" defaultValue={sp.pay ?? ""} className="input w-auto"><option value="">All Payment Status</option><option value="uptodate">Up to Date</option><option value="arrears">In Arrears</option></select>
        <select name="qs" defaultValue={sp.qs ?? ""} className="input w-auto"><option value="">All Query Status</option><option value="open">Has Open Queries</option><option value="none">No Open Queries</option></select>
        <button className="btn-outline">Filter</button>
      </form>

      {shown.length === 0 ? <div className="card"><Empty>No tenants match.</Empty></div> : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((r) => (
            <Link key={r.tenant.id} href={`/manager/tenants/${r.tenant.id}`} className="card group flex items-center gap-3 p-4 transition hover:shadow-md">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{r.tenant.businessName.slice(0, 2).toUpperCase()}</div>
              <div className="min-w-0 flex-1 text-xs">
                <div className="flex items-center gap-2">
                  <b className="truncate text-sm text-brand">{r.tenant.businessName}</b>
                  {r.overdue > 0 ? <Badge tone="red">In Arrears</Badge> : <Badge tone="green">Up to Date</Badge>}
                </div>
                <div className="mt-1 text-ink/80">Shop {r.units.map((u) => u.code).join(", ")}</div>
                <div className="text-ink/80">Rent: {zmw0(r.rent)}</div>
                <div className={r.overdue > 0 ? "font-semibold text-accent" : "text-emerald-700"}>{r.overdue > 0 ? `Arrears: ${zmw0(r.overdue)}` : r.balance < 0 ? `Credit: ${zmw0(-r.balance)}` : r.balance > 0 ? `Due: ${zmw0(r.balance)}` : "Balance: ZMW 0"}</div>
              </div>
              <div className="flex flex-col items-end gap-1 text-xs text-muted">
                <span className="flex items-center gap-1" title="Open queries"><MessageSquare className="h-3.5 w-3.5" /> {r.openQueries}</span>
                <ChevronRight className="h-5 w-5 text-brand transition group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      )}
      <div className="mt-4 flex items-center justify-between text-sm text-muted">
        <span>Showing {shown.length ? (page - 1) * PER_PAGE + 1 : 0}–{(page - 1) * PER_PAGE + shown.length} of {filtered.length} tenants</span>
        <Pager page={page} pages={pages} href={qsFor} />
      </div>
      {vacant.length > 0 && <p className="mt-2 flex items-center gap-1 text-xs text-muted"><Bell className="h-3 w-3" /> Vacant: {vacant.map((u) => u.code).join(", ")}</p>}
    </>
  );
}
