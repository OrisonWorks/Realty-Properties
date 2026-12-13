import { Building2, Store, Users, PieChart, Search, Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { propertySummaries } from "@/lib/queries";
import { PROPERTY_TYPES } from "@/lib/constants";
import { PageHeader, StatRow, Stat, Field, Empty } from "@/components/ui";
import { PropertyCard } from "@/components/PropertyCard";
import { Disclosure } from "@/components/Disclosure";
import { SubmitButton } from "@/components/SubmitButton";
import { createPropertyAction } from "@/lib/actions/manager";

export const metadata = { title: "Properties" };

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; location?: string; status?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const all = await propertySummaries();
  const locations = [...new Set(all.map((p) => p.location))].sort();
  const q = (sp.q ?? "").toLowerCase();
  const list = all.filter(
    (p) =>
      (!q || p.name.toLowerCase().includes(q) || p.location.toLowerCase().includes(q)) &&
      (!sp.type || p.type === sp.type) &&
      (!sp.location || p.location === sp.location) &&
      (!sp.status || p.status === sp.status),
  );
  const units = all.reduce((s, p) => s + p.unitCount, 0);
  const occ = all.reduce((s, p) => s + p.occupied, 0);

  return (
    <>
      <PageHeader title="Properties" subtitle="All properties currently managed by Realty Project Sales." />
      <StatRow>
        <Stat icon={<Building2 className="h-8 w-8" />} label="Total Properties" value={all.length} />
        <Stat icon={<Store className="h-8 w-8" />} label="Total Shops/Units" value={units} />
        <Stat icon={<Users className="h-8 w-8" />} label="Total Tenants" value={all.reduce((s, p) => s + p.tenants, 0)} />
        <Stat icon={<PieChart className="h-8 w-8" />} label="Overall Occupancy" value={`${units ? ((occ / units) * 100).toFixed(1) : "0.0"}%`} />
      </StatRow>

      <div className="card mb-5 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex flex-1 flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted" />
              <input name="q" defaultValue={sp.q} placeholder="Search properties (name, location)…" className="input pl-9" />
            </div>
            <select name="type" defaultValue={sp.type ?? ""} className="input w-auto"><option value="">All Property Types</option>{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            <select name="location" defaultValue={sp.location ?? ""} className="input w-auto"><option value="">All Locations</option>{locations.map((l) => <option key={l}>{l}</option>)}</select>
            <select name="status" defaultValue={sp.status ?? ""} className="input w-auto"><option value="">All Statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select>
            <button className="btn-outline">Filter</button>
          </form>
        </div>
        <Disclosure label="Add Property" className="btn-primary mt-3" icon={false}>
          <form action={createPropertyAction} className="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-3">
            <Field label="Property name *"><input name="name" required className="input" /></Field>
            <Field label="Location (town/city) *"><input name="location" required placeholder="Lusaka" className="input" /></Field>
            <Field label="Property type"><select name="type" className="input">{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Address"><input name="address" className="input" /></Field>
            <Field label="Under management since"><input name="managementSince" type="date" className="input" /></Field>
            <Field label="Photo (JPG/PNG)"><input name="image" type="file" accept="image/*" className="input py-1.5" /></Field>
            <div className="md:col-span-3"><Field label="About the property"><textarea name="description" rows={2} className="input" /></Field></div>
            <div className="md:col-span-3"><SubmitButton><Plus className="h-4 w-4" /> Create Property</SubmitButton></div>
          </form>
        </Disclosure>
      </div>

      {list.length === 0 ? (
        <div className="card"><Empty>No properties match.</Empty></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{list.map((p) => <PropertyCard key={p.id} p={p} />)}</div>
      )}
      <p className="mt-3 text-xs text-muted">Showing {list.length} of {all.length} properties</p>
    </>
  );
}
