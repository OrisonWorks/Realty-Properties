import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { zmw } from "@/lib/format";

/**
 * Account position, per spec: red when in arrears (overdue), blue when paid ahead.
 * A bill that is issued but not yet due is shown neutrally as "Amount Due".
 */
export function BalanceBadge({ balance, overdue, large = false }: { balance: number; overdue: number; large?: boolean }) {
  const t = large ? "text-xl" : "text-xs";
  const icon = large ? "h-8 w-8" : "h-5 w-5";
  if (overdue > 0)
    return (
      <div className={`flex items-center gap-3 rounded-lg bg-accent-light ${large ? "px-4 py-3" : "px-3 py-2"}`}>
        <AlertCircle className={`${icon} shrink-0 text-accent`} />
        <div>
          <div className="text-xs font-semibold text-accent">{large ? "Account Balance" : "Arrears"}</div>
          <div className={`${t} font-bold text-accent`}>{large ? `Arrears: ${zmw(overdue)}` : zmw(overdue)}</div>
        </div>
      </div>
    );
  if (balance > 0)
    return (
      <div className={`flex items-center gap-3 rounded-lg bg-slate-100 ${large ? "px-4 py-3" : "px-3 py-2"}`}>
        <Clock className={`${icon} shrink-0 text-ink`} />
        <div>
          <div className="text-xs font-semibold text-ink">Amount Due (not yet overdue)</div>
          <div className={`${t} font-bold text-ink`}>{zmw(balance)}</div>
        </div>
      </div>
    );
  return (
    <div className={`flex items-center gap-3 rounded-lg bg-brand-light ${large ? "px-4 py-3" : "px-3 py-2"}`}>
      <CheckCircle2 className={`${icon} shrink-0 text-brand`} />
      <div>
        <div className="text-xs font-semibold text-brand">{balance < 0 ? "Paid Ahead (Credit)" : "Up to Date"}</div>
        <div className={`${t} font-bold text-brand`}>{zmw(-balance)}</div>
      </div>
    </div>
  );
}
