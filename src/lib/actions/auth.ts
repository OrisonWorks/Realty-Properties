"use server";

import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { sendEmail, emailEnabled, notifyAdmins } from "@/lib/notify";
import { RESET_TTL_MS, hashResetToken, findValidResetToken } from "@/lib/password-reset";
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

// ---------------------------------------------------------------- forgot password

const resetRequests = new Map<string, number[]>(); // email -> request times (per server instance)

/**
 * Step 1: emails a single-use reset link. The response is the same whether or not the email
 * has an account, so the form cannot be used to discover who is registered.
 */
export async function requestPasswordResetAction(formData: FormData) {
  const email = str(formData, "email").toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) go("/forgot-password", { error: "Enter the email address you use to sign in" });
  const done: () => never = () => go("/forgot-password?sent=1");

  // At most 3 requests per email per 15 minutes; extra requests get the same answer but send nothing.
  const now = Date.now();
  const recent = (resetRequests.get(email) ?? []).filter((t) => now - t < 15 * 60 * 1000);
  if (recent.length >= 3) done();
  resetRequests.set(email, [...recent, now]);

  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.active) done();

  const token = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.passwordResetToken.deleteMany({ where: { OR: [{ userId: user.id }, { expiresAt: { lt: new Date() } }] } }),
    db.passwordResetToken.create({ data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt: new Date(now + RESET_TTL_MS) } }),
  ]);
  const link = `${process.env.APP_URL ?? ""}/reset-password?token=${token}`;
  await sendEmail(
    user.email,
    "Reset your Realty Project Sales password",
    `Hello ${user.name},\n\nWe received a request to reset the password for your account.\nOpen this link to choose a new password (valid for 1 hour, single use):\n\n${link}\n\nIf you didn't ask for this, you can ignore this email; your password won't change.`,
  );
  if (!emailEnabled()) {
    // No email delivery configured yet: let administrators know so they can help the user directly.
    await notifyAdmins({
      title: "Password reset requested",
      body: `${user.name} (${user.email}) asked to reset their password, but email is not configured so no link could be sent. Reset it under Settings → Users and give them the temporary password.`,
      link: "/manager/settings?section=users",
    });
  }
  await audit(user.id, "PASSWORD_RESET_REQUESTED", `User:${user.id}`);
  done();
}

/** Step 2: sets the new password from a valid reset link. */
export async function resetPasswordWithTokenAction(formData: FormData) {
  const token = str(formData, "token");
  const back = `/reset-password?token=${encodeURIComponent(token)}`;
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) go(back, { error: "Password must be at least 8 characters" });
  if (password !== String(formData.get("confirm") ?? "")) go(back, { error: "Passwords do not match" });

  const rec = await findValidResetToken(token);
  if (!rec) go("/forgot-password", { error: "That reset link is invalid or has expired. Request a new one below." });

  // Mark the token used first (conditionally), so the same link can't be redeemed twice in parallel.
  const claimed = await db.passwordResetToken.updateMany({ where: { id: rec.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) go("/forgot-password", { error: "That reset link has already been used. Request a new one below." });

  await db.user.update({ where: { id: rec.userId }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  await db.passwordResetToken.deleteMany({ where: { userId: rec.userId, id: { not: rec.id } } });
  attempts.delete(rec.user.email); // clear any login lock-out
  await audit(rec.userId, "PASSWORD_RESET_COMPLETED", `User:${rec.userId}`);
  await sendEmail(rec.user.email, "Your password was changed", `Hello ${rec.user.name},\n\nThe password for your Realty Project Sales account was just changed using a reset link.\nIf this wasn't you, contact the office immediately.`);
  go("/login", { ok: "Your password has been reset. Sign in with your new password." });
}

export async function markAllReadAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) go("/login");
  await db.notification.updateMany({ where: { userId: user.id, read: false }, data: { read: true } });
  go(str(formData, "back") || "/");
}
