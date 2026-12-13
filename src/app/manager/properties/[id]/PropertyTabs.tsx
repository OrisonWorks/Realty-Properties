"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Users, Landmark, MessagesSquare, ArrowLeft } from "lucide-react";

export function PropertyTabs({ id, name }: { id: string; name: string }) {
  const pathname = usePathname();
  const base = `/manager/properties/${id}`;
  const tabs = [
    { href: base, label: "Property Overview", icon: Building2, exact: true },
    { href: `${base}/tenants`, label: "Tenant List", icon: Users },
    { href: `${base}/finance`, label: "Finances & Compliance", icon: Landmark },
    { href: `${base}/notices`, label: "Notices & Queries", icon: MessagesSquare },
  ];
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Link href="/manager/properties" className="btn-ghost btn-sm"><ArrowLeft className="h-4 w-4" /> Properties</Link>
      <span className="mr-2 text-sm font-bold text-brand">{name}</span>
      <nav className="flex flex-wrap gap-1 rounded-xl bg-surface p-1 ring-1 ring-line">
        {tabs.map((t) => {
          const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${active ? "bg-brand text-white" : "text-brand hover:bg-brand-light"}`}>
              <t.icon className="h-4 w-4" /> {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
