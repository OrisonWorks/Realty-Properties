import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Download } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { tenantBalance } from "@/lib/billing";
import { fmtDateTime, label, zmw } from "@/lib/format";

export const metadata = { title: "Payment Successful" };

export default async function DonePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenant } = await requireTenant();
  const p = await db.payment.findFirst({ where: { id, tenantId: tenant.id, status: "COMPLETED" } });
  if (!p) notFound();
  const bal = await tenantBalance(tenant.id);
  return (
    <div className="card-pad mx-auto max-w-md text-center">
      <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-500" />
      <h1 className="mt-3 text-2xl font-bold text-brand">Payment Successful</h1>
      <p className="text-sm text-muted">Thank you! Your payment has been received.</p>
      <dl className="mt-5 grid grid-cols-2 gap-2 text-left text-sm">
        <dt className="text-muted">Amount</dt><dd className="font-bold">{zmw(p.amount)}</dd>
        <dt className="text-muted">Receipt No.</dt><dd className="font-medium">{p.receiptNo}</dd>
        <dt className="text-muted">Method</dt><dd>{label(p.method)}</dd>
        <dt className="text-muted">Date</dt><dd>{fmtDateTime(p.paidAt!)}</dd>
        <dt className="text-muted">New balance</dt><dd className={bal > 0 ? "font-bold text-accent" : "font-bold text-brand"}>{bal > 0 ? `${zmw(bal)} owing` : bal < 0 ? `${zmw(-bal)} credit` : "Settled"}</dd>
      </dl>
      <div className="mt-6 flex justify-center gap-3">
        <a href={`/api/docs/receipt/${p.id}`} className="btn-primary"><Download className="h-4 w-4" /> Download Receipt</a>
        <Link href="/tenant/account?tab=receipts" className="btn-outline">View Account</Link>
      </div>
    </div>
  );
}
