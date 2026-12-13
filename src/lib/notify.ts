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
