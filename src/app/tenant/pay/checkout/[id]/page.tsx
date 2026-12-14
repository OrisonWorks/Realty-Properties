import { notFound, redirect } from "next/navigation";
import { ShieldCheck, Smartphone, CreditCard } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { db } from "@/lib/db";
import { zmw } from "@/lib/format";
import { SubmitButton } from "@/components/SubmitButton";
import { sandboxCompleteAction } from "@/lib/actions/tenant";
import { sandboxPaymentsAllowed } from "@/lib/payments";

export const metadata = { title: "Secure Checkout" };

/** Simulated payment gateway screen (PAYMENT_PROVIDER=sandbox). */
export default async function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenant } = await requireTenant();
  const p = await db.payment.findFirst({ where: { id, tenantId: tenant.id } });
  if (!p) notFound();
  if (p.status === "COMPLETED") redirect(`/tenant/pay/done/${p.id}`);
  if (p.status !== "PENDING" || !sandboxPaymentsAllowed()) redirect("/tenant/pay");
  const mobile = p.method === "MOBILE_MONEY";

  return (
    <div className="mx-auto max-w-md">
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between bg-slate-900 px-5 py-3 text-white">
          <span className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-emerald-400" /> Secure Payment Gateway</span>
          <span className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-900">SANDBOX</span>
        </div>
        <div className="space-y-4 p-6">
          <div className="text-center">
            <div className="text-xs text-muted">Paying Realty Project Sales</div>
            <div className="text-3xl font-bold text-brand">{zmw(p.amount)}</div>
            <div className="text-xs text-muted">Ref: {p.reference} · {p.providerRef}</div>
          </div>
          {mobile ? (
            <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
              <Smartphone className="mb-2 h-6 w-6" />
              A payment prompt has been sent to <b>{p.phone}</b>. Approve it with your mobile money PIN.
              <p className="mt-2 text-xs">(Sandbox: choose an outcome below to simulate the response.)</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold"><CreditCard className="h-4 w-4" /> Card details</div>
              <input className="input" disabled value="4111 1111 1111 1111" readOnly />
              <div className="grid grid-cols-2 gap-3">
                <input className="input" disabled value="12/29" readOnly />
                <input className="input" disabled value="•••" readOnly />
              </div>
              <p className="text-xs text-muted">Sandbox mode: no real card is charged. Choose an outcome below.</p>
            </div>
          )}
          <form action={sandboxCompleteAction} className="grid grid-cols-2 gap-3">
            <input type="hidden" name="paymentId" value={p.id} />
            <SubmitButton name="outcome" value="cancel" className="btn-outline">Cancel</SubmitButton>
            <SubmitButton name="outcome" value="success" className="btn-primary">{mobile ? "Approve" : "Pay Now"}</SubmitButton>
          </form>
        </div>
      </div>
    </div>
  );
}
