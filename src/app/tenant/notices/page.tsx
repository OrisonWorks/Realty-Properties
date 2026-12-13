import Link from "next/link";
import { Bell, MessageCircle, Phone, Mail, Megaphone, Wrench, Info, ShieldAlert, Paperclip, Send } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { noticesForTenant, tenantLeases } from "@/lib/queries";
import { fmtDate } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { QUERY_TYPES } from "@/lib/constants";
import { PageHeader, Card, StatusBadge, Empty, Field } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { submitQueryAction } from "@/lib/actions/tenant";

export const metadata = { title: "Notices & Queries" };

function NoticeIcon({ type }: { type: string }) {
  const c = "h-6 w-6";
  if (type === "Rent") return <Megaphone className={`${c} text-accent`} />;
  if (type === "Maintenance") return <Wrench className={`${c} text-brand`} />;
  if (type === "Safety" || type === "Compliance") return <ShieldAlert className={`${c} text-amber-600`} />;
  return <Info className={`${c} text-brand`} />;
}

export default async function TenantNoticesPage() {
  const { tenant } = await requireTenant();
  const [notices, queries, leases, s] = await Promise.all([
    noticesForTenant(tenant.id),
    db.query.findMany({ where: { tenantId: tenant.id }, orderBy: { updatedAt: "desc" }, include: { _count: { select: { replies: true } } } }),
    tenantLeases(tenant.id),
    getSettings(),
  ]);

  return (
    <>
      <PageHeader title="Notices & Queries" subtitle="View important notices from the property manager and lodge your queries." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={<span className="flex items-center gap-2"><Bell className="h-4 w-4" /> Notices</span>} bodyClass="divide-y divide-line">
          {notices.length === 0 && <Empty>No notices at the moment.</Empty>}
          {notices.map((n) => (
            <div key={n.id} className="flex gap-3 px-5 py-4">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-50"><NoticeIcon type={n.type} /></div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="font-semibold text-brand">{n.title}</h3>
                  <span className="text-xs text-muted">{fmtDate(n.publishedAt)}</span>
                </div>
                <p className="text-sm whitespace-pre-line text-ink/80">{n.message}</p>
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted">
                  <span>{n.type}</span>
                  <span>{n.property?.name ?? "All properties"}</span>
                  {n.expiresAt && <span>Until {fmtDate(n.expiresAt)}</span>}
                  {n.attachmentPath && (
                    <a href={fileUrl(n.attachmentPath)!} target="_blank" className="flex items-center gap-1 font-semibold text-brand hover:underline"><Paperclip className="h-3 w-3" /> Attachment</a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </Card>

        <div className="space-y-5">
          <Card title={<span className="flex items-center gap-2"><MessageCircle className="h-4 w-4" /> Lodge a Query</span>}>
            <p className="mb-3 text-sm text-muted">Have a question, concern or request? Send it to the property management team.</p>
            <form action={submitQueryAction} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Query Type *">
                  <select name="type" required className="input" defaultValue="">
                    <option value="" disabled>Select Query Type</option>
                    {QUERY_TYPES.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </Field>
                {leases.length > 1 ? (
                  <Field label="Shop">
                    <select name="unitId" className="input">
                      {leases.map((l) => <option key={l.id} value={l.unitId}>Shop {l.unit.code} – {l.unit.property.name}</option>)}
                    </select>
                  </Field>
                ) : (
                  <Field label="Subject"><input name="subject" maxLength={120} placeholder="Short summary" className="input" /></Field>
                )}
              </div>
              {leases.length > 1 && <Field label="Subject"><input name="subject" maxLength={120} placeholder="Short summary" className="input" /></Field>}
              <Field label="Your Message *"><textarea name="message" required rows={4} placeholder="Type your query here…" className="input" /></Field>
              <div className="flex justify-end"><SubmitButton><Send className="h-4 w-4" /> Submit Query</SubmitButton></div>
            </form>
          </Card>

          <Card title="My Queries" bodyClass="overflow-x-auto">
            {queries.length === 0 ? <Empty>You haven&apos;t lodged any queries yet.</Empty> : (
              <table className="tbl">
                <thead><tr><th>Ref</th><th>Subject</th><th>Date</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {queries.map((q) => (
                    <tr key={q.id}>
                      <td className="font-medium">{q.ref}</td>
                      <td className="max-w-[220px] truncate">{q.subject}</td>
                      <td>{fmtDate(q.createdAt)}</td>
                      <td><StatusBadge status={q.status} /></td>
                      <td><Link href={`/tenant/queries/${q.id}`} className="btn-outline btn-sm">View{q._count.replies ? ` (${q._count.replies})` : ""}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      </div>

      <div className="card mt-5 flex flex-wrap items-center gap-x-8 gap-y-2 bg-brand-light/60 px-5 py-4 text-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-brand text-white"><Phone className="h-5 w-5" /></span>
          <div><b className="text-brand">Contact Us for Urgent Matters</b><div className="text-xs text-muted">For issues that require immediate attention, reach us directly.</div></div>
        </div>
        <a href={`tel:${s.companyPhone1.replace(/\s/g, "")}`} className="flex items-center gap-2 font-semibold text-brand"><Phone className="h-4 w-4" /> {s.companyPhone1} | {s.companyPhone2}</a>
        <a href={`mailto:${s.companyEmail}`} className="flex items-center gap-2 font-semibold text-brand"><Mail className="h-4 w-4" /> {s.companyEmail}</a>
      </div>
    </>
  );
}
