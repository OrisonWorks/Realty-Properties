import Link from "next/link";
import { Check, X } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { PageHeader, Card, StatusBadge, Empty } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { decideChangeRequestAction } from "@/lib/actions/manager";

export const metadata = { title: "Approvals" };
const FIELD: Record<string, string> = { businessName: "Business Name", businessType: "Business Type", email: "Email Address (login)" };

export default async function ApprovalsPage() {
  await requireStaff();
  const [pending, decided] = await Promise.all([
    db.changeRequest.findMany({ where: { status: "PENDING" }, include: { tenant: true }, orderBy: { createdAt: "asc" } }),
    db.changeRequest.findMany({ where: { status: { not: "PENDING" } }, include: { tenant: true }, orderBy: { reviewedAt: "desc" }, take: 20 }),
  ]);
  return (
    <>
      <PageHeader title="Approvals" subtitle="Tenant requests to change details that require property manager approval." />
      <Card title={`Pending (${pending.length})`} className="mb-5" bodyClass="divide-y divide-line">
        {pending.length === 0 && <Empty>No pending requests.</Empty>}
        {pending.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <div className="min-w-[240px] flex-1 text-sm">
              <Link href={`/manager/tenants/${r.tenantId}`} className="font-semibold text-brand hover:underline">{r.tenant.businessName}</Link>
              <span className="text-muted"> · {fmtDate(r.createdAt)}</span>
              <div className="mt-1"><b>{FIELD[r.field] ?? r.field}:</b> <span className="text-muted line-through">{r.oldValue || "—"}</span> → <span className="font-semibold">{r.newValue}</span></div>
              {r.reason && <div className="text-xs text-muted">Reason: {r.reason}</div>}
            </div>
            <form action={decideChangeRequestAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={r.id} />
              <input name="note" placeholder="Note to tenant (optional)" className="input w-56" />
              <SubmitButton name="decision" value="APPROVED" className="btn-primary btn-sm"><Check className="h-3.5 w-3.5" /> Approve</SubmitButton>
              <SubmitButton name="decision" value="DECLINED" className="btn-outline btn-sm text-accent"><X className="h-3.5 w-3.5" /> Decline</SubmitButton>
            </form>
          </div>
        ))}
      </Card>
      <Card title="Recently decided" bodyClass="overflow-x-auto">
        {decided.length === 0 ? <Empty>Nothing yet.</Empty> : (
          <table className="tbl">
            <thead><tr><th>Tenant</th><th>Field</th><th>New value</th><th>Decided</th><th>Status</th></tr></thead>
            <tbody>{decided.map((r) => <tr key={r.id}><td>{r.tenant.businessName}</td><td>{FIELD[r.field] ?? r.field}</td><td>{r.newValue}</td><td>{fmtDate(r.reviewedAt)}</td><td><StatusBadge status={r.status} /></td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </>
  );
}
