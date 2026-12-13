import { db } from "./db";

export async function audit(userId: string | null | undefined, action: string, entity: string, details = "") {
  try {
    await db.auditLog.create({ data: { userId: userId ?? null, action, entity, details } });
  } catch (e) {
    console.error("audit log failed", e);
  }
}
