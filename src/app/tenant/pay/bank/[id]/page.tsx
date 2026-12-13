import { notFound } from "next/navigation";
import { Landmark } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { zmw } from "@/lib/format";
import { PageHeader, Field } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { bankTransferSubmittedAction } from "@/lib/actions/tenant";

export const metadata = { title: "Bank Transfer" };

export default async function BankTransferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenant } = await requireTenant();
  const p = await db.payment.findFirst({ where: { id, tenantId: tenant.id } });
  if (!p) notFound();
  const s = await getSettings();
  const ref = `${tenant.accountNo} ${p.reference}`;

  return (
    <>
      <PageHeader title="Bank Transfer" subtitle="Transfer the amount below using these details." />
      <div className="card-pad mx-auto max-w-2xl space-y-5">
        <div className="flex items-center gap-4 rounded-lg bg-brand-light p-4">
          <Landmark className="h-10 w-10 text-brand" />
          <div>
            <div className="text-xs text-muted">Amount to transfer</div>
            <div className="text-2xl font-bold text-brand">{zmw(p.amount)}</div>
          </div>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-[180px_1fr]">
          <dt className="text-muted">Bank details</dt><dd className="font-medium whitespace-pre-line">{s.bankDetails.split(" · ").join("\n")}</dd>
          <dt className="text-muted">Payment reference</dt><dd className="font-mono font-bold text-accent">{ref}</dd>
        </dl>
        <p className="text-xs text-muted">Please use the payment reference exactly as shown so we can match your payment. Your account updates once the property manager confirms the funds have reflected, and a receipt is issued automatically.</p>
        {p.status === "PENDING" ? (
          <form action={bankTransferSubmittedAction} className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
            <input type="hidden" name="paymentId" value={p.id} />
            <Field label="Your bank transaction reference (optional)"><input name="bankRef" className="input" /></Field>
            <SubmitButton>I have made the transfer</SubmitButton>
          </form>
        ) : (
          <p className="text-sm font-semibold">This payment is {p.status.toLowerCase()}.</p>
        )}
      </div>
    </>
  );
}
