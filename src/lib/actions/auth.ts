"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE, signSession, homeFor, type Role } from "@/lib/session";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { go, str, attempt, UserError } from "./util";

// Basic in-memory brute-force protection (per email, per server instance).
const attempts = new Map<string, { n: number; until: number }>();

export async function loginAction(formData: FormData) {
  const email = str(formData, "email").toLowerCase();
  const password = str(formData, "password");
  const next = str(formData, "next");
  if (!email || !password) go("/login", { error: "Enter your username/email and password" });

  const a = attempts.get(email);
  if (a && a.n >= 5 && a.until > Date.now()) go("/login", { error: "Too many attempts. Try again in a few minutes." });

  const user = await db.user.findUnique({ where: { email } });
  const valid = user && user.active && (await bcrypt.compare(password, user.passwordHash));
  if (!valid) {
    const cur = attempts.get(email) ?? { n: 0, until: 0 };
    attempts.set(email, { n: cur.n + 1, until: Date.now() + 10 * 60 * 1000 });
    go("/login", { error: "Invalid login details" });
  }
  attempts.delete(email);

  const token = await signSession({ uid: user.id, role: user.role as Role, name: user.name });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit(user.id, "LOGIN", `User:${user.id}`);

  const home = homeFor(user.role as Role);
  go(next && next.startsWith(home) ? next : home);
}

export async function logoutAction() {
  (await cookies()).delete(SESSION_COOKIE);
  go("/login", { ok: "You have been logged out" });
}

export async function changePasswordAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) go("/login");
  const back = str(formData, "back") || "/";
  await attempt(back, async () => {
    const current = str(formData, "current");
    const next = str(formData, "new");
    if (!(await bcrypt.compare(current, user.passwordHash))) throw new UserError("Current password is incorrect");
    if (next.length < 8) throw new UserError("New password must be at least 8 characters");
    if (next !== str(formData, "confirm")) throw new UserError("New passwords do not match");
    await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(next, 10) } });
    await audit(user.id, "PASSWORD_CHANGED", `User:${user.id}`);
  }, "Password changed successfully");
}

export async function markAllReadAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) go("/login");
  await db.notification.updateMany({ where: { userId: user.id, read: false }, data: { read: true } });
  go(str(formData, "back") || "/");
}
