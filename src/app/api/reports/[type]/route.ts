import { apiUser, isStaff, pdfResponse, csvResponse } from "@/lib/api";
import { buildReport } from "@/lib/reports";
import { reportPdf } from "@/lib/pdf";
import { getSettings } from "@/lib/settings";
import { periodOf } from "@/lib/format";

// GET /api/reports/<type>?period=YYYY-MM&format=pdf|csv
export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  if (!isStaff(user.role)) return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const period = /^\d{4}-\d{2}$/.test(url.searchParams.get("period") ?? "") ? url.searchParams.get("period")! : periodOf();
  const { type } = await params;
  const r = await buildReport(type, period);
  if (!r) return new Response("Unknown report", { status: 404 });
  const name = `${type}-report-${period}`;
  if (url.searchParams.get("format") === "csv") {
    return csvResponse([[r.title], [r.subtitle], [], r.columns.map((c) => c.header), ...r.rows, [], ...(r.summary ?? [])], `${name}.csv`);
  }
  return pdfResponse(await reportPdf(await getSettings(), r.title, r.subtitle, r.columns, r.rows, r.summary), `${name}.pdf`);
}
