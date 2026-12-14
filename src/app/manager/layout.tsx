import { Suspense } from "react";
import { AppShell, type NavItem } from "@/components/AppShell";
import { Flash } from "@/components/Flash";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { unreadCount } from "@/lib/queries";
import { label } from "@/lib/format";

export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const [unread, openQueries, pendingApprovals, pendingPayments] = await Promise.all([
    unreadCount(user.id),
    db.query.count({ where: { status: "OPEN" } }),
    db.changeRequest.count({ where: { status: "PENDING" } }),
    db.payment.count({ where: { status: "PENDING", method: "BANK_TRANSFER", notes: { startsWith: "Tenant reports" } } }),
  ]);
  const nav: NavItem[] = [
    { href: "/manager", label: "Dashboard", icon: "dashboard", exact: true },
    { href: "/manager/properties", label: "Properties", icon: "building" },
    { href: "/manager/accounts", label: "Accounts", icon: "wallet", badge: pendingPayments },
    { href: "/manager/notices", label: "Notices and Queries", icon: "messages", badge: openQueries },
    { href: "/manager/reports", label: "Reports and Compliances", icon: "chart" },
    { href: "/manager/approvals", label: "Approvals", icon: "approvals", badge: pendingApprovals },
    ...(user.role === "ADMIN" ? [{ href: "/manager/settings", label: "Settings", icon: "settings" } as NavItem] : []),
    { href: "/manager/help", label: "Help & Tutorials", icon: "help", divider: true },
  ];
  return (
    <AppShell nav={nav} userName={user.name} roleLabel={label(user.role)} unread={unread}>
      <Suspense>
        <Flash />
      </Suspense>
      {children}
    </AppShell>
  );
}
