import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { SESSION_COOKIE, verifySession, type Role } from "./session";

export async function getSession() {
  const c = await cookies();
  return verifySession(c.get(SESSION_COOKIE)?.value);
}

export async function getCurrentUser() {
  const s = await getSession();
  if (!s) return null;
  const user = await db.user.findUnique({ where: { id: s.uid } });
  if (!user || !user.active) return null;
  return user;
}

/** Requires a signed-in user with one of the given roles, else redirects. */
export async function requireRole(...roles: Role[]) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role as Role)) redirect(user.role === "TENANT" ? "/tenant" : "/manager");
  return user;
}

export async function requireTenant() {
  const user = await requireRole("TENANT");
  if (!user.tenantId) redirect("/login?error=No+tenant+profile+linked+to+this+account");
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: user.tenantId } });
  return { user, tenant };
}

export const requireStaff = () => requireRole("MANAGER", "ADMIN");
export const requireAdmin = () => requireRole("ADMIN");
