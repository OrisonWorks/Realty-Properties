import { db } from "@/lib/db";
import { apiUser, isStaff, pdfResponse } from "@/lib/api";
import { propertyStatementPdf } from "@/lib/pdf";
import { propertyStatement } from "@/lib/property-finance";
import { getSettings } from "@/lib/settings";
import { periodOf } from "@/lib/format";

export async function GET(req: Request) {
  const { user, error } = await apiUser();
  if (error) return error;
  if (!isStaff(user.role)) return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const property = await db.property.findUnique({ where: { id: url.searchParams.get("propertyId") ?? "" } });
  if (!property) return new Response("Not found", { status: 404 });
  const period = /^\d{4}-\d{2}$/.test(url.searchParams.get("period") ?? "") ? url.searchParams.get("period")! : periodOf();
  const st = await propertyStatement(property.id, period);
  const buf = await propertyStatementPdf(await getSettings(), property.name, period, st.income, st.expenses);
  return pdfResponse(buf, `${property.name.replace(/\W+/g, "-")}-Statement-${period}.pdf`);
}
