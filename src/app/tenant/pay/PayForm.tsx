"use client";

import { useState } from "react";
import { Landmark, Smartphone, CreditCard, ArrowRight, Tag } from "lucide-react";
import { startPaymentAction } from "@/lib/actions/tenant";
import { SubmitButton } from "@/components/SubmitButton";

const fmt = (n: number) => `ZMW ${n.toLocaleString("en-ZM", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function PayForm({ balance, currentAmount, currentLabel, defaultReference, phone, online }: { balance: number; currentAmount: number; currentLabel: string; defaultReference: string; phone: string; online: boolean }) {
  const [choice, setChoice] = useState(balance > 0 ? "full" : "current");
  // With card and mobile money unavailable, bank transfer is the only method: preselect it.
  const [method, setMethod] = useState<"VISA" | "BANK_TRANSFER" | "MOBILE_MONEY" | "">(online ? "" : "BANK_TRANSFER");
  const [other, setOther] = useState("");
  const amount = choice === "full" ? balance : choice === "current" ? currentAmount : Number(other) || 0;

  const allMethods = [
    { k: "VISA", title: "Pay with Visa", sub: "Debit or Credit Card", icon: <span className="text-2xl font-black text-[#1a1f71] italic">VISA</span> },
    { k: "BANK_TRANSFER", title: "Bank Transfer", sub: "Use our bank details", icon: <Landmark className="h-8 w-8 text-brand" /> },
    {
      k: "MOBILE_MONEY",
      title: "Mobile Money",
      sub: "MTN or Airtel",
      icon: (
        <span className="flex gap-1">
          <span className="rounded bg-yellow-400 px-1.5 py-1 text-[10px] font-black text-slate-900">MTN MoMo</span>
          <span className="rounded bg-red-600 px-1.5 py-1 text-[10px] font-black text-white">airtel</span>
        </span>
      ),
    },
  ] as const;
  const methods = online ? allMethods : allMethods.filter((m) => m.k === "BANK_TRANSFER");

  return (
    <form action={startPaymentAction} className="card overflow-hidden">
      <input type="hidden" name="amountChoice" value={choice} />
      <input type="hidden" name="currentAmount" value={currentAmount} />
      <input type="hidden" name="method" value={method} />
      <div className="grid gap-6 p-5 lg:grid-cols-2">
        <div>
          <h3 className="mb-3 flex items-center gap-2 font-bold text-brand"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs text-white">1</span> Select Amount to Pay</h3>
          <div className="space-y-2">
            {balance > 0 && (
              <Opt checked={choice === "full"} onChange={() => setChoice("full")} label="Full Outstanding Balance" right={fmt(balance)} />
            )}
            <Opt checked={choice === "current"} onChange={() => setChoice("current")} label={currentLabel} right={fmt(currentAmount)} />
            <Opt
              checked={choice === "other"}
              onChange={() => setChoice("other")}
              label="Other Amount"
              right={
                <input
                  name="otherAmount"
                  type="number"
                  min="1"
                  step="0.01"
                  value={other}
                  onFocus={() => setChoice("other")}
                  onChange={(e) => setOther(e.target.value)}
                  placeholder="ZMW 0.00"
                  className="input w-36 py-1 text-right"
                />
              }
            />
          </div>
          <label className="mt-5 block">
            <span className="label flex items-center gap-1"><Tag className="h-3.5 w-3.5" /> Payment Reference *</span>
            <input name="reference" required defaultValue={defaultReference} placeholder="e.g. Rent – Dec 2026, Service Charge, Deposit" className="input" />
          </label>
        </div>

        <div>
          <h3 className="mb-3 flex items-center gap-2 font-bold text-brand"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs text-white">2</span> Choose Payment Method</h3>
          <div className={`grid gap-3 ${methods.length > 1 ? "sm:grid-cols-3" : "sm:max-w-56"}`}>
            {methods.map((m) => (
              <button
                type="button"
                key={m.k}
                onClick={() => setMethod(m.k)}
                className={`flex flex-col items-center gap-2 rounded-xl border-2 p-4 text-center transition ${method === m.k ? "border-brand bg-brand-light" : "border-line hover:border-brand/40"}`}
              >
                <div className="grid h-10 place-items-center">{m.icon}</div>
                <div className="text-sm font-semibold text-ink">{m.title}</div>
                <div className="text-xs text-muted">{m.sub}</div>
                <span className={`mt-1 h-4 w-4 rounded-full border-2 ${method === m.k ? "border-brand bg-brand ring-2 ring-white ring-inset" : "border-slate-300"}`} />
              </button>
            ))}
          </div>
          {!online && <p className="mt-3 text-xs text-muted">Card and mobile money payments are coming soon. For now, please pay by bank transfer.</p>}
          {method === "MOBILE_MONEY" && (
            <label className="mt-4 block">
              <span className="label flex items-center gap-1"><Smartphone className="h-3.5 w-3.5" /> Mobile money number *</span>
              <input name="phone" required defaultValue={phone} placeholder="+260 97 000 0000" className="input" />
              <span className="mt-1 block text-xs text-muted">You will receive a prompt on this phone to approve the payment with your PIN.</span>
            </label>
          )}
          {method === "VISA" && <p className="mt-4 flex items-center gap-2 text-xs text-muted"><CreditCard className="h-4 w-4" /> You will be redirected to a secure card payment page.</p>}
          {method === "BANK_TRANSFER" && <p className="mt-4 text-xs text-muted">You will receive our bank details and a unique reference. Your payment is confirmed once it reflects in our account.</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-slate-50 px-5 py-4">
        <div className="text-sm">You are paying <b className="text-brand">{fmt(Math.max(0, amount))}</b></div>
        <SubmitButton className="btn-primary px-6" disabled={!method || !(amount > 0)}>
          {method ? <>Proceed to Pay <ArrowRight className="h-4 w-4" /></> : "Select a payment method"}
        </SubmitButton>
      </div>
    </form>
  );
}

function Opt({ checked, onChange, label, right }: { checked: boolean; onChange: () => void; label: string; right: React.ReactNode }) {
  return (
    <label className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${checked ? "border-brand bg-brand-light" : "border-line"}`}>
      <span className="flex items-center gap-3">
        <input type="radio" checked={checked} onChange={onChange} className="accent-brand" />
        <span className="font-medium">{label}</span>
      </span>
      <span className="font-semibold">{right}</span>
    </label>
  );
}
