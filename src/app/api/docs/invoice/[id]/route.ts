import { db } from "@/lib/db";
import { apiUser, canAccessTenant, pdfResponse } from "@/lib/api";
import { invoicePdf } from "@/lib/pdf";
import { getSettings } from "@/lib/settings";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  const { id } = await params;
  const inv = await db.invoice.findUnique({ where: { id }, include: { tenant: true, lease: { include: { unit: { include: { property: true } } } } } });
  if (!inv || !canAccessTenant(user, inv.tenantId)) return new Response("Not found", { status: 404 });
  const u = inv.lease?.unit;
  const buf = await invoicePdf(await getSettings(), inv, inv.tenant, u ? { code: u.code, sqm: u.sqm, propertyName: u.property.name } : null);
  return pdfResponse(buf, `${inv.number}.pdf`);
}
