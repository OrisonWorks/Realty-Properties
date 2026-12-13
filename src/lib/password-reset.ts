import { createHash } from "node:crypto";
import { db } from "@/lib/db";

/** "Forgot password" links stay valid for 1 hour and work once. */
export const RESET_TTL_MS = 60 * 60 * 1000;

/** Only this hash is stored, so a database leak does not expose usable links. */
export const hashResetToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Returns the reset record (with its user) only while it is unused, unexpired and the account is active. */
export async function findValidResetToken(token: string) {
  if (!token || token.length > 200) return null;
  const rec = await db.passwordResetToken.findUnique({ where: { tokenHash: hashResetToken(token) }, include: { user: true } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date() || !rec.user.active) return null;
  return rec;
}
