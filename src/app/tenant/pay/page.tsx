import { Calendar, Store, Maximize2 } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { tenantBalance, overdueAmount } from "@/lib/billing";
import { BalanceBadge } from "@/components/BalanceBadge";
import { tenantLeases } from "@/lib/queries";
import { fmtDate, fmtPeriod, periodOf, zmw } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { PayForm } from "./PayForm";
import { onlinePaymentsEnabled } from "@/lib/payments";

export const metadata = { title: "Make Payment" };

export default async function PayPage() {
  const { tenant } = await requireTenant();
  const period = periodOf();
  const [leases, balance, overdue, current, nextDue] = await Promise.all([
    tenantLeases(tenant.id),
    tenantBalance(tenant.id),
    overdueAmount(tenant.id),
    db.invoice.findMany({ where: { tenantId: tenant.id, period, status: { not: "VOID" } } }),
    db.invoice.findFirst({ where: { tenantId: tenant.id, status: { in: ["UNPAID", "PARTIAL"] } }, orderBy: { dueDate: "asc" } }),
  ]);
  const currentAmount = current.reduce((s, i) => s + i.amount, 0) || leases.reduce((s, l) => s + l.monthlyRent + l.serviceCharge, 0);

  return (
    <>
      <PageHeader title="Make Payment" subtitle="Settle your account securely and conveniently." />
      <div className="card mb-4 flex flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3 text-sm">
        {leases.map((l) => (
          <span key={l.id} className="flex items-center gap-2"><Store className="h-5 w-5 text-brand" /><b>Shop {l.unit.code}</b> <span className="text-muted">{l.unit.property.name}</span><Maximize2 className="ml-2 h-4 w-4 text-brand" /> {l.unit.sqm} m²</span>
        ))}
        <span className="flex items-center gap-2"><Store className="h-5 w-5 text-brand" /><b>Business:</b> {tenant.businessName}</span>
      </div>
      <div className="card mb-5 grid items-center gap-4 p-4 md:grid-cols-2">
        <div>
          <BalanceBadge balance={balance} overdue={overdue} large />
          {balance > 0 && <p className="mt-1 text-xs text-muted">Full outstanding balance: {zmw(balance)}</p>}
        </div>
        <div className="flex items-center gap-3 px-2">
          <Calendar className="h-7 w-7 text-brand" />
          <div><div className="text-xs text-muted">Next Payment Due</div><div className="font-bold text-brand">{nextDue ? fmtDate(nextDue.dueDate) : "Nothing due"}</div></div>
        </div>
      </div>
      <PayForm
        balance={balance}
        currentAmount={currentAmount}
        currentLabel={`Current Period Only (${fmtPeriod(period)})`}
        defaultReference={`Rent – ${fmtPeriod(period)}`}
        phone={tenant.primaryPhone}
        online={onlinePaymentsEnabled()}
      />
    </>
  );
}
