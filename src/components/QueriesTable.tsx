import Link from "next/link";
import { fmtDate } from "@/lib/format";
import { StatusBadge, Empty } from "./ui";

type Q = {
  id: string; ref: string; subject: string; status: string; priority: string; createdAt: Date;
  tenant: { businessName: string }; property: { name: string } | null;
};

export function QueriesTable({ queries, showProperty = true }: { queries: Q[]; showProperty?: boolean }) {
  if (queries.length === 0) return <Empty>No queries to show.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr><th>Ref. No.</th>{showProperty && <th>Property</th>}<th>Tenant / Business</th><th>Subject</th><th>Date</th><th>Priority</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {queries.map((q) => (
            <tr key={q.id}>
              <td className="font-medium">{q.ref}</td>
              {showProperty && <td className="font-medium">{q.property?.name ?? "—"}</td>}
              <td>{q.tenant.businessName}</td>
              <td className="max-w-[260px] truncate">{q.subject}</td>
              <td className="whitespace-nowrap">{fmtDate(q.createdAt)}</td>
              <td><StatusBadge status={q.priority} /></td>
              <td><StatusBadge status={q.status} /></td>
              <td>
                <Link href={`/manager/queries/${q.id}`} className="btn-outline btn-sm">{q.status === "RESOLVED" ? "View" : "Respond"}</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
