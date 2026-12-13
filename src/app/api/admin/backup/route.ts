import { readFile } from "node:fs/promises";
import path from "node:path";
import { apiUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";

/** Downloads a consistent copy of the SQLite database (admin only). */
export async function GET() {
  const { user, error } = await apiUser();
  if (error) return error;
  if (user.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const url = process.env.DATABASE_URL ?? "";
  if (!url.startsWith("file:")) return new Response("Backups for this database are managed by your database host.", { status: 400 });

  const out = path.join(process.cwd(), "storage", `backup-${Date.now()}.db`);
  await import("node:fs/promises").then((fs) => fs.mkdir(path.dirname(out), { recursive: true }));
  await db.$executeRawUnsafe(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
  const data = await readFile(out);
  await import("node:fs/promises").then((fs) => fs.unlink(out));
  await audit(user.id, "BACKUP_DOWNLOADED", "Database");
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="realty-pms-${new Date().toISOString().slice(0, 10)}.db"` },
  });
}
