import Link from "next/link";
import { Megaphone, MessageSquare, AlertCircle, RefreshCw, CheckCircle2, Search, PenSquare, Eye, Archive, Trash2, RotateCcw, Paperclip } from "lucide-react";
import { db } from "@/lib/db";
import { noticeStatus } from "@/lib/queries";
import { fmtDate, label } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { NOTICE_TYPES } from "@/lib/constants";
import { StatRow, Stat, Card, StatusBadge, Badge, Field, Empty } from "./ui";
import { QueriesTable } from "./QueriesTable";
import { Modal } from "./Modal";
import { SubmitButton } from "./SubmitButton";
import { createNoticeAction, setNoticeStatusAction, updateNoticeAction } from "@/lib/actions/manager";

type SP = { tab?: string; q?: string; nstatus?: string; qstatus?: string; property?: string; days?: string };

export async function NoticesQueriesView({ propertyId, sp, basePath }: { propertyId?: string; sp: SP; basePath: string }) {
  const scopeProperty = propertyId ?? (sp.property || undefined);
  const days = Number(sp.days) || 0;
  const since = days ? new Date(Date.now() - days * 864e5) : undefined;
  const q = sp.q?.trim();

  const [properties, notices, queries, qCounts] = await Promise.all([
    db.property.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.notice.findMany({
      where: {
        ...(scopeProperty ? { OR: [{ propertyId: scopeProperty }, { propertyId: null }] } : {}),
        ...(since ? { publishedAt: { gte: since } } : {}),
        ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
      },
      include: { property: true },
      orderBy: { publishedAt: "desc" },
    }),
    db.query.findMany({
      where: {
        ...(scopeProperty ? { propertyId: scopeProperty } : {}),
        ...(since ? { createdAt: { gte: since } } : {}),
        ...(sp.qstatus ? { status: sp.qstatus } : {}),
        ...(q ? { OR: [{ ref: { contains: q, mode: "insensitive" as const } }, { subject: { contains: q, mode: "insensitive" as const } }, { tenant: { businessName: { contains: q, mode: "insensitive" as const } } }] } : {}),
      },
      include: { tenant: true, property: true },
      orderBy: [{ updatedAt: "desc" }],
      take: 100,
    }),
    db.query.groupBy({ by: ["status"], where: { ...(scopeProperty ? { propertyId: scopeProperty } : {}), ...(since ? { createdAt: { gte: since } } : {}) }, _count: true }),
  ]);
  const shownNotices = notices.filter((n) => !sp.nstatus || noticeStatus(n) === sp.nstatus);
  const count = (s: string) => qCounts.find((c) => c.status === s)?._count ?? 0;
  const tab = sp.tab ?? "both";
  const link = (patch: Partial<SP>) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `${basePath}?${u}`;
  };
  const back = link({});

  return (
    <>
      <StatRow>
        <Stat icon={<Megaphone className="h-7 w-7" />} label="Active Notices" value={notices.filter((n) => noticeStatus(n) === "ACTIVE").length} />
        <Stat icon={<MessageSquare className="h-7 w-7" />} label="Total Queries" value={qCounts.reduce((s, c) => s + c._count, 0)} />
        <Stat icon={<AlertCircle className="h-7 w-7" />} label="Open Queries" value={count("OPEN")} tone="accent" />
        <Stat icon={<RefreshCw className="h-7 w-7" />} label="In Progress" value={count("IN_PROGRESS")} tone="amber" />
        <Stat icon={<CheckCircle2 className="h-7 w-7" />} label="Resolved" value={count("RESOLVED")} tone="green" />
      </StatRow>

      <form className="card mb-4 flex flex-wrap gap-2 p-3" action={basePath}>
        <input type="hidden" name="tab" value={tab} />
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted" />
          <input name="q" defaultValue={sp.q} placeholder="Search notices or queries (reference, tenant, subject)…" className="input pl-9" />
        </div>
        {!propertyId && (
          <select name="property" defaultValue={sp.property ?? ""} className="input w-auto"><option value="">All Properties</option>{properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        )}
        <select name="days" defaultValue={sp.days ?? ""} className="input w-auto"><option value="">All Time</option><option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="90">Last 90 Days</option></select>
        <select name="nstatus" defaultValue={sp.nstatus ?? ""} className="input w-auto"><option value="">All Notice Statuses</option><option value="ACTIVE">Active</option><option value="EXPIRED">Expired</option><option value="ARCHIVED">Archived</option></select>
        <select name="qstatus" defaultValue={sp.qstatus ?? ""} className="input w-auto"><option value="">All Query Statuses</option><option value="OPEN">Open</option><option value="IN_PROGRESS">In Progress</option><option value="RESOLVED">Resolved</option></select>
        <button className="btn-outline">Filter</button>
      </form>

      <div className="mb-4 grid grid-cols-3 overflow-hidden rounded-xl ring-1 ring-line">
        {([["notices", "Notices", Megaphone], ["queries", "Queries", MessageSquare], ["post", "Post Notice", PenSquare]] as const).map(([k, l, Icon]) => (
          <Link key={k} href={link({ tab: tab === k ? "both" : k })} className={`flex items-center justify-center gap-2 py-2.5 text-sm font-semibold ${tab === k ? "bg-brand text-white" : "bg-surface text-brand hover:bg-brand-light"}`}>
            <Icon className="h-4 w-4" /> {l}
          </Link>
        ))}
      </div>

      <div className={`grid gap-5 ${tab === "both" ? "2xl:grid-cols-2" : ""}`}>
        {(tab === "both" || tab === "notices") && (
          <Card title={<span className="flex items-center gap-2"><Megaphone className="h-4 w-4" /> Notices</span>} bodyClass="overflow-x-auto">
            {shownNotices.length === 0 ? <Empty>No notices.</Empty> : (
              <table className="tbl">
                <thead><tr><th>Ref.</th><th>Title</th>{!propertyId && <th>Property</th>}<th>Type</th><th>Published</th><th>Expiry</th><th>Status</th><th>Audience</th><th>Action</th></tr></thead>
                <tbody>
                  {shownNotices.map((n) => {
                    const st = noticeStatus(n);
                    return (
                      <tr key={n.id}>
                        <td className="text-xs">{n.number}</td>
                        <td className="max-w-[180px] font-medium">{n.title}{n.attachmentPath && <Paperclip className="ml-1 inline h-3 w-3 text-muted" />}</td>
                        {!propertyId && <td className="text-xs">{n.property?.name ?? "All Properties"}</td>}
                        <td><Badge tone={n.type === "Safety" || n.type === "Compliance" ? "amber" : n.type === "Maintenance" ? "blue" : n.type === "Rent" ? "red" : "purple"}>{n.type}</Badge></td>
                        <td className="whitespace-nowrap text-xs">{fmtDate(n.publishedAt)}</td>
                        <td className="whitespace-nowrap text-xs">{n.expiresAt ? fmtDate(n.expiresAt) : "–"}</td>
                        <td><StatusBadge status={st} /></td>
                        <td className="text-xs whitespace-nowrap">{label(n.audience)}</td>
                        <td className="whitespace-nowrap">
                          <div className="flex gap-0.5">
                            <Modal label={<Eye className="h-3.5 w-3.5" />} title={n.title} className="btn-ghost btn-sm">
                              <p className="text-sm whitespace-pre-line">{n.message}</p>
                              {n.attachmentPath && <a href={fileUrl(n.attachmentPath)!} target="_blank" className="btn-outline btn-sm mt-3"><Paperclip className="h-3.5 w-3.5" /> Attachment</a>}
                            </Modal>
                            <Modal label={<PenSquare className="h-3.5 w-3.5" />} title={`Edit ${n.number}`} className="btn-ghost btn-sm">
                              <form action={updateNoticeAction} className="space-y-3">
                                <input type="hidden" name="id" value={n.id} /><input type="hidden" name="back" value={back} />
                                <Field label="Title"><input name="title" defaultValue={n.title} required className="input" /></Field>
                                <Field label="Type"><select name="type" defaultValue={n.type} className="input">{NOTICE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
                                <Field label="Expiry"><input name="expiresAt" type="date" defaultValue={n.expiresAt?.toISOString().slice(0, 10)} className="input" /></Field>
                                <Field label="Message"><textarea name="message" rows={4} defaultValue={n.message} required className="input" /></Field>
                                <SubmitButton>Save</SubmitButton>
                              </form>
                            </Modal>
                            <form action={setNoticeStatusAction}>
                              <input type="hidden" name="id" value={n.id} /><input type="hidden" name="back" value={back} />
                              <input type="hidden" name="status" value={n.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED"} />
                              <SubmitButton className="btn-ghost btn-sm">{n.status === "ARCHIVED" ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}</SubmitButton>
                            </form>
                            <form action={setNoticeStatusAction}>
                              <input type="hidden" name="id" value={n.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="status" value="DELETE" />
                              <SubmitButton className="btn-ghost btn-sm text-accent" confirm="Delete this notice permanently?"><Trash2 className="h-3.5 w-3.5" /></SubmitButton>
                            </form>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>
        )}

        {(tab === "both" || tab === "queries") && (
          <Card title={<span className="flex items-center gap-2"><MessageSquare className="h-4 w-4" /> Tenant Queries</span>} bodyClass="">
            <QueriesTable queries={queries} showProperty={!propertyId} />
          </Card>
        )}
      </div>

      {(tab === "both" || tab === "post") && (
        <Card title={<span className="flex items-center gap-2"><PenSquare className="h-4 w-4" /> Create Property Notice</span>} className="mt-5">
          <form action={createNoticeAction} className="grid gap-3 md:grid-cols-4">
            <input type="hidden" name="back" value={back} />
            <Field label="Title *"><input name="title" required placeholder="Enter notice title…" className="input" /></Field>
            {propertyId ? (
              <Field label="Property *">
                <select name="propertyId" defaultValue={propertyId} className="input">{properties.filter((p) => p.id === propertyId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="">All Properties</option></select>
              </Field>
            ) : (
              <Field label="Property *"><select name="propertyId" className="input"><option value="">All Properties</option>{properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            )}
            <Field label="Type *"><select name="type" required className="input" defaultValue=""><option value="" disabled>Select type</option>{NOTICE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Audience *"><select name="audience" className="input"><option value="ALL_TENANTS">All Tenants</option><option value="IN_ARREARS">Tenants in Arrears</option></select></Field>
            <div className="md:col-span-2"><Field label="Message *"><textarea name="message" required rows={3} placeholder="Type your notice message here…" className="input" /></Field></div>
            <Field label="Publish date"><input name="publishedAt" type="date" className="input" /></Field>
            <Field label="Expiry date"><input name="expiresAt" type="date" className="input" /></Field>
            <div className="md:col-span-2"><Field label="Attach file (PDF, JPG, PNG)"><input name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg" className="input py-1.5" /></Field></div>
            <div className="flex items-end justify-end gap-2 md:col-span-2">
              <button type="reset" className="btn-outline">Clear</button>
              <SubmitButton>Publish Notice</SubmitButton>
            </div>
            <p className="text-xs text-muted md:col-span-4">Tenants are notified in their portal and by email.</p>
          </form>
        </Card>
      )}
    </>
  );
}
