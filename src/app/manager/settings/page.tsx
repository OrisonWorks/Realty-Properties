/* eslint-disable @next/next/no-html-link-for-pages -- report/backup links are file downloads, not pages */
import Link from "next/link";
import { Settings, Users, ShieldCheck, Building2, ClipboardList, Bell, FileText, Plug, Database, History, KeyRound, Trash2, Download, Play } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings, flag } from "@/lib/settings";
import { onlinePaymentsEnabled } from "@/lib/payments";
import { fmtDateTime, label } from "@/lib/format";
import { PageHeader, StatRow, Stat, Card, Field, StatusBadge, Empty, Badge, Pager } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { Modal } from "@/components/Modal";
import { saveSettingsAction, createUserAction, updateUserAction, resetPasswordAction, addComplianceTypeAction, deleteComplianceTypeAction, runAutomationAction } from "@/lib/actions/admin";

export const metadata = { title: "Settings" };

const SECTIONS = [
  ["general", "General Settings", Settings],
  ["users", "User Management", Users],
  ["roles", "Roles & Permissions", ShieldCheck],
  ["properties", "Property Setup", Building2],
  ["compliance", "Compliance Setup", ClipboardList],
  ["automation", "Notifications & Alerts", Bell],
  ["templates", "Templates & Payment Details", FileText],
  ["integrations", "System Integrations", Plug],
  ["data", "Data & Backups", Database],
  ["audit", "Audit & Activity Log", History],
] as const;

const PERMISSIONS: [string, boolean, boolean, boolean][] = [
  ["View own account, invoices, receipts & statements", true, false, false],
  ["Make payments & lodge queries", true, false, false],
  ["Manage properties, units & tenants", false, true, true],
  ["Record payments, issue/void invoices", false, true, true],
  ["Publish notices & respond to queries", false, true, true],
  ["Approve tenant change requests", false, true, true],
  ["View accounts, reports & compliance", false, true, true],
  ["System settings, users & roles", false, false, true],
  ["Automation, integrations & backups", false, false, true],
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ section?: string; page?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const section = SECTIONS.some(([k]) => k === sp.section) ? sp.section! : "general";
  const s = await getSettings();
  const [userCount, propertyCount, typeCount] = await Promise.all([db.user.count({ where: { role: { not: "TENANT" } } }), db.property.count(), db.complianceType.count()]);
  const rules = [s.autoGenerateInvoices, s.sendPaymentReminders, s.complianceExpiryAlerts, s.overdueNotifications].filter(flag).length;

  return (
    <>
      <PageHeader title="Settings" subtitle="Configure and manage system preferences, users, properties and operational settings." crumbs={[{ label: "Settings" }]} />
      <StatRow>
        <Stat icon={<Users className="h-7 w-7" />} label="Staff Users" value={userCount} />
        <Stat icon={<KeyRound className="h-7 w-7" />} label="Roles" value={3} />
        <Stat icon={<Building2 className="h-7 w-7" />} label="Properties" value={propertyCount} />
        <Stat icon={<ClipboardList className="h-7 w-7" />} label="Compliance Types" value={typeCount} />
        <Stat icon={<Bell className="h-7 w-7" />} label="Automation Rules On" value={rules} />
      </StatRow>
      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        <nav className="card h-fit p-2">
          {SECTIONS.map(([k, l, Icon]) => (
            <Link key={k} href={`?section=${k}`} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${section === k ? "bg-brand text-white" : "text-ink hover:bg-brand-light"}`}>
              <Icon className="h-4 w-4" /> {l}
            </Link>
          ))}
        </nav>
        <div className="space-y-5">
          {section === "general" && (
            <Card title="Company Information" icon={<Building2 className="h-4 w-4" />}>
              <form action={saveSettingsAction} className="grid gap-3 md:grid-cols-2">
                <input type="hidden" name="section" value="general" />
                <Field label="Company name"><input name="companyName" defaultValue={s.companyName} className="input" /></Field>
                <Field label="ZIEA membership no."><input name="zieaNo" defaultValue={s.zieaNo} className="input" /></Field>
                <div className="md:col-span-2"><Field label="Address"><input name="companyAddress" defaultValue={s.companyAddress} className="input" /></Field></div>
                <Field label="Phone (1)"><input name="companyPhone1" defaultValue={s.companyPhone1} className="input" /></Field>
                <Field label="Phone (2)"><input name="companyPhone2" defaultValue={s.companyPhone2} className="input" /></Field>
                <Field label="Company email" hint="Shown to tenants for urgent matters and on documents"><input name="companyEmail" type="email" defaultValue={s.companyEmail} className="input" /></Field>
                <Field label="Financial year start"><select name="financialYearStart" defaultValue={s.financialYearStart} className="input">{["January", "April", "July", "October"].map((m) => <option key={m}>{m}</option>)}</select></Field>
                <Field label="Currency"><input name="currency" defaultValue={s.currency} disabled className="input" /></Field>
                <Field label="Time zone"><input value="(CAT) Lusaka – UTC+02:00" disabled className="input" readOnly /></Field>
                <div className="md:col-span-2"><SubmitButton>Save</SubmitButton></div>
              </form>
            </Card>
          )}

          {section === "users" && <UsersSection meId={me.id} page={Number(sp.page) || 1} />}

          {section === "roles" && (
            <Card title="Roles & Permissions" icon={<ShieldCheck className="h-4 w-4" />} bodyClass="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Permission</th><th className="text-center">Tenant</th><th className="text-center">Property Manager</th><th className="text-center">System Administrator</th></tr></thead>
                <tbody>{PERMISSIONS.map(([p, t, m, a]) => <tr key={p}><td>{p}</td>{[t, m, a].map((v, i) => <td key={i} className="text-center">{v ? "✔" : "—"}</td>)}</tr>)}</tbody>
              </table>
              <p className="p-4 text-xs text-muted">The System Administrator controls the entire platform; Property Managers manage day-to-day property operations. Assign roles under User Management.</p>
            </Card>
          )}

          {section === "properties" && (
            <Card title="Property Setup" icon={<Building2 className="h-4 w-4" />}>
              <p className="text-sm text-muted">Properties, shops/units and rents are managed from the Properties area.</p>
              <Link href="/manager/properties" className="btn-primary mt-3">Go to Properties</Link>
            </Card>
          )}

          {section === "compliance" && <ComplianceSection />}

          {section === "automation" && (
            <>
              <Card title="Automated Settings" icon={<Bell className="h-4 w-4" />}>
                <form action={saveSettingsAction} className="space-y-4">
                  <input type="hidden" name="section" value="automation" />
                  {([
                    ["autoGenerateInvoices", "Auto-generate monthly rent invoices"],
                    ["sendPaymentReminders", "Send payment reminders to tenants before the due date"],
                    ["overdueNotifications", "Overdue rent notifications (tenant + managers)"],
                    ["complianceExpiryAlerts", "Compliance expiry alerts (e.g. insurance, licences)"],
                  ] as const).map(([k, l]) => (
                    <label key={k} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm">
                      {l}
                      <input type="hidden" name={`${k}__present`} value="1" />
                      <input type="checkbox" name={k} defaultChecked={flag(s[k])} className="h-5 w-5 accent-brand" />
                    </label>
                  ))}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Rent due day of month"><input name="invoiceDueDay" type="number" min={1} max={31} defaultValue={s.invoiceDueDay} className="input" /></Field>
                    <Field label="Reminder days before due"><input name="reminderDaysBefore" type="number" min={0} max={30} defaultValue={s.reminderDaysBefore} className="input" /></Field>
                    <Field label="Compliance alert days ahead"><input name="complianceAlertDays" type="number" min={1} max={180} defaultValue={s.complianceAlertDays} className="input" /></Field>
                  </div>
                  <SubmitButton>Save</SubmitButton>
                </form>
              </Card>
              <Card title="Run Automation Now" icon={<Play className="h-4 w-4" />}>
                <p className="mb-3 text-sm text-muted">Automation runs daily via the scheduled endpoint <code className="rounded bg-slate-100 px-1">GET /api/cron</code> (Authorization: Bearer CRON_SECRET). You can also run it now; it never creates duplicates.</p>
                <form action={runAutomationAction}><SubmitButton><Play className="h-4 w-4" /> Run now</SubmitButton></form>
              </Card>
            </>
          )}

          {section === "templates" && (
            <Card title="Payment Details & Document Text" icon={<FileText className="h-4 w-4" />}>
              <form action={saveSettingsAction} className="space-y-3">
                <input type="hidden" name="section" value="templates" />
                <Field label="Bank details (shown on invoices and the bank transfer page)" hint="Separate lines with ' · '">
                  <textarea name="bankDetails" defaultValue={s.bankDetails} rows={3} className="input" />
                </Field>
                <SubmitButton>Save</SubmitButton>
              </form>
            </Card>
          )}

          {section === "integrations" && (
            <Card title="System Integrations" icon={<Plug className="h-4 w-4" />}>
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
                  <dt><b>Payment gateway</b><div className="text-xs text-muted">Visa / Mobile Money (MTN, Airtel). Set PAYMENT_PROVIDER and keys in the server environment.</div></dt>
                  <dd>{!onlinePaymentsEnabled() ? <Badge tone="amber">Not connected (card and mobile money hidden)</Badge> : (process.env.PAYMENT_PROVIDER || "sandbox") === "sandbox" ? <Badge tone="amber">Sandbox (test mode)</Badge> : <Badge tone="green">{process.env.PAYMENT_PROVIDER}</Badge>}</dd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
                  <dt><b>Email (SMTP)</b><div className="text-xs text-muted">Tenant notifications, receipts and reminders.</div></dt>
                  <dd>{process.env.SMTP_HOST ? <Badge tone="green">Connected: {process.env.SMTP_HOST}</Badge> : <Badge tone="amber">Not configured (logged to console)</Badge>}</dd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
                  <dt><b>Scheduled automation</b><div className="text-xs text-muted">Daily call to /api/cron.</div></dt>
                  <dd>{process.env.CRON_SECRET ? <Badge tone="green">Secret set</Badge> : <Badge tone="red">CRON_SECRET missing</Badge>}</dd>
                </div>
              </dl>
            </Card>
          )}

          {section === "data" && (
            <Card title="Data & Backups" icon={<Database className="h-4 w-4" />}>
              <p className="mb-3 text-sm text-muted">Download a full JSON export of all records, or export registers as spreadsheets. The database host (Neon) also keeps automatic point-in-time backups.</p>
              <div className="flex flex-wrap gap-2">
                <a href="/api/admin/backup" className="btn-primary"><Download className="h-4 w-4" /> Download Data Export (JSON)</a>
                <a href="/api/reports/tenants?format=csv" className="btn-outline">Tenant Register (CSV)</a>
                <a href="/api/reports/compliance?format=csv" className="btn-outline">Compliance Register (CSV)</a>
                <a href="/api/reports/arrears?format=csv" className="btn-outline">Arrears (CSV)</a>
              </div>
              <p className="mt-3 text-xs text-muted">Uploaded files (leases, certificates, notice attachments) are kept in private file storage (Vercel Blob when hosted, <code>storage/uploads</code> when run locally).</p>
            </Card>
          )}

          {section === "audit" && <AuditSection page={Number(sp.page) || 1} />}
        </div>
      </div>
    </>
  );
}

async function UsersSection({ meId, page }: { meId: string; page: number }) {
  const per = 20;
  const [users, total] = await Promise.all([
    db.user.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }], skip: (page - 1) * per, take: per, include: { tenant: true } }),
    db.user.count(),
  ]);
  return (
    <Card
      title="User Management"
      icon={<Users className="h-4 w-4" />}
      bodyClass="overflow-x-auto"
      actions={
        <Modal label="+ Add Staff User" title="Add staff user" className="btn-primary btn-sm">
          <form action={createUserAction} className="grid gap-3">
            <Field label="Full name *"><input name="name" required className="input" /></Field>
            <Field label="Email *"><input name="email" type="email" required className="input" /></Field>
            <Field label="Role *"><select name="role" className="input"><option value="MANAGER">Property Manager</option><option value="ADMIN">System Administrator</option></select></Field>
            <Field label="Password" hint="Blank = generate a temporary password"><input name="password" minLength={8} className="input" /></Field>
            <SubmitButton>Create User</SubmitButton>
          </form>
        </Modal>
      }
    >
      <table className="tbl">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last login</th><th>Actions</th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td className="font-medium">{u.tenant?.businessName ?? u.name}{u.id === meId && <span className="ml-1 text-xs text-muted">(you)</span>}</td>
              <td>{u.email}</td>
              <td>{label(u.role)}</td>
              <td><StatusBadge status={u.active ? "ACTIVE" : "INACTIVE"} /></td>
              <td className="text-xs">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "Never"}</td>
              <td className="whitespace-nowrap">
                <Modal label="Edit" title={`Edit ${u.email}`} className="btn-ghost btn-sm">
                  <form action={updateUserAction} className="grid gap-3">
                    <input type="hidden" name="id" value={u.id} />
                    <Field label="Name"><input name="name" defaultValue={u.name} className="input" /></Field>
                    {u.role !== "TENANT" && <Field label="Role"><select name="role" defaultValue={u.role} className="input"><option value="MANAGER">Property Manager</option><option value="ADMIN">System Administrator</option></select></Field>}
                    <Field label="Status"><select name="active" defaultValue={String(u.active)} className="input"><option value="true">Active</option><option value="false">Disabled</option></select></Field>
                    <SubmitButton>Save</SubmitButton>
                  </form>
                </Modal>
                <form action={resetPasswordAction} className="inline">
                  <input type="hidden" name="id" value={u.id} />
                  <SubmitButton className="btn-ghost btn-sm" confirm={`Reset password for ${u.email}?`}>Reset password</SubmitButton>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex justify-end p-3"><Pager page={page} pages={Math.ceil(total / per)} href={(p) => `?section=users&page=${p}`} /></div>
    </Card>
  );
}

async function ComplianceSection() {
  const types = await db.complianceType.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { records: true } } } });
  return (
    <Card title="Compliance Requirement Types" icon={<ClipboardList className="h-4 w-4" />} bodyClass="">
      <table className="tbl">
        <thead><tr><th>Requirement</th><th>Description</th><th>Used by</th><th></th></tr></thead>
        <tbody>
          {types.map((t) => (
            <tr key={t.id}>
              <td className="font-medium">{t.name}</td><td className="text-xs text-muted">{t.description}</td><td>{t._count.records} properties</td>
              <td>
                <form action={deleteComplianceTypeAction}>
                  <input type="hidden" name="id" value={t.id} />
                  <SubmitButton className="btn-ghost btn-sm text-accent" confirm={`Remove ${t.name}?`}><Trash2 className="h-3.5 w-3.5" /></SubmitButton>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={addComplianceTypeAction} className="flex flex-wrap items-end gap-2 border-t border-line bg-slate-50 p-4">
        <Field label="Requirement name *"><input name="name" required className="input" /></Field>
        <div className="min-w-[240px] flex-1"><Field label="Description"><input name="description" className="input" /></Field></div>
        <SubmitButton>Add Type</SubmitButton>
      </form>
    </Card>
  );
}

async function AuditSection({ page }: { page: number }) {
  const per = 50;
  const where = { action: { not: "AUTOMATION" } };
  const [logs, total] = await Promise.all([
    db.auditLog.findMany({ where, include: { user: true }, orderBy: { createdAt: "desc" }, skip: (page - 1) * per, take: per }),
    db.auditLog.count({ where }),
  ]);
  return (
    <Card title="Audit & Activity Log" icon={<History className="h-4 w-4" />} bodyClass="overflow-x-auto">
      {logs.length === 0 ? <Empty>No activity yet.</Empty> : (
        <table className="tbl">
          <thead><tr><th>When</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}><td className="text-xs whitespace-nowrap">{fmtDateTime(l.createdAt)}</td><td className="text-xs">{l.user?.email ?? "System"}</td><td className="text-xs font-semibold">{l.action}</td><td className="text-xs">{l.entity}</td><td className="max-w-xs truncate text-xs text-muted" title={l.details}>{l.details}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="flex justify-end p-3"><Pager page={page} pages={Math.ceil(total / per)} href={(p) => `?section=audit&page=${p}`} /></div>
    </Card>
  );
}
