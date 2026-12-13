"use server";

import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { saveSettings, DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { runAutomation } from "@/lib/billing";
import { sendEmail } from "@/lib/notify";
import { attempt, str, need, UserError } from "./util";

const S = "/manager/settings";

export async function saveSettingsAction(fd: FormData) {
  const user = await requireAdmin();
  const section = str(fd, "section");
  await attempt(`${S}?section=${section}`, async () => {
    const values: Partial<Settings> = {};
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      if (fd.has(key)) values[key] = str(fd, key);
      // checkboxes: present-but-unchecked are sent via hidden "<key>__present"
      if (fd.has(`${key}__present`)) values[key] = fd.get(key) === "on" ? "true" : "false";
    }
    if (values.invoiceDueDay && !(Number(values.invoiceDueDay) >= 1 && Number(values.invoiceDueDay) <= 31)) throw new UserError("Rent due day must be 1–31");
    await saveSettings(values);
    await audit(user.id, "SETTINGS_UPDATED", "Settings", Object.keys(values).join(", "));
  }, "Settings saved");
}

export async function createUserAction(fd: FormData) {
  const admin = await requireAdmin();
  await attempt(`${S}?section=users`, async () => {
    const email = need(str(fd, "email"), "Email").toLowerCase();
    const role = str(fd, "role");
    if (!["MANAGER", "ADMIN"].includes(role)) throw new UserError("Choose a role (tenant accounts are created from the tenant list)");
    if (await db.user.findUnique({ where: { email } })) throw new UserError("A user with that email already exists");
    const password = str(fd, "password") || crypto.randomBytes(6).toString("base64url");
    if (password.length < 8) throw new UserError("Password must be at least 8 characters");
    const u = await db.user.create({ data: { email, name: need(str(fd, "name"), "Name"), role, passwordHash: await bcrypt.hash(password, 10) } });
    await sendEmail(email, "Your Realty Project Sales staff account", `Hello ${u.name},\n\nAn account has been created for you.\nLogin: ${process.env.APP_URL ?? ""}/login\nEmail: ${email}\nTemporary password: ${password}`);
    await audit(admin.id, "USER_CREATED", `User:${u.id}`, `${email} ${role}`);
    return `${S}?section=users&ok=${encodeURIComponent(`User created${str(fd, "password") ? "" : `. Temporary password: ${password}`}`)}`;
  });
}

export async function updateUserAction(fd: FormData) {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  await attempt(`${S}?section=users`, async () => {
    const u = await db.user.findUniqueOrThrow({ where: { id } });
    const role = str(fd, "role") || u.role;
    const active = str(fd, "active") === "true";
    if (u.id === admin.id && (role !== "ADMIN" || !active)) throw new UserError("You cannot demote or deactivate your own account");
    if (u.role === "TENANT" && role !== "TENANT") throw new UserError("Tenant accounts cannot be converted to staff");
    if (u.role !== "TENANT" && role === "TENANT") throw new UserError("Staff accounts cannot be converted to tenants");
    await db.user.update({ where: { id }, data: { role, active, name: str(fd, "name") || u.name } });
    await audit(admin.id, "USER_UPDATED", `User:${id}`, `${role} active=${active}`);
  }, "User updated");
}

export async function resetPasswordAction(fd: FormData) {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  await attempt(`${S}?section=users`, async () => {
    const u = await db.user.findUniqueOrThrow({ where: { id } });
    const password = crypto.randomBytes(6).toString("base64url");
    await db.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
    await sendEmail(u.email, "Your password was reset", `Your new temporary password is: ${password}\nPlease change it after logging in.`);
    await audit(admin.id, "PASSWORD_RESET", `User:${id}`);
    return `${S}?section=users&ok=${encodeURIComponent(`Password reset for ${u.email}. New temporary password: ${password}`)}`;
  });
}

export async function addComplianceTypeAction(fd: FormData) {
  const admin = await requireAdmin();
  await attempt(`${S}?section=compliance`, async () => {
    const t = await db.complianceType.create({ data: { name: need(str(fd, "name"), "Name"), description: str(fd, "description") } });
    await audit(admin.id, "COMPLIANCE_TYPE_CREATED", `ComplianceType:${t.id}`, t.name);
  }, "Compliance type added");
}

export async function deleteComplianceTypeAction(fd: FormData) {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  await attempt(`${S}?section=compliance`, async () => {
    const used = await db.complianceRecord.count({ where: { complianceTypeId: id } });
    if (used) throw new UserError(`This type is used by ${used} property record(s); remove those first`);
    await db.complianceType.delete({ where: { id } });
    await audit(admin.id, "COMPLIANCE_TYPE_DELETED", `ComplianceType:${id}`);
  }, "Compliance type removed");
}

export async function runAutomationAction() {
  const admin = await requireAdmin();
  await attempt(`${S}?section=automation`, async () => {
    const r = await runAutomation();
    await audit(admin.id, "AUTOMATION_RUN", "Automation", JSON.stringify(r));
    return `${S}?section=automation&ok=${encodeURIComponent(
      `Automation complete: ${r.invoicesCreated} invoices, ${r.reminders} reminders, ${r.overdue} overdue notices, ${r.complianceAlerts} compliance alerts, ${r.leasesExpired} leases expired.`,
    )}`;
  });
}
