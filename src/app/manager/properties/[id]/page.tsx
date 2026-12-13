import Link from "next/link";
import { MapPin, Store, Users, Maximize2, Building2, Calendar, FileText, ChevronRight, Landmark, MessageSquare, Plus, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { collectionStats, propertyInvoiceWhere } from "@/lib/billing";
import { fmtDate, fmtPeriod, periodOf, zmw, zmw0 } from "@/lib/format";
import { PROPERTY_TYPES } from "@/lib/constants";
import { PageHeader, Card, StatusBadge, Field, Badge } from "@/components/ui";
import { PropertyThumb } from "@/components/PropertyCard";
import { Disclosure } from "@/components/Disclosure";
import { Modal } from "@/components/Modal";
import { SubmitButton } from "@/components/SubmitButton";
import { updatePropertyAction, addUnitAction, updateUnitAction, deleteUnitAction } from "@/lib/actions/manager";

export const metadata = { title: "Property" };

export default async function PropertyOverview({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const period = periodOf();
  const [p, stats, outstandingAgg, compliance, queryCounts] = await Promise.all([
    db.property.findUniqueOrThrow({
      where: { id },
      include: { units: { orderBy: { code: "asc" }, include: { leases: { where: { status: "ACTIVE" }, include: { tenant: true } } } } },
    }),
    collectionStats({ propertyId: id, period }),
    db.invoice.findMany({ where: { status: { in: ["UNPAID", "PARTIAL"] }, ...propertyInvoiceWhere(id) }, select: { amount: true, amountPaid: true } }),
    db.complianceRecord.findMany({ where: { propertyId: id }, select: { status: true } }),
    db.query.groupBy({ by: ["status"], where: { propertyId: id }, _count: true }),
  ]);
  const occupied = p.units.filter((u) => u.leases.length).length;
  const tenants = new Set(p.units.flatMap((u) => u.leases.map((l) => l.tenantId))).size;
  const area = p.units.reduce((s, u) => s + u.sqm, 0);
  const outstanding = outstandingAgg.reduce((s, i) => s + i.amount - i.amountPaid, 0);
  const notCompliant = compliance.filter((c) => c.status !== "COMPLIANT").length;
  const qc = (s: string) => queryCounts.find((q) => q.status === s)?._count ?? 0;
  const base = `/manager/properties/${id}`;

  return (
    <>
      <PageHeader title={p.name} crumbs={[{ href: "/manager", label: "Dashboard" }, { href: "/manager/properties", label: "Properties" }, { label: p.name }]} />

      <div className="card mb-5 grid gap-5 p-4 lg:grid-cols-[300px_1fr_240px]">
        <PropertyThumb name={p.name} imagePath={p.imagePath} className="h-48 w-full rounded-lg" />
        <div>
          <p className="text-sm text-ink/80">{p.description || "No description yet."}</p>
          {p.address && <p className="mt-1 text-xs text-muted">{p.address}</p>}
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <Mini icon={<MapPin className="h-5 w-5" />} label="Location" value={p.location} />
            <Mini icon={<Store className="h-5 w-5" />} label="Total Shops" value={p.units.length} />
            <Mini icon={<Users className="h-5 w-5" />} label="Active Tenants" value={tenants} />
            <Mini icon={<Maximize2 className="h-5 w-5" />} label="Lettable Area" value={`≈ ${area.toLocaleString()} m²`} />
          </div>
        </div>
        <div className="space-y-3 rounded-lg bg-slate-50 p-4 text-sm">
          <div className="flex items-center justify-between"><span className="flex items-center gap-2 font-semibold text-brand"><Building2 className="h-4 w-4" /> Property Status</span><StatusBadge status={p.status} /></div>
          <div className="flex items-center gap-2"><Calendar className="h-4 w-4 text-brand" /> Management Since: <b>{fmtDate(p.managementSince)}</b></div>
          <div className="flex items-center gap-2"><FileText className="h-4 w-4 text-brand" /> Property Type: <b>{p.type}</b></div>
          <Modal label="Edit Property" title="Edit Property" className="btn-outline btn-sm w-full" wide>
              <form action={updatePropertyAction} className="grid gap-3 md:grid-cols-2">
                <input type="hidden" name="id" value={p.id} />
                <Field label="Name"><input name="name" defaultValue={p.name} required className="input" /></Field>
                <Field label="Location"><input name="location" defaultValue={p.location} required className="input" /></Field>
                <Field label="Type"><select name="type" defaultValue={p.type} className="input">{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
                <Field label="Status"><select name="status" defaultValue={p.status} className="input"><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></Field>
                <Field label="Address"><input name="address" defaultValue={p.address} className="input" /></Field>
                <Field label="Management since"><input name="managementSince" type="date" defaultValue={p.managementSince.toISOString().slice(0, 10)} className="input" /></Field>
                <div className="md:col-span-2"><Field label="About"><textarea name="description" defaultValue={p.description} rows={3} className="input" /></Field></div>
                <div className="md:col-span-2"><Field label="Replace photo"><input name="image" type="file" accept="image/*" className="input py-1.5" /></Field></div>
                <div className="md:col-span-2"><SubmitButton>Save Changes</SubmitButton></div>
              </form>
          </Modal>
        </div>
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Section href={`${base}/tenants`} icon={<Users className="h-8 w-8" />} title="Tenant Details" sub="Manage tenants, lease information and occupancy for this property." border="border-t-brand"
          stats={[["Total Tenants", tenants], ["Occupied Shops", occupied], ["Vacant Shops", p.units.length - occupied]]} />
        <Section href={`${base}/finance`} icon={<Landmark className="h-8 w-8" />} title="Finances & Compliance Details" sub="View income, invoices, payments, compliance and statutory requirements." border="border-t-accent"
          stats={[[`Billed (${fmtPeriod(period)})`, zmw0(stats.billed)], ["Outstanding", <span key="o" className="text-accent">{zmw0(outstanding)}</span>], ["Compliance", notCompliant ? <Badge key="c" tone="amber">{notCompliant} to action</Badge> : <Badge key="c" tone="green">On Track</Badge>]]} />
        <Section href={`${base}/notices`} icon={<MessageSquare className="h-8 w-8" />} title="Queries" sub="View, respond to and track tenant queries and service requests." border="border-t-brand"
          stats={[["Open Queries", <span key="a" className="text-accent">{qc("OPEN")}</span>], ["In Progress", qc("IN_PROGRESS")], ["Resolved", <span key="b" className="text-emerald-600">{qc("RESOLVED")}</span>]]} />
      </div>

      <Card title="Shops / Units" icon={<Store className="h-4 w-4" />} bodyClass="">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Shop</th><th>Area (m²)</th><th className="text-right">List Rent</th><th className="text-right">Service Charge</th><th>Tenant</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {p.units.map((u) => {
                const l = u.leases[0];
                return (
                  <tr key={u.id}>
                    <td className="font-semibold">{u.code}</td>
                    <td>{u.sqm}</td>
                    <td className="text-right">{zmw(u.monthlyRent)}</td>
                    <td className="text-right">{zmw(u.serviceCharge)}</td>
                    <td>{l ? <Link className="font-medium text-brand hover:underline" href={`/manager/tenants/${l.tenantId}`}>{l.tenant.businessName}</Link> : "—"}</td>
                    <td>{l ? <Badge tone="green">Occupied</Badge> : <Badge tone="amber">Vacant</Badge>}</td>
                    <td className="whitespace-nowrap">
                      <div className="flex gap-1">
                        <Disclosure label="Edit" className="btn-ghost btn-sm">
                          <form action={updateUnitAction} className="mt-2 grid w-72 grid-cols-2 gap-2">
                            <input type="hidden" name="id" value={u.id} />
                            <input name="code" defaultValue={u.code} className="input" aria-label="Shop code" />
                            <input name="sqm" type="number" step="0.01" defaultValue={u.sqm} className="input" aria-label="Area" />
                            <input name="monthlyRent" type="number" step="0.01" defaultValue={u.monthlyRent} className="input" aria-label="Rent" />
                            <input name="serviceCharge" type="number" step="0.01" defaultValue={u.serviceCharge} className="input" aria-label="Service charge" />
                            <SubmitButton className="btn-primary btn-sm col-span-2">Save</SubmitButton>
                          </form>
                        </Disclosure>
                        {!l && (
                          <form action={deleteUnitAction}>
                            <input type="hidden" name="id" value={u.id} />
                            <SubmitButton className="btn-ghost btn-sm text-accent" confirm={`Delete shop ${u.code}?`}><Trash2 className="h-3.5 w-3.5" /></SubmitButton>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <form action={addUnitAction} className="grid gap-2 border-t border-line bg-slate-50 p-4 sm:grid-cols-5">
          <input type="hidden" name="propertyId" value={p.id} />
          <Field label="Shop no./letter *"><input name="code" required placeholder="A1" className="input" /></Field>
          <Field label="Area (m²) *"><input name="sqm" type="number" step="0.01" min="0.01" required className="input" /></Field>
          <Field label="Monthly rent (ZMW) *"><input name="monthlyRent" type="number" step="0.01" min="0" required className="input" /></Field>
          <Field label="Service charge (ZMW)"><input name="serviceCharge" type="number" step="0.01" min="0" defaultValue="0" className="input" /></Field>
          <div className="flex items-end"><SubmitButton className="btn-primary w-full"><Plus className="h-4 w-4" /> Add Unit</SubmitButton></div>
        </form>
      </Card>
    </>
  );
}

function Mini({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-brand">{icon}</span>
      <div><div className="text-xs text-muted">{label}</div><div className="font-bold text-ink">{value}</div></div>
    </div>
  );
}

function Section({ href, icon, title, sub, stats, border }: { href: string; icon: React.ReactNode; title: string; sub: string; stats: [string, React.ReactNode][]; border: string }) {
  return (
    <Link href={href} className={`card group border-t-4 ${border} block p-4 transition hover:shadow-md`}>
      <div className="flex items-start gap-3">
        <span className="text-brand">{icon}</span>
        <div className="flex-1"><h3 className="font-bold text-brand">{title}</h3><p className="text-xs text-muted">{sub}</p></div>
        <ChevronRight className="h-5 w-5 text-brand transition group-hover:translate-x-1" />
      </div>
      <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-lg bg-slate-50 py-2 text-center">
        {stats.map(([l, v]) => (
          <div key={l} className="px-1"><div className="text-[11px] text-muted">{l}</div><div className="font-bold text-brand">{v}</div></div>
        ))}
      </div>
    </Link>
  );
}
