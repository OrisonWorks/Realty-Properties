import { getProvider, completePayment, failPayment } from "@/lib/payments";

/** Payment gateway callback. The active provider verifies the signature. */
export async function POST(req: Request) {
  const provider = getProvider();
  if (!provider.verifyWebhook) return new Response("Webhooks not supported by provider", { status: 404 });
  const evt = await provider.verifyWebhook(req);
  if (!evt) return new Response("Invalid signature", { status: 400 });
  if (evt.success) await completePayment(evt.paymentId, { providerRef: evt.providerRef });
  else await failPayment(evt.paymentId, "Declined by gateway");
  return Response.json({ received: true });
}
