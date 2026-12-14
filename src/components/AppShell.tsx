"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Menu, LayoutDashboard, Store, FileText, CreditCard, Bell, LogOut, Building2, Wallet, MessagesSquare,
  BarChart3, Settings, UserCircle2, ChevronDown, Users, Landmark, ArrowLeft, X, ClipboardCheck, CirclePlay,
} from "lucide-react";
import { Logo, Swoosh } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { logoutAction } from "@/lib/actions/auth";

const ICONS = {
  dashboard: LayoutDashboard, store: Store, file: FileText, card: CreditCard, bell: Bell, building: Building2,
  wallet: Wallet, messages: MessagesSquare, chart: BarChart3, settings: Settings, users: Users, landmark: Landmark,
  back: ArrowLeft, approvals: ClipboardCheck, help: CirclePlay,
};
export type IconName = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: IconName; exact?: boolean; badge?: number; divider?: boolean };

export function AppShell({
  nav, userName, roleLabel, unread, children, sidebarTitle,
}: { nav: NavItem[]; userName: string; roleLabel: string; unread: number; children: ReactNode; sidebarTitle?: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false); // mobile drawer
  const [collapsed, setCollapsed] = useState(false); // desktop
  const [menu, setMenu] = useState(false);
  const notificationsHref = pathname.startsWith("/tenant") ? "/tenant/notifications" : "/manager/notifications";

  useEffect(() => {
    setOpen(false);
    setMenu(false);
  }, [pathname]);

  const isActive = (n: NavItem) => (n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(n.href + "/"));

  const sidebar = (
    <nav className="flex h-full flex-col bg-brand text-white dark:bg-[#0f1d45]">
      {sidebarTitle && <div className="border-b border-white/10 px-4 py-4">{sidebarTitle}</div>}
      <ul className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {nav.map((n) => {
          const Icon = ICONS[n.icon];
          const active = isActive(n);
          return (
            <li key={n.href + n.label}>
              {n.divider && <div className="my-3 border-t border-white/15" />}
              <Link
                href={n.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active ? "bg-surface text-brand shadow" : "text-white/85 hover:bg-white/10"}`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="flex-1">{n.label}</span>
                {!!n.badge && <span className="rounded-full bg-accent px-1.5 text-[11px] font-bold text-white">{n.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      <form action={logoutAction} className="border-t border-white/15 px-3 py-3">
        <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/85 hover:bg-white/10">
          <LogOut className="h-5 w-5" /> Log Out
        </button>
      </form>
      <Swoosh className="h-14 w-full" />
    </nav>
  );

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b-4 border-transparent bg-surface shadow-sm [border-image:linear-gradient(90deg,#0b2a7a_0_60%,#c8102e_60%_100%)_1]">
        <div className="relative flex h-16 items-center justify-between px-3 md:px-5">
          <button
            onClick={() => (window.innerWidth >= 1024 ? setCollapsed((c) => !c) : setOpen(true))}
            className="grid h-10 w-10 place-items-center rounded-lg bg-brand text-white hover:bg-brand-dark"
            aria-label="Toggle menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href={nav[0]?.href ?? "/"} className="absolute left-1/2 -translate-x-1/2">
            <span className="hidden sm:block"><Logo /></span>
            <span className="sm:hidden"><Logo size="sm" /></span>
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link href={notificationsHref} className="relative grid h-10 w-10 place-items-center rounded-lg text-brand hover:bg-brand-light" aria-label="Notifications">
              <Bell className="h-5 w-5" />
              {unread > 0 && <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
            </Link>
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-brand hover:bg-brand-light">
                <UserCircle2 className="h-7 w-7" />
                <span className="hidden text-left leading-tight md:block">
                  <span className="block font-semibold">{userName}</span>
                  <span className="block text-xs text-muted">{roleLabel}</span>
                </span>
                <ChevronDown className="h-4 w-4" />
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-lg border border-line bg-surface text-sm shadow-lg">
                  <div className="border-b border-line px-4 py-2 md:hidden">
                    <div className="font-semibold">{userName}</div>
                    <div className="text-xs text-muted">{roleLabel}</div>
                  </div>
                  <Link href={notificationsHref} className="block px-4 py-2 hover:bg-slate-50">Notifications</Link>
                  {pathname.startsWith("/tenant") && <Link href="/tenant/details" className="block px-4 py-2 hover:bg-slate-50">My Details</Link>}
                  <form action={logoutAction}>
                    <button className="block w-full px-4 py-2 text-left text-accent hover:bg-slate-50">Log Out</button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className={`sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 transition-all lg:block ${collapsed ? "w-0 overflow-hidden" : "w-60"}`}>{sidebar}</aside>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
            <aside className="absolute inset-y-0 left-0 w-64 shadow-xl">
              <button onClick={() => setOpen(false)} className="absolute top-3 right-3 z-10 text-white" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
              {sidebar}
            </aside>
          </div>
        )}
        <main className="min-w-0 flex-1 p-3 md:p-6">{children}</main>
      </div>
    </div>
  );
}
