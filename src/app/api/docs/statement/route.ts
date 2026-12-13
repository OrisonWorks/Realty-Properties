import { db } from "@/lib/db";
import { apiUser, canAccessTenant, pdfResponse } from "@/lib/api";
import { statementPdf } from "@/lib/pdf";
import { tenantStatement } from "@/lib/billing";
import { getSettings } from "@/lib/settings";

// GET /api/docs/statement?months=12[&tenantId=...]  (tenantId for staff only)
export async function GET(req: Request) {
  const { user, error } = await apiUser();
  if (error) return error;
  const url = new URL(req.url);
  const tenantId = url.searchParams.get("tenantId") ?? user.tenantId;
  if (!tenantId || !canAccessTenant(user, tenantId)) return new Response("Not found", { status: 404 });
  const tenant = await db.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) return new Response("Not found", { status: 404 });
  const months = Math.min(60, Math.max(1, Number(url.searchParams.get("months")) || 12));
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
  const st = await tenantStatement(tenantId, from, now);
  const buf = await statementPdf(await getSettings(), tenant, st, from, now);
  return pdfResponse(buf, `Statement-${tenant.accountNo}-${months}m.pdf`);
}
