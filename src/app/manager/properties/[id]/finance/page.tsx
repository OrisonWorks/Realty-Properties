import { Coins, Sigma, BarChart3, TrendingUp, ShieldCheck, FileText, Download, Plus, Trash2, Store, Users, Percent, CalendarClock, Upload } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { collectionStats } from "@/lib/billing";
import { propertyStatement, collectionTrend } from "@/lib/property-finance";
import { fmtDate, fmtPeriod, lastPeriods, periodOf, zmw, zmw0, label } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/constants";
import { PageHeader, StatRow, Stat, Card, StatusBadge, Field, Empty } from "@/components/ui";
import { BilledCollectedChart } from "@/components/Charts";
import { Modal } from "@/components/Modal";
import { SubmitButton } from "@/components/SubmitButton";
import { upsertComplianceAction, deleteComplianceAction, addLedgerEntryAction, deleteLedgerEntryAction } from "@/lib/actions/manager";

export const metadata = { title: "Finances & Compliance" };

export default async function PropertyFinance({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ period?: string }> }) {
  await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const periods = lastPeriods(12).reverse();
  const period = periods.includes(sp.period ?? "") ? sp.period! : periodOf();
  const [property, stats, st, trend, compliance, types, leasesDue] = await Promise.all([
    db.property.findUniqueOrThrow({ where: { id }, include: { units: { include: { leases: { where: { status: "ACTIVE" }, select: { tenantId: true } } } } } }),
    collectionStats({ propertyId: id, period }),
    propertyStatement(id, period),
    collectionTrend(6, id),
    db.complianceRecord.findMany({ where: { propertyId: id }, include: { complianceType: true }, orderBy: { dueDate: "asc" } }),
    db.complianceType.findMany({ orderBy: { name: "asc" } }),
    db.lease.count({ where: { status: "ACTIVE", unit: { propertyId: id }, endDate: { lte: new Date(Date.now() + 90 * 864e5) } } }),
  ]);
  const occupied = property.units.filter((u) => u.leases.length).length;
  const tenants = new Set(property.units.flatMap((u) => u.leases.map((l) => l.tenantId))).size;
  const back = `/manager/properties/${id}/finance?period=${period}`;

  return (
    <>
      <PageHeader
        title={`Finances and Compliance – ${property.name}`}
        subtitle="Financial performance, statutory compliance and key property statistics."
        crumbs={[{ href: "/manager/properties", label: "Properties" }, { href: `/manager/properties/${id}`, label: property.name }, { label: "Finances and Compliance" }]}
        actions={
          <form className="flex items-center gap-2">
            <select name="period" defaultValue={period} className="input w-auto">{periods.map((p) => <option key={p} value={p}>{fmtPeriod(p)}</option>)}</select>
            <button className="btn-outline">Go</button>
          </form>
        }
      />
      <StatRow>
        <Stat icon={<Coins className="h-7 w-7" />} label="Rentals Billed" value={zmw0(stats.billed)} sub={`(${fmtPeriod(period)})`} />
        <Stat icon={<Coins className="h-7 w-7" />} label="Rentals Collected" value={zmw0(stats.collected)} sub={`(${stats.collectionRate.toFixed(1)}%)`} tone="green" />
        <Stat icon={<Coins className="h-7 w-7" />} label="Rentals Pending" value={zmw0(stats.outstanding)} sub={`(${(100 - stats.collectionRate || 0).toFixed(1)}%)`} tone="accent" />
        <Stat icon={<BarChart3 className="h-7 w-7" />} label="Other Income" value={zmw0(st.otherIncome)} />
        <Stat icon={<Sigma className="h-7 w-7" />} label="Total Property Income" value={zmw0(st.totalIncome)} />
      </StatRow>

      <div className="mb-5 grid gap-5 xl:grid-cols-[260px_1fr_1.3fr]">
        <Card title="Property Statistics" icon={<BarChart3 className="h-4 w-4" />} bodyClass="p-4">
          <dl className="space-y-2 text-sm">
            {([
              [<Store key="a" className="h-4 w-4" />, "Total Shops/Units", property.units.length],
              [<Users key="b" className="h-4 w-4" />, "Occupied Units", occupied],
              [<Store key="c" className="h-4 w-4" />, "Vacant Units", property.units.length - occupied],
              [<Percent key="d" className="h-4 w-4" />, "Occupancy Rate", `${property.units.length ? ((occupied / property.units.length) * 100).toFixed(1) : 0}%`],
              [<Users key="e" className="h-4 w-4" />, "Total Tenants", tenants],
              [<CalendarClock key="f" className="h-4 w-4" />, "Leases Due (Next 90 Days)", leasesDue],
              [<TrendingUp key="g" className="h-4 w-4" />, "On-Time Collection", `${stats.onTimeRate.toFixed(1)}%`],
            ] as const).map(([icon, l, v]) => (
              <div key={l} className="flex items-center justify-between gap-2"><dt className="flex items-center gap-2 text-ink/80"><span className="text-brand">{icon}</span>{l}</dt><dd className="font-bold">{v}</dd></div>
            ))}
          </dl>
        </Card>

        <Card title="Rental Collections Trend" icon={<TrendingUp className="h-4 w-4" />} bodyClass="p-3">
          <BilledCollectedChart data={trend} />
        </Card>

        <Card title="Statutory Compliance" icon={<ShieldCheck className="h-4 w-4" />} bodyClass="overflow-x-auto" actions={
          <Modal label={<><Plus className="h-3.5 w-3.5" /> Add Compliance Record</>} title="Add / update compliance record">
            <ComplianceForm propertyId={id} back={back} types={types} />
          </Modal>
        }>
          {compliance.length === 0 ? <Empty>No compliance records yet.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Requirement</th><th>Status</th><th>Due Date</th><th>Certificate / Proof</th><th>Action</th></tr></thead>
              <tbody>
                {compliance.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.complianceType.name}{c.notes && <div className="text-[11px] text-muted">{c.notes}</div>}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td className="whitespace-nowrap">{fmtDate(c.dueDate)}</td>
                    <td>{c.certificatePath ? <a href={fileUrl(c.certificatePath)!} target="_blank" className="flex items-center gap-1 text-xs font-semibold text-brand hover:underline"><FileText className="h-3.5 w-3.5" /> View file</a> : <span className="text-xs text-muted">— No file uploaded</span>}</td>
                    <td className="whitespace-nowrap">
                      <Modal label={<Upload className="h-3.5 w-3.5" />} title={`Update – ${c.complianceType.name}`} className="btn-ghost btn-sm">
                        <ComplianceForm propertyId={id} back={back} types={types} current={c} />
                      </Modal>
                      <form action={deleteComplianceAction} className="inline">
                        <input type="hidden" name="id" value={c.id} />
                        <SubmitButton className="btn-ghost btn-sm text-accent" confirm="Remove this compliance record?"><Trash2 className="h-3.5 w-3.5" /></SubmitButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Card
        title="Overall Property Statement of Accounts"
        icon={<FileText className="h-4 w-4" />}
        actions={
          <div className="flex gap-2">
            <Modal label={<><Plus className="h-3.5 w-3.5" /> Record Income / Expense</>} title={`Record entry – ${fmtPeriod(period)}`}>
              <form action={addLedgerEntryAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="propertyId" value={id} />
                <input type="hidden" name="back" value={back} />
                <Field label="Type"><select name="kind" className="input"><option value="EXPENSE">Expense</option><option value="INCOME">Other Income</option></select></Field>
                <Field label="Period"><select name="period" defaultValue={period} className="input">{periods.map((p) => <option key={p} value={p}>{fmtPeriod(p)}</option>)}</select></Field>
                <div className="sm:col-span-2">
                  <Field label="Category *">
                    <input name="category" list="ledger-cats" required className="input" />
                    <datalist id="ledger-cats">{[...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => <option key={c} value={c} />)}</datalist>
                  </Field>
                </div>
                <Field label="Description"><input name="description" className="input" /></Field>
                <Field label="Amount (ZMW) *"><input name="amount" type="number" step="0.01" min="0.01" required className="input" /></Field>
                <div className="sm:col-span-2"><SubmitButton>Save Entry</SubmitButton></div>
              </form>
            </Modal>
            <a href={`/api/docs/property-statement?propertyId=${id}&period=${period}`} className="btn-outline btn-sm"><Download className="h-3.5 w-3.5" /> Download Statement</a>
          </div>
        }
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <table className="tbl">
            <thead><tr><th>Income</th><th className="text-right">Amount (ZMW)</th></tr></thead>
            <tbody>
              {st.income.map(([k, v]) => <tr key={k}><td>{k}</td><td className="text-right">{zmw(v, false)}</td></tr>)}
              <tr className="font-bold"><td>Total Income</td><td className="text-right">{zmw(st.totalIncome, false)}</td></tr>
            </tbody>
          </table>
          <table className="tbl">
            <thead><tr><th>Expenses</th><th className="text-right">Amount (ZMW)</th></tr></thead>
            <tbody>
              {st.expenses.length === 0 && <tr><td colSpan={2} className="text-muted">No expenses recorded for {fmtPeriod(period)}.</td></tr>}
              {st.expenses.map(([k, v]) => <tr key={k}><td>{k}</td><td className="text-right">({zmw(v, false)})</td></tr>)}
              <tr className="font-bold"><td>Total Expenses</td><td className="text-right">({zmw(st.totalExpenses, false)})</td></tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-lg bg-brand px-5 py-3 text-white">
          <span className="font-semibold">Net Property Income ({fmtPeriod(period)})</span>
          <span className="text-xl font-bold">{zmw(st.net)}</span>
        </div>
        {st.ledger.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold text-brand">Ledger entries ({st.ledger.length})</summary>
            <table className="tbl mt-2">
              <thead><tr><th>Type</th><th>Category</th><th>Description</th><th className="text-right">Amount</th><th></th></tr></thead>
              <tbody>
                {st.ledger.map((e) => (
                  <tr key={e.id}>
                    <td>{e.kind === "INCOME" ? "Income" : "Expense"}</td><td>{e.category}</td><td>{e.description}</td><td className="text-right">{zmw(e.amount, false)}</td>
                    <td><form action={deleteLedgerEntryAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value={back} /><SubmitButton className="btn-ghost btn-sm text-accent" confirm="Delete entry?"><Trash2 className="h-3.5 w-3.5" /></SubmitButton></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </Card>
    </>
  );
}

function ComplianceForm({ propertyId, back, types, current }: { propertyId: string; back: string; types: { id: string; name: string }[]; current?: { complianceTypeId: string; status: string; dueDate: Date; notes: string } }) {
  return (
    <form action={upsertComplianceAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="back" value={back} />
      <div className="sm:col-span-2">
        <Field label="Requirement *" hint="Manage the list of requirement types in Settings → Compliance Setup">
          <select name="complianceTypeId" defaultValue={current?.complianceTypeId} required className="input">{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </Field>
      </div>
      <Field label="Status"><select name="status" defaultValue={current?.status ?? "PENDING"} className="input">{["COMPLIANT", "PENDING", "NOT_COMPLIANT"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
      <Field label="Due / expiry date *"><input name="dueDate" type="date" required defaultValue={current?.dueDate.toISOString().slice(0, 10)} className="input" /></Field>
      <div className="sm:col-span-2"><Field label="Certificate / proof (PDF or image)"><input name="certificate" type="file" accept=".pdf,image/*" className="input py-1.5" /></Field></div>
      <div className="sm:col-span-2"><Field label="Notes"><input name="notes" defaultValue={current?.notes} className="input" /></Field></div>
      <div className="sm:col-span-2"><SubmitButton>Save</SubmitButton></div>
    </form>
  );
}
