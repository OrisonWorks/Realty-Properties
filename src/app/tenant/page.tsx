import Link from "next/link";
import { Store, FileText, CreditCard, Bell, ArrowRight, Building2, MessageSquare } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { tenantBalance, overdueAmount } from "@/lib/billing";
import { BalanceBadge } from "@/components/BalanceBadge";
import { noticesForTenant, tenantLeases } from "@/lib/queries";
import { db } from "@/lib/db";
import { fmtDate, zmw } from "@/lib/format";
import { onlinePaymentsEnabled } from "@/lib/payments";
import { BuildingArt, StatusBadge } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function TenantDashboard() {
  const { tenant } = await requireTenant();
  const [leases, balance, overdue, notices, queries, nextDue] = await Promise.all([
    tenantLeases(tenant.id),
    tenantBalance(tenant.id),
    overdueAmount(tenant.id),
    noticesForTenant(tenant.id, 3),
    db.query.findMany({ where: { tenantId: tenant.id, status: { not: "RESOLVED" } }, orderBy: { updatedAt: "desc" }, take: 2 }),
    db.invoice.findFirst({ where: { tenantId: tenant.id, status: { in: ["UNPAID", "PARTIAL"] } }, orderBy: { dueDate: "asc" } }),
  ]);

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-sky-200 via-sky-100 to-slate-100 p-4 md:p-8">
      <BuildingArt className="pointer-events-none absolute top-0 right-0 h-72 w-[60%] opacity-80" />
      <div className="relative">
        <h1 className="text-3xl font-bold text-brand">Welcome Back!</h1>
        <div className="mt-1 h-0.5 w-24 bg-gradient-to-r from-brand to-accent" />
        <p className="mt-2 text-sm text-ink/80">Here&apos;s a quick overview of your account.</p>

        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1.6fr]">
          {/* Details */}
          <Tile icon={<Store className="h-9 w-9" />} title="Details" sub="View your rented shops and property details." href="/tenant/details" cta="View Details">
            {leases.length === 0 ? (
              <p className="text-xs text-muted">No active lease.</p>
            ) : (
              leases.map((l) => (
                <div key={l.id} className="flex items-center gap-2 rounded-md bg-brand-light px-3 py-2 text-xs">
                  <Building2 className="h-4 w-4 shrink-0 text-brand" />
                  <div>
                    <div className="font-semibold text-brand">Shop {l.unit.code} · {l.unit.sqm} m²</div>
                    <div className="text-muted">{l.unit.property.name}</div>
                  </div>
                </div>
              ))
            )}
            <p className="text-center text-xs text-muted">{tenant.businessName}</p>
          </Tile>

          {/* Account */}
          <Tile icon={<FileText className="h-9 w-9" />} title="Account Details" sub="Check your payments and account balance." href="/tenant/account" cta="View Account">
            <BalanceBadge balance={balance} overdue={overdue} />
            {overdue > 0 && balance > overdue && <p className="text-center text-xs text-muted">Total balance: {zmw(balance)}</p>}
            {nextDue && <p className="text-center text-xs text-muted">Next due: {fmtDate(nextDue.dueDate)}</p>}
          </Tile>

          {/* Pay */}
          <Tile icon={<CreditCard className="h-9 w-9" />} title="Payment Prompts" sub="Make your payment promptly." href="/tenant/pay" cta="Make Payment">
            <p className="text-center text-xs text-muted">{onlinePaymentsEnabled() ? "Visa · Bank Transfer · MTN / Airtel Mobile Money" : "Bank Transfer"}</p>
          </Tile>

          {/* Notices */}
          <Tile
            icon={
              <span className="relative">
                <Bell className="h-9 w-9" />
                {notices.length > 0 && <span className="absolute -top-1 -right-2 grid h-5 w-5 place-items-center rounded-full bg-accent text-[11px] font-bold text-white">{notices.length}</span>}
              </span>
            }
            title="Notices and Queries"
            sub="Stay informed and lodge your queries."
            href="/tenant/notices"
            cta="View Notices & Lodge Query"
          >
            {notices.length === 0 && <p className="text-xs text-muted">No current notices.</p>}
            {notices.map((n) => (
              <Link key={n.id} href="/tenant/notices" className="block rounded-md border-l-4 border-brand bg-brand-light px-3 py-2 text-xs hover:brightness-95">
                <div className="flex justify-between gap-2 font-semibold text-brand">
                  <span>{n.title}</span>
                  <span className="shrink-0 font-normal text-muted">{fmtDate(n.publishedAt)}</span>
                </div>
                <div className="line-clamp-2 text-ink/80">{n.message}</div>
              </Link>
            ))}
            {queries.map((q) => (
              <Link key={q.id} href={`/tenant/queries/${q.id}`} className="flex items-center gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs hover:bg-slate-100">
                <MessageSquare className="h-4 w-4 text-brand" />
                <span className="flex-1 truncate">{q.ref} · {q.subject}</span>
                <StatusBadge status={q.status} />
              </Link>
            ))}
          </Tile>
        </div>
      </div>
    </div>
  );
}

function Tile({ icon, title, sub, href, cta, children }: { icon: React.ReactNode; title: string; sub: string; href: string; cta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-xl bg-surface/95 p-4 shadow-lg ring-1 ring-black/5">
      <div className="flex flex-col items-center text-center text-brand">
        {icon}
        <h2 className="mt-2 text-sm font-bold">{title}</h2>
        <p className="text-xs text-muted">{sub}</p>
      </div>
      <div className="my-3 flex-1 space-y-2">{children}</div>
      <Link href={href} className="btn-primary w-full rounded-full text-xs">
        {cta} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
