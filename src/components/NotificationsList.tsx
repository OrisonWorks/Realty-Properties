import Link from "next/link";
import { Bell } from "lucide-react";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Card, Empty } from "./ui";
import { SubmitButton } from "./SubmitButton";
import { markAllReadAction } from "@/lib/actions/auth";

export async function NotificationsList({ userId, back }: { userId: string; back: string }) {
  const items = await db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100 });
  const unread = items.filter((i) => !i.read).length;
  return (
    <>
      <PageHeader title="Notifications" subtitle={`${unread} unread`} />
      <Card
        title={<span className="flex items-center gap-2"><Bell className="h-4 w-4" /> Recent</span>}
        actions={unread > 0 && (
          <form action={markAllReadAction}>
            <input type="hidden" name="back" value={back} />
            <SubmitButton className="btn-outline btn-sm">Mark all as read</SubmitButton>
          </form>
        )}
        bodyClass="divide-y divide-line"
      >
        {items.length === 0 && <Empty>No notifications yet.</Empty>}
        {items.map((n) => {
          const body = (
            <div className={`flex gap-3 px-5 py-3 ${n.read ? "" : "bg-brand-light/40"}`}>
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-accent"}`} />
              <div className="flex-1">
                <div className="flex flex-wrap justify-between gap-2"><b className="text-sm text-brand">{n.title}</b><span className="text-xs text-muted">{fmtDateTime(n.createdAt)}</span></div>
                <p className="text-sm text-ink/80">{n.body}</p>
              </div>
            </div>
          );
          return n.link ? <Link key={n.id} href={n.link} className="block hover:bg-slate-50">{body}</Link> : <div key={n.id}>{body}</div>;
        })}
      </Card>
    </>
  );
}
