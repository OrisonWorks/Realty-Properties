import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { PageHeader, Card, StatusBadge, Field } from "@/components/ui";
import { QueryThread } from "@/components/QueryThread";
import { SubmitButton } from "@/components/SubmitButton";
import { respondQueryAction } from "@/lib/actions/manager";

export const metadata = { title: "Query" };

export default async function ManagerQueryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  const q = await db.query.findUnique({
    where: { id },
    include: { tenant: true, property: true, replies: { include: { author: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!q) notFound();
  const messages = [
    { id: "orig", author: q.tenant.businessName, mine: false, staff: false, message: q.message, createdAt: q.createdAt },
    ...q.replies.map((r) => ({ id: r.id, author: r.author.role === "TENANT" ? q.tenant.businessName : r.author.name, mine: r.authorId === user.id, staff: r.author.role !== "TENANT", message: r.message, createdAt: r.createdAt })),
  ];
  return (
    <>
      <PageHeader
        title={`${q.ref}: ${q.subject}`}
        crumbs={[{ href: "/manager/notices?tab=queries", label: "Notices and Queries" }, { label: q.ref }]}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <Card title={<span className="flex items-center gap-3">Conversation <StatusBadge status={q.status} /></span>}>
          <QueryThread messages={messages} />
          <form action={respondQueryAction} className="mt-5 space-y-3 border-t border-line pt-4">
            <input type="hidden" name="queryId" value={q.id} />
            <Field label="Response to tenant"><textarea name="message" rows={4} className="input" placeholder="Write your response…" /></Field>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Status">
                <select name="status" defaultValue={q.status === "OPEN" ? "IN_PROGRESS" : q.status} className="input w-auto">
                  <option value="OPEN">Open</option><option value="IN_PROGRESS">In Progress</option><option value="RESOLVED">Resolved</option>
                </select>
              </Field>
              <Field label="Priority">
                <select name="priority" defaultValue={q.priority} className="input w-auto">
                  <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
                </select>
              </Field>
              <SubmitButton>Send & Update</SubmitButton>
            </div>
            <p className="text-xs text-muted">The tenant is notified in their portal and by email.</p>
          </form>
        </Card>
        <Card title="Details">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-muted">Tenant</dt><dd><Link href={`/manager/tenants/${q.tenantId}`} className="font-semibold text-brand hover:underline">{q.tenant.businessName}</Link></dd></div>
            <div><dt className="text-xs text-muted">Property</dt><dd>{q.property?.name ?? "—"}</dd></div>
            <div><dt className="text-xs text-muted">Type</dt><dd>{q.type}</dd></div>
            <div><dt className="text-xs text-muted">Priority</dt><dd><StatusBadge status={q.priority} /></dd></div>
            <div><dt className="text-xs text-muted">Lodged</dt><dd>{fmtDate(q.createdAt)}</dd></div>
            <div><dt className="text-xs text-muted">Contact</dt><dd>{q.tenant.contactPerson} · {q.tenant.primaryPhone}<br />{q.tenant.email}</dd></div>
          </dl>
        </Card>
      </div>
    </>
  );
}
