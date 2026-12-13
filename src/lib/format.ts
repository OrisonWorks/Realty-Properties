export function zmw(n: number, withCode = true) {
  const s = Math.abs(n).toLocaleString("en-ZM", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}${withCode ? "ZMW " : ""}${s}`;
}

export function zmw0(n: number) {
  return `ZMW ${Math.round(n).toLocaleString("en-ZM")}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, "0")} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
}

export function fmtDateTime(d: Date | string) {
  const x = new Date(d);
  return `${fmtDate(x)} ${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`;
}

/** "2026-12" -> "Dec 2026" */
export function fmtPeriod(p: string) {
  const [y, m] = p.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function periodOf(d: Date = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Last N periods ending with `end` (inclusive), oldest first. */
export function lastPeriods(n: number, end: Date = new Date()) {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(periodOf(new Date(end.getFullYear(), end.getMonth() - i, 1)));
  return out;
}

export function pct(a: number, b: number) {
  return b === 0 ? 0 : (a / b) * 100;
}

export function leaseDuration(start: Date, end: Date) {
  const m = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30.44)));
  if (m % 12 === 0) return `${m / 12} Year${m / 12 > 1 ? "s" : ""}`;
  return m > 12 ? `${Math.floor(m / 12)}y ${m % 12}m` : `${m} Month${m > 1 ? "s" : ""}`;
}

export const labels: Record<string, string> = {
  VISA: "Visa / Card",
  BANK_TRANSFER: "Bank Transfer",
  MOBILE_MONEY: "Mobile Money",
  CASH: "Cash",
  CHEQUE: "Cheque",
  OTHER: "Other",
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
  COMPLIANT: "Compliant",
  PENDING: "Pending",
  NOT_COMPLIANT: "Not Compliant",
  UNPAID: "Unpaid",
  PARTIAL: "Part Paid",
  PAID: "Paid",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  EXPIRED: "Expired",
  ARCHIVED: "Archived",
  APPROVED: "Approved",
  DECLINED: "Declined",
  COMPLETED: "Completed",
  FAILED: "Failed",
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  ALL_TENANTS: "All Tenants",
  IN_ARREARS: "Tenants in Arrears",
  TENANT: "Tenant",
  MANAGER: "Property Manager",
  ADMIN: "System Administrator",
};

export const label = (k: string) => labels[k] ?? k;
