/**
 * Payment processing.
 *
 * Flow:
 *  - VISA / MOBILE_MONEY: a PENDING Payment is created, the configured provider
 *    returns a checkout URL; the provider later confirms (webhook or return URL)
 *    and completePayment() marks it COMPLETED, issues a receipt and re-allocates.
 *  - BANK_TRANSFER: tenant receives bank details + reference; the PENDING payment
 *    is confirmed by a property manager once funds reflect.
 *  - Manual (cash/cheque/other channels): recorded by a manager, completed at once.
 *
 * To integrate a real gateway (e.g. DPO, Flutterwave, Lenco, MTN MoMo / Airtel
 * Money APIs), implement PaymentProvider and register it in PROVIDERS below,
 * then set PAYMENT_PROVIDER in .env.
 */
import { db, nextRef } from "./db";
import { reallocate, tenantBalance } from "./billing";
import { notifyTenant, notifyStaff } from "./notify";
import { audit } from "./audit";
import { zmw } from "./format";

export type InitiateInput = { paymentId: string; amount: number; method: "VISA" | "MOBILE_MONEY"; phone?: string; email: string; reference: string };
export type InitiateResult = { redirectUrl: string; providerRef: string };

export interface PaymentProvider {
  name: string;
  initiate(input: InitiateInput): Promise<InitiateResult>;
  /** Verify an incoming webhook; return the payment id + outcome, or null if invalid. */
  verifyWebhook?(req: Request): Promise<{ paymentId: string; providerRef: string; success: boolean } | null>;
}

/** Simulated gateway for development & demos: redirects to an in-app checkout screen. */
const sandbox: PaymentProvider = {
  name: "sandbox",
  async initiate({ paymentId }) {
    return { redirectUrl: `/tenant/pay/checkout/${paymentId}`, providerRef: `SBX-${Date.now().toString(36).toUpperCase()}` };
  },
};

const PROVIDERS: Record<string, PaymentProvider> = { sandbox };

export function getProvider() {
  return PROVIDERS[process.env.PAYMENT_PROVIDER || "sandbox"] ?? sandbox;
}

/**
 * Whether tenants are offered card and mobile money. True when a real provider is registered and
 * selected, or when the sandbox is allowed: in development, or with ALLOW_SANDBOX_PAYMENTS=true
 * (training copies). Otherwise, as on the live site until a gateway is integrated, the sandbox would
 * let a tenant "pay" without money moving, so only bank transfer is offered.
 */
export function onlinePaymentsEnabled() {
  const name = process.env.PAYMENT_PROVIDER || "sandbox";
  if (name !== "sandbox") return name in PROVIDERS;
  return sandboxPaymentsAllowed();
}

export function sandboxPaymentsAllowed() {
  return process.env.ALLOW_SANDBOX_PAYMENTS === "true" || process.env.NODE_ENV !== "production";
}

/** Marks a payment completed (idempotent), issues a receipt number, re-allocates and notifies. */
export async function completePayment(paymentId: string, opts: { providerRef?: string; byUserId?: string } = {}) {
  const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (p.status === "COMPLETED") return p;
  const updated = await db.payment.update({
    where: { id: paymentId },
    data: {
      status: "COMPLETED",
      paidAt: new Date(),
      receiptNo: await nextRef("receipt", "RCT", 4, true),
      providerRef: opts.providerRef ?? p.providerRef,
      recordedById: opts.byUserId ?? p.recordedById,
    },
  });
  await reallocate(p.tenantId);
  const bal = await tenantBalance(p.tenantId);
  await notifyTenant(p.tenantId, {
    title: `Payment received – ${updated.receiptNo}`,
    body: `We received ${zmw(p.amount)}. Thank you! Your balance is now ${bal > 0 ? `${zmw(bal)} owing` : bal < 0 ? `${zmw(-bal)} in credit` : "fully settled"}.`,
    link: "/tenant/account?tab=receipts",
    email: true,
  });
  const t = await db.tenant.findUnique({ where: { id: p.tenantId } });
  await notifyStaff({ title: `Payment received: ${t?.businessName}`, body: `${zmw(p.amount)} via ${p.method.replace("_", " ")}`, link: `/manager/tenants/${p.tenantId}` });
  await audit(opts.byUserId, "PAYMENT_COMPLETED", `Payment:${p.id}`, `${zmw(p.amount)} ${p.method} ${updated.receiptNo}`);
  return updated;
}

export async function failPayment(paymentId: string, reason = "") {
  const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (p.status !== "PENDING") return p;
  return db.payment.update({ where: { id: paymentId }, data: { status: "FAILED", notes: reason } });
}
