import { Lock, Phone, Store, Info, Building2, Maximize2, UserCircle2, TrendingUp } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { tenantLeases } from "@/lib/queries";
import { db } from "@/lib/db";
import { fmtDate, fmtPeriod, lastPeriods, zmw, periodOf } from "@/lib/format";
import { PageHeader, Card, StatusBadge, Field, Badge } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { updateContactAction, requestChangeAction, reportSalesAction } from "@/lib/actions/tenant";
import { changePasswordAction } from "@/lib/actions/auth";
import { Disclosure } from "@/components/Disclosure";

export const metadata = { title: "My Details" };

export default async function DetailsPage() {
  const { user, tenant } = await requireTenant();
  const [leases, requests, sales] = await Promise.all([
    tenantLeases(tenant.id),
    db.changeRequest.findMany({ where: { tenantId: tenant.id }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.salesReport.findMany({ where: { tenantId: tenant.id }, orderBy: { period: "desc" }, take: 6 }),
  ]);
  const fieldLabel: Record<string, string> = { businessName: "Business Name", businessType: "Business Type", email: "Email Address" };

  return (
    <>
      <PageHeader title="My Details" subtitle="View and manage your account and contact information." />
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <div className="card-pad h-fit text-center">
          <UserCircle2 className="mx-auto h-24 w-24 text-brand" />
          <h2 className="mt-2 text-lg font-bold text-brand">{tenant.businessName}</h2>
          <p className="text-xs text-muted">Tenant Account · {tenant.accountNo}</p>
          <div className="mt-2"><StatusBadge status={tenant.status} /></div>
          <div className="mt-5 space-y-2 border-t border-line pt-4 text-left text-sm">
            {leases.map((l) => (
              <div key={l.id} className="space-y-1.5 rounded-lg bg-slate-50 p-3">
                <div className="flex items-center gap-2"><Store className="h-4 w-4 text-brand" /> Shop {l.unit.code}</div>
                <div className="flex items-center gap-2"><Building2 className="h-4 w-4 text-brand" /> {l.unit.property.name}</div>
                <div className="flex items-center gap-2"><Maximize2 className="h-4 w-4 text-brand" /> {l.unit.sqm} m²</div>
                <div className="text-xs text-muted">Lease: {fmtDate(l.startDate)} – {fmtDate(l.endDate)}</div>
              </div>
            ))}
            <div className="flex items-center gap-2"><Store className="h-4 w-4 text-brand" /> Business: {tenant.businessType || "—"}</div>
          </div>
        </div>

        <div className="space-y-5">
          <Card title="Login Information" icon={<Lock className="h-4 w-4" />}>
            <dl className="grid gap-2 text-sm sm:grid-cols-[160px_1fr]">
              <dt className="text-muted">Username / Email</dt><dd className="font-medium">{user.email}</dd>
              <dt className="text-muted">Password</dt><dd>••••••••</dd>
            </dl>
            <Disclosure label="Change Password">
              <form action={changePasswordAction} className="mt-3 grid gap-3 sm:grid-cols-3">
                <input type="hidden" name="back" value="/tenant/details" />
                <Field label="Current password"><input name="current" type="password" required className="input" /></Field>
                <Field label="New password"><input name="new" type="password" minLength={8} required className="input" /></Field>
                <Field label="Confirm new password"><input name="confirm" type="password" minLength={8} required className="input" /></Field>
                <div className="sm:col-span-3"><SubmitButton>Update Password</SubmitButton></div>
              </form>
            </Disclosure>
          </Card>

          <Card title="Contact Information" icon={<Phone className="h-4 w-4" />}>
            <form action={updateContactAction} className="grid gap-3 sm:grid-cols-3">
              <Field label="Contact Person"><input name="contactPerson" defaultValue={tenant.contactPerson} className="input" /></Field>
              <Field label="Primary Contact"><input name="primaryPhone" defaultValue={tenant.primaryPhone} required className="input" /></Field>
              <Field label="Alternative Contact"><input name="altPhone" defaultValue={tenant.altPhone} className="input" /></Field>
              <div className="sm:col-span-3 flex items-center justify-between gap-3">
                <span className="text-xs text-muted">Email address: <b>{tenant.email}</b> (changes require approval)</span>
                <SubmitButton>Save Contact Details</SubmitButton>
              </div>
            </form>
          </Card>

          <Card title="Business Information" icon={<Store className="h-4 w-4" />} actions={<Badge tone="blue"><Lock className="mr-1 h-3 w-3" /> Change Requires Approval</Badge>}>
            <dl className="grid gap-2 text-sm sm:grid-cols-[160px_1fr]">
              <dt className="text-muted">Business Name</dt><dd className="font-medium">{tenant.businessName}</dd>
              <dt className="text-muted">Business Type</dt><dd className="font-medium">{tenant.businessType || "—"}</dd>
            </dl>
            <Disclosure label="Request Change">
              <form action={requestChangeAction} className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field label="Field">
                  <select name="field" className="input" required>
                    <option value="businessName">Business Name</option>
                    <option value="businessType">Business Type</option>
                    <option value="email">Email Address (login)</option>
                  </select>
                </Field>
                <Field label="New value"><input name="newValue" required className="input" /></Field>
                <Field label="Reason (optional)"><input name="reason" className="input" /></Field>
                <div className="sm:col-span-3"><SubmitButton>Submit for Approval</SubmitButton></div>
              </form>
            </Disclosure>
            {requests.length > 0 && (
              <table className="tbl mt-4">
                <thead><tr><th>Requested</th><th>Field</th><th>New value</th><th>Status</th></tr></thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id}><td>{fmtDate(r.createdAt)}</td><td>{fieldLabel[r.field] ?? r.field}</td><td>{r.newValue}</td><td><StatusBadge status={r.status} /></td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card title="Business Sales (Self-Reported)" icon={<TrendingUp className="h-4 w-4" />}>
            <p className="mb-3 text-xs text-muted">Optional: share your monthly sales with the property manager to support turnover analysis and lease reviews.</p>
            <form action={reportSalesAction} className="flex flex-wrap items-end gap-3">
              <Field label="Month">
                <select name="period" className="input" defaultValue={periodOf()}>
                  {lastPeriods(12).reverse().map((p) => <option key={p} value={p}>{fmtPeriod(p)}</option>)}
                </select>
              </Field>
              <Field label="Sales (ZMW)"><input name="amount" type="number" min="0" step="0.01" required className="input" /></Field>
              <SubmitButton>Save</SubmitButton>
            </form>
            {sales.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {sales.map((s) => (
                  <div key={s.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs"><div className="text-muted">{fmtPeriod(s.period)}</div><div className="font-bold text-brand">{zmw(s.amount)}</div></div>
                ))}
              </div>
            )}
          </Card>

          <div className="flex items-start gap-3 rounded-xl bg-brand-light p-4 text-sm text-brand">
            <Info className="mt-0.5 h-5 w-5 shrink-0" />
            <div><b>Important</b><br />Some changes (e.g. business name, email or shop details) require approval from the property manager. You will be notified once a decision is made.</div>
          </div>
        </div>
      </div>
    </>
  );
}
