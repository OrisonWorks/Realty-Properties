import { db } from "@/lib/db";
import { apiUser, isStaff } from "@/lib/api";
import { readUpload } from "@/lib/storage";

/**
 * Serves uploaded files. Staff can read everything; tenants can read
 * property images, notice attachments and their own lease documents.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { user, error } = await apiUser();
  if (error) return error;
  const rel = (await params).path.join("/");

  if (!isStaff(user.role)) {
    const [folder] = rel.split("/");
    let ok = false;
    if (folder === "properties") ok = true;
    else if (folder === "notices") ok = !!(await db.notice.findFirst({ where: { attachmentPath: rel } }));
    else if (folder === "leases") ok = !!(await db.lease.findFirst({ where: { documentPath: rel, tenantId: user.tenantId ?? "-" } }));
    if (!ok) return new Response("Not found", { status: 404 });
  }

  try {
    const f = await readUpload(rel);
    return new Response(new Uint8Array(f.data), {
      headers: { "Content-Type": f.type, "Content-Disposition": `inline; filename="${f.name}"`, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
