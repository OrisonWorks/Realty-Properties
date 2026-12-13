import { Prisma } from "@prisma/client";
import { apiUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";

export const maxDuration = 60;

/** Downloads a JSON export of every table (admin only). Password hashes and reset tokens are excluded. */
export async function GET() {
  const { user, error } = await apiUser();
  if (error) return error;
  if (user.role !== "ADMIN") return new Response("Forbidden", { status: 403 });

  const tables: Record<string, unknown[]> = {};
  for (const model of Object.values(Prisma.ModelName)) {
    if (model === "PasswordResetToken") continue; // short-lived secrets, not business data
    const key = (model.charAt(0).toLowerCase() + model.slice(1)) as keyof typeof db;
    const delegate = db[key] as unknown as { findMany: (args?: object) => Promise<Record<string, unknown>[]> };
    const rows = await delegate.findMany();
    tables[model] = model === "User" ? rows.map((r) => ({ ...r, passwordHash: undefined })) : rows;
  }
  await audit(user.id, "BACKUP_DOWNLOADED", "Database");
  const body = JSON.stringify({ exportedAt: new Date().toISOString(), tables }, null, 1);
  return new Response(body, {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="realty-pms-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
