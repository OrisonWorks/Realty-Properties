import nodemailer from "nodemailer";
import { db } from "./db";

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

/** True when SMTP is configured, i.e. emails are actually delivered. */
export const emailEnabled = () => Boolean(process.env.SMTP_HOST);

/** Sends an email via SMTP, or logs it to the console when SMTP is not configured. Never throws. */
export async function sendEmail(to: string, subject: string, text: string) {
  const t = getTransporter();
  if (!t) {
    console.log(`\n[email:console] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return;
  }
  try {
    await t.sendMail({ from: process.env.SMTP_FROM, to, subject, text });
  } catch (e) {
    console.error("[email] send failed", e);
  }
}

type Note = { title: string; body: string; link?: string; email?: boolean };

/** In-app notification (+ optional email) to a user. */
export async function notifyUser(userId: string, n: Note) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return;
  await db.notification.create({ data: { userId, title: n.title, body: n.body, link: n.link } });
  if (n.email) await sendEmail(user.email, n.title, `${n.body}\n\n${process.env.APP_URL ?? ""}${n.link ?? ""}`);
}

export async function notifyTenant(tenantId: string, n: Note) {
  const user = await db.user.findUnique({ where: { tenantId } });
  if (user) return notifyUser(user.id, n);
  if (n.email) {
    const t = await db.tenant.findUnique({ where: { id: tenantId } });
    if (t?.email) await sendEmail(t.email, n.title, n.body);
  }
}

/** Runs fn over items a few at a time, so large sends never exhaust the DB pool or SMTP server. */
async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

/**
 * Same as notifyTenant for many tenants at once (e.g. a property notice): one query for the
 * recipients and one insert for all notifications, then emails in small batches.
 */
export async function notifyTenants(tenantIds: string[], n: Note) {
  if (!tenantIds.length) return;
  const users = await db.user.findMany({ where: { tenantId: { in: tenantIds } }, select: { id: true, email: true, tenantId: true } });
  if (users.length) await db.notification.createMany({ data: users.map((u) => ({ userId: u.id, title: n.title, body: n.body, link: n.link })) });
  if (!n.email) return;
  const withLogin = new Set(users.map((u) => u.tenantId));
  const noLogin = await db.tenant.findMany({ where: { id: { in: tenantIds.filter((id) => !withLogin.has(id)) }, email: { not: "" } }, select: { email: true } });
  const mails = [
    ...users.map((u) => ({ to: u.email, text: `${n.body}\n\n${process.env.APP_URL ?? ""}${n.link ?? ""}` })),
    ...noLogin.map((t) => ({ to: t.email, text: n.body })),
  ];
  await inBatches(mails, 5, (m) => sendEmail(m.to, n.title, m.text));
}

/** Notify every active system administrator. */
export async function notifyAdmins(n: Note) {
  const admins = await db.user.findMany({ where: { role: "ADMIN", active: true } });
  await Promise.all(admins.map((u) => notifyUser(u.id, n)));
}

/** Notify every active manager/admin. */
export async function notifyStaff(n: Note) {
  const staff = await db.user.findMany({ where: { role: { in: ["MANAGER", "ADMIN"] }, active: true } });
  await Promise.all(staff.map((u) => notifyUser(u.id, n)));
}
