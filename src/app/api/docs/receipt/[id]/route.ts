import { db } from "@/lib/db";
import { apiUser, canAccessTenant, pdfResponse } from "@/lib/api";
import { receiptPdf } from "@/lib/pdf";
import { getSettings } from "@/lib/settings";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  const { id } = await params;
  const p = await db.payment.findUnique({ where: { id }, include: { tenant: true } });
  if (!p || p.status !== "COMPLETED" || !canAccessTenant(user, p.tenantId)) return new Response("Not found", { status: 404 });

  // Balance immediately after this payment: invoices issued up to then minus payments up to then.
  const at = p.paidAt ?? p.createdAt;
  const [inv, pay] = await Promise.all([
    db.invoice.aggregate({ where: { tenantId: p.tenantId, status: { not: "VOID" }, issuedAt: { lte: at } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { tenantId: p.tenantId, status: "COMPLETED", paidAt: { lte: at } }, _sum: { amount: true } }),
  ]);
  const balance = (inv._sum.amount ?? 0) - (pay._sum.amount ?? 0);
  const buf = await receiptPdf(await getSettings(), p, p.tenant, balance);
  return pdfResponse(buf, `${p.receiptNo}.pdf`);
}
