import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { PageHeader, Card, StatusBadge } from "@/components/ui";
import { QueryThread } from "@/components/QueryThread";
import { SubmitButton } from "@/components/SubmitButton";
import { tenantReplyAction } from "@/lib/actions/tenant";

export const metadata = { title: "Query" };

export default async function TenantQueryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, tenant } = await requireTenant();
  const q = await db.query.findFirst({
    where: { id, tenantId: tenant.id },
    include: { property: true, replies: { include: { author: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!q) notFound();
  const messages = [
    { id: "orig", author: tenant.businessName, mine: true, staff: false, message: q.message, createdAt: q.createdAt },
    ...q.replies.map((r) => ({ id: r.id, author: r.author.role === "TENANT" ? tenant.businessName : `${r.author.name} (Property Management)`, mine: r.authorId === user.id, staff: r.author.role !== "TENANT", message: r.message, createdAt: r.createdAt })),
  ];
  return (
    <>
      <PageHeader title={`${q.ref}: ${q.subject}`} crumbs={[{ href: "/tenant/notices", label: "Notices & Queries" }, { label: q.ref }]} />
      <Card
        title={<span className="flex items-center gap-3">{q.type} <StatusBadge status={q.status} /></span>}
        actions={<span className="text-xs text-muted">Lodged {fmtDate(q.createdAt)} · {q.property?.name ?? ""}</span>}
      >
        <QueryThread messages={messages} />
        <form action={tenantReplyAction} className="mt-5 space-y-2 border-t border-line pt-4">
          <input type="hidden" name="queryId" value={q.id} />
          <textarea name="message" required rows={3} className="input" placeholder={q.status === "RESOLVED" ? "Replying will re-open this query…" : "Add a reply…"} />
          <div className="flex justify-end"><SubmitButton>Send Reply</SubmitButton></div>
        </form>
      </Card>
    </>
  );
}
