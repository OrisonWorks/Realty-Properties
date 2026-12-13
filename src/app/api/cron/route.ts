import { runAutomation } from "@/lib/billing";

/**
 * Daily automation endpoint. Schedule it once a day, e.g.:
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://your-host/api/cron
 */
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const result = await runAutomation();
  return Response.json({ ok: true, ranAt: new Date().toISOString(), ...result });
}
