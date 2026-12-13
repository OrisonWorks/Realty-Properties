import Link from "next/link";
import type { ReactNode } from "react";
import { label } from "@/lib/format";

/** Decorative modern-building illustration used in page banners. */
export function BuildingArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 160" className={className} preserveAspectRatio="xMaxYMax slice" aria-hidden>
      <defs>
        <linearGradient id="glass" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#9fc0ef" />
          <stop offset="1" stopColor="#3d6db5" />
        </linearGradient>
      </defs>
      <path d="M130 160V60l140-40v140z" fill="var(--art-light)" />
      <path d="M270 20l150 25v115H270z" fill="var(--art-mid)" />
      {Array.from({ length: 5 }).map((_, i) => (
        <rect key={i} x={285 + i * 26} y={50} width={18} height={100} fill="url(#glass)" opacity={0.9} />
      ))}
      {Array.from({ length: 4 }).map((_, i) => (
        <rect key={i} x={150 + i * 28} y={70 - i * 6} width={20} height={80 + i * 6} fill="url(#glass)" opacity={0.75} />
      ))}
      <path d="M120 62l155-46 150 26" stroke="var(--art-line)" strokeWidth="6" fill="none" />
    </svg>
  );
}

export function PageHeader({ title, subtitle, actions, crumbs }: { title: string; subtitle?: string; actions?: ReactNode; crumbs?: { href?: string; label: string }[] }) {
  return (
    <div className="relative mb-5 overflow-hidden rounded-xl bg-gradient-to-r from-surface via-surface to-sky-100 px-5 py-4 shadow-sm ring-1 ring-line">
      <BuildingArt className="pointer-events-none absolute right-0 bottom-0 hidden h-full w-[45%] opacity-70 md:block" />
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div>
          {crumbs && (
            <nav className="mb-1 flex flex-wrap items-center gap-1 text-xs text-muted">
              {crumbs.map((c, i) => (
                <span key={i} className="flex items-center gap-1">
                  {i > 0 && <span>›</span>}
                  {c.href ? (
                    <Link href={c.href} className="hover:text-brand hover:underline">
                      {c.label}
                    </Link>
                  ) : (
                    <span className="font-semibold text-brand">{c.label}</span>
                  )}
                </span>
              ))}
            </nav>
          )}
          <h1 className="h-title">{title}</h1>
          <div className="mt-1 h-0.5 w-16 bg-gradient-to-r from-brand to-accent" />
          {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Stat({ icon, label: l, value, sub, tone = "brand" }: { icon?: ReactNode; label: string; value: ReactNode; sub?: ReactNode; tone?: "brand" | "accent" | "green" | "amber" }) {
  const c = { brand: "text-brand", accent: "text-accent", green: "text-emerald-600", amber: "text-amber-600" }[tone];
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      {icon && <div className={`${c} shrink-0`}>{icon}</div>}
      <div className="min-w-0">
        <div className="truncate text-xs text-muted">{l}</div>
        <div className={`text-lg font-bold whitespace-nowrap 2xl:text-xl ${c}`}>{value}</div>
        {sub && <div className="text-xs text-muted">{sub}</div>}
      </div>
    </div>
  );
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="card mb-5 grid grid-cols-2 divide-line md:grid-cols-3 xl:flex xl:divide-x [&>*]:min-w-0 [&>*]:flex-1">{children}</div>;
}

const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  red: "bg-accent-light text-accent ring-red-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  blue: "bg-brand-light text-brand ring-blue-200",
  grey: "bg-slate-100 text-slate-600 ring-slate-200",
  purple: "bg-violet-50 text-violet-700 ring-violet-200",
};

const STATUS_TONE: Record<string, keyof typeof TONES> = {
  PAID: "green",
  COMPLETED: "green",
  ACTIVE: "green",
  COMPLIANT: "green",
  RESOLVED: "green",
  APPROVED: "green",
  UNPAID: "red",
  NOT_COMPLIANT: "red",
  FAILED: "red",
  HIGH: "red",
  OPEN: "red",
  DECLINED: "red",
  PARTIAL: "amber",
  PENDING: "amber",
  IN_PROGRESS: "amber",
  MEDIUM: "amber",
  LOW: "green",
  EXPIRED: "grey",
  ARCHIVED: "grey",
  INACTIVE: "grey",
  TERMINATED: "grey",
  VOID: "grey",
};

export function Badge({ tone = "blue", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ${TONES[tone]}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "blue"}>{label(status)}</Badge>;
}

export function Card({ title, icon, actions, children, className = "", bodyClass = "p-5" }: { title?: ReactNode; icon?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
          <h2 className="h-section">
            {icon}
            {title}
          </h2>
          {actions}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-8 text-center text-sm text-muted">{children}</div>;
}

export function Field({ label: l, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{l}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
        <Link key={p} href={href(p)} className={`grid h-8 w-8 place-items-center rounded-md text-sm font-semibold ${p === page ? "bg-brand text-white" : "bg-surface text-brand ring-1 ring-line hover:bg-brand-light"}`}>
          {p}
        </Link>
      ))}
    </div>
  );
}
