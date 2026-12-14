import { Suspense } from "react";
import { AppShell, type NavItem } from "@/components/AppShell";
import { Flash } from "@/components/Flash";
import { requireTenant } from "@/lib/auth";
import { unreadCount } from "@/lib/queries";

export default async function TenantLayout({ children }: { children: React.ReactNode }) {
  const { user, tenant } = await requireTenant();
  const unread = await unreadCount(user.id);
  const nav: NavItem[] = [
    { href: "/tenant", label: "Dashboard", icon: "dashboard", exact: true },
    { href: "/tenant/details", label: "Details", icon: "store" },
    { href: "/tenant/account", label: "Account Details", icon: "file" },
    { href: "/tenant/pay", label: "Make Payment", icon: "card" },
    { href: "/tenant/notices", label: "Notices & Queries", icon: "bell" },
    { href: "/tenant/help", label: "Help & Tutorials", icon: "help", divider: true },
  ];
  return (
    <AppShell nav={nav} userName={`Welcome, ${tenant.businessName}`} roleLabel="Tenant" unread={unread}>
      <Suspense>
        <Flash />
      </Suspense>
      {children}
    </AppShell>
  );
}
