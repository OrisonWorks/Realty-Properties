// End-to-end flow test: submits real server-action forms (no-JS progressive enhancement path)
// against a running server.  Usage: node --env-file=.env scripts/e2e.mjs [baseUrl]
// NOTE: mutates the database – run against demo data only (npm run db:reset afterwards).
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const BASE = process.argv[2] ?? "http://localhost:3100";
const db = new PrismaClient();
const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const ACTION = Object.fromEntries(Object.entries(manifest).map(([id, v]) => [v.exportedName, id]));

let fail = 0;
const check = (cond, msg) => {
  console.log(`${cond ? "PASS" : "FAIL"} ${msg}`);
  if (!cond) fail++;
};

/** Submit a form to a server action. Returns { status, location, cookie }. */
async function act(name, fields, { cookie, page = "/login", files = {} } = {}) {
  const fd = new FormData();
  fd.append(`$ACTION_ID_${ACTION[name]}`, "");
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  for (const [k, [content, filename, type]] of Object.entries(files)) fd.append(k, new Blob([content], { type }), filename);
  const res = await fetch(BASE + page, { method: "POST", body: fd, redirect: "manual", headers: cookie ? { cookie } : {} });
  const setCookie = res.headers.get("set-cookie");
  return { status: res.status, location: decodeURIComponent((res.headers.get("location") ?? "").replace(/\+/g, " ")), cookie: setCookie?.split(";")[0] };
}

async function login(email, password = "Password123!") {
  const r = await act("loginAction", { email, password });
  return r;
}

// ── Auth ───────────────────────────────────────────
const bad = await login("abc@abcretail.co.zm", "wrong");
check(bad.location.includes("/login") && bad.location.includes("Invalid"), `wrong password rejected (${bad.location})`);
const tLogin = await login("abc@abcretail.co.zm");
check(tLogin.location.endsWith("/tenant") && tLogin.cookie, `tenant login → ${tLogin.location}`);
const mLogin = await login("manager@realtyprojectsales.co.zm");
check(mLogin.location.endsWith("/manager"), `manager login → ${mLogin.location}`);
const aLogin = await login("admin@realtyprojectsales.co.zm");
check(aLogin.location.endsWith("/manager"), `admin login → ${aLogin.location}`);
const T = tLogin.cookie, M = mLogin.cookie, A = aLogin.cookie;

const tenantUser = await db.user.findUniqueOrThrow({ where: { email: "abc@abcretail.co.zm" } });
const tid = tenantUser.tenantId;
const balance = async (id = tid) => {
  const [i, p] = await Promise.all([
    db.invoice.aggregate({ where: { tenantId: id, status: { not: "VOID" } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { tenantId: id, status: "COMPLETED" }, _sum: { amount: true } }),
  ]);
  return (i._sum.amount ?? 0) - (p._sum.amount ?? 0);
};

// ── Tenant: Visa sandbox payment ───────────────────
const bal0 = await balance();
let r = await act("startPaymentAction", { amountChoice: "other", otherAmount: "1500", currentAmount: "0", method: "VISA", reference: "Test card payment" }, { cookie: T, page: "/tenant/pay" });
check(r.location.includes("/tenant/pay/checkout/"), `card payment → checkout (${r.location})`);
const payId = r.location.split("/").pop();
r = await act("sandboxCompleteAction", { paymentId: payId, outcome: "success" }, { cookie: T, page: `/tenant/pay/checkout/${payId}` });
check(r.location.includes(`/tenant/pay/done/${payId}`), `sandbox approve → done page`);
const p1 = await db.payment.findUnique({ where: { id: payId } });
check(p1.status === "COMPLETED" && p1.receiptNo?.startsWith("RCT-"), `payment completed with receipt ${p1.receiptNo}`);
check(Math.abs((await balance()) - (bal0 - 1500)) < 0.01, `balance reduced by 1500 (${bal0} → ${await balance()})`);

// cancel flow
r = await act("startPaymentAction", { amountChoice: "other", otherAmount: "200", method: "MOBILE_MONEY", phone: "+260971234567", reference: "MoMo test" }, { cookie: T, page: "/tenant/pay" });
const momoId = r.location.split("/").pop();
r = await act("sandboxCompleteAction", { paymentId: momoId, outcome: "cancel" }, { cookie: T, page: `/tenant/pay/checkout/${momoId}` });
check((await db.payment.findUnique({ where: { id: momoId } })).status === "FAILED" && r.location.includes("cancelled"), "mobile money cancel → FAILED, no charge");

// validation
r = await act("startPaymentAction", { amountChoice: "other", otherAmount: "100", method: "MOBILE_MONEY", phone: "", reference: "x" }, { cookie: T, page: "/tenant/pay" });
check(r.location.includes("error="), `mobile money without phone rejected`);

// ── Bank transfer → manager confirms ───────────────
r = await act("startPaymentAction", { amountChoice: "other", otherAmount: "2500", method: "BANK_TRANSFER", reference: "Bank test" }, { cookie: T, page: "/tenant/pay" });
check(r.location.includes("/tenant/pay/bank/"), "bank transfer → instructions page");
const bankId = r.location.split("/").pop();
await act("bankTransferSubmittedAction", { paymentId: bankId, bankRef: "ZNC123" }, { cookie: T, page: `/tenant/pay/bank/${bankId}` });
const balBefore = await balance();
r = await act("confirmPaymentAction", { paymentId: bankId, back: "/manager/accounts" }, { cookie: M, page: "/manager/accounts" });
check((await db.payment.findUnique({ where: { id: bankId } })).status === "COMPLETED", "manager confirmed bank transfer");
check(Math.abs((await balance()) - (balBefore - 2500)) < 0.01, "bank transfer applied to balance");

// tenant cannot use manager action
const pend = await db.payment.create({ data: { tenantId: tid, amount: 999, method: "BANK_TRANSFER", reference: "attack", status: "PENDING" } });
r = await act("confirmPaymentAction", { paymentId: pend.id }, { cookie: T, page: "/manager/accounts" });
check((await db.payment.findUnique({ where: { id: pend.id } })).status === "PENDING", `tenant cannot confirm own payment via manager action (→ ${r.status} ${r.location})`);
await db.payment.delete({ where: { id: pend.id } });

// ── Queries ────────────────────────────────────────
r = await act("submitQueryAction", { type: "Maintenance", subject: "E2E: door lock broken", message: "The rear door lock is broken." }, { cookie: T, page: "/tenant/notices" });
const query = await db.query.findFirst({ where: { subject: "E2E: door lock broken" } });
check(query && query.priority === "HIGH" && query.status === "OPEN", `tenant query lodged ${query?.ref}`);
const notifBefore = await db.notification.count({ where: { userId: tenantUser.id } });
r = await act("respondQueryAction", { queryId: query.id, message: "Locksmith coming tomorrow.", status: "IN_PROGRESS", priority: "HIGH" }, { cookie: M, page: `/manager/queries/${query.id}` });
check((await db.query.findUnique({ where: { id: query.id } })).status === "IN_PROGRESS", "manager responded, status In Progress");
check((await db.notification.count({ where: { userId: tenantUser.id } })) > notifBefore, "tenant notified of response");
r = await act("tenantReplyAction", { queryId: query.id, message: "Thanks!" }, { cookie: T, page: `/tenant/queries/${query.id}` });
check((await db.queryReply.count({ where: { queryId: query.id } })) === 2, "tenant replied in thread");

// ── Details: contact edit & approval flow ─────────
r = await act("updateContactAction", { contactPerson: "Peter Banda", primaryPhone: "", altPhone: "" }, { cookie: T, page: "/tenant/details" });
check(r.location.includes("error="), "contact update without phone rejected");
r = await act("updateContactAction", { contactPerson: "Mr. Peter Banda", primaryPhone: "+260 97 712 3456", altPhone: "+260 96 845 6789" }, { cookie: T, page: "/tenant/details" });
check(r.location.includes("ok="), "contact details updated");
r = await act("requestChangeAction", { field: "businessType", newValue: "Electronics, Appliances & Repairs", reason: "Added repairs" }, { cookie: T, page: "/tenant/details" });
const cr = await db.changeRequest.findFirst({ where: { tenantId: tid, status: "PENDING" } });
check(cr, "change request created (pending)");
check((await db.tenant.findUnique({ where: { id: tid } })).businessType !== "Electronics, Appliances & Repairs", "business type NOT changed before approval");
r = await act("decideChangeRequestAction", { id: cr.id, decision: "APPROVED" }, { cookie: M, page: "/manager/approvals" });
check((await db.tenant.findUnique({ where: { id: tid } })).businessType === "Electronics, Appliances & Repairs", "approved change applied");

// ── Notices with attachment ───────────────────────
const prop = await db.property.findFirstOrThrow({ where: { name: "Riverside Mall" } });
r = await act("createNoticeAction", { title: "E2E Water Shutdown", type: "Maintenance", message: "Water off Sunday.", propertyId: prop.id, audience: "ALL_TENANTS", back: "/manager/notices" },
  { cookie: M, page: "/manager/notices", files: { attachment: ["%PDF-1.4 test", "schedule.pdf", "application/pdf"] } });
const notice = await db.notice.findFirst({ where: { title: "E2E Water Shutdown" } });
check(notice?.attachmentPath, `notice published with attachment (${r.location})`);
const fileRes = await fetch(`${BASE}/api/files/${notice.attachmentPath}`, { headers: { cookie: T } });
check(fileRes.status === 200, "tenant can download notice attachment");
r = await act("createNoticeAction", { title: "Bad file", type: "General", message: "x", back: "/manager/notices" }, { cookie: M, page: "/manager/notices", files: { attachment: ["MZ", "virus.exe", "application/octet-stream"] } });
check(r.location.includes("error=") && r.location.includes(".exe"), "executable upload rejected");
const tenantPage = await (await fetch(`${BASE}/tenant/notices`, { headers: { cookie: T } })).text();
check(tenantPage.includes("E2E Water Shutdown"), "notice visible on tenant portal");

// ── New tenant with lease → invoice → manual payment ─
const vacant = await db.unit.findFirstOrThrow({ where: { propertyId: prop.id, leases: { none: { status: "ACTIVE" } } } });
const today = new Date().toISOString().slice(0, 10);
const nextYear = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);
r = await act("createTenantAction", { businessName: "E2E Bakery", businessType: "Bakery", contactPerson: "Jane Tester", email: "e2e.bakery@example.co.zm", primaryPhone: "+260970000000", password: "Bakery12345", unitId: vacant.id, startDate: today, endDate: nextYear, back: `/manager/properties/${prop.id}/tenants` },
  { cookie: M, page: `/manager/properties/${prop.id}/tenants` });
const nt = await db.tenant.findFirst({ where: { businessName: "E2E Bakery" }, include: { leases: true, invoices: true, user: true } });
check(nt && nt.user && nt.leases.length === 1, `tenant + login + lease created (${r.location.slice(0, 60)})`);
check(nt.invoices.length === 1 && nt.invoices[0].amount === vacant.monthlyRent + vacant.serviceCharge, "current month invoice generated");
const dup = await act("createTenantAction", { businessName: "Dup", email: "x@example.co.zm", unitId: vacant.id, startDate: today, endDate: nextYear }, { cookie: M, page: "/manager/properties" });
check(dup.location.includes("error=") && !(await db.tenant.findFirst({ where: { businessName: "Dup" } })), "second lease on occupied unit rejected & rolled back");
const newLogin = await login("e2e.bakery@example.co.zm", "Bakery12345");
check(newLogin.location.endsWith("/tenant"), "new tenant can log in");
r = await act("recordPaymentAction", { tenantId: nt.id, amount: String(nt.invoices[0].amount), method: "CASH", reference: "Cash rcpt 1", paidAt: today }, { cookie: M, page: `/manager/tenants/${nt.id}` });
check((await db.invoice.findUnique({ where: { id: nt.invoices[0].id } })).status === "PAID", "manual cash payment settles invoice");
r = await act("voidInvoiceAction", { invoiceId: nt.invoices[0].id }, { cookie: M, page: `/manager/tenants/${nt.id}` });
check((await balance(nt.id)) < 0, "voiding invoice leaves tenant in credit");
r = await act("endLeaseAction", { leaseId: nt.leases[0].id, endDate: today }, { cookie: M, page: `/manager/tenants/${nt.id}` });
check((await db.lease.findUnique({ where: { id: nt.leases[0].id } })).status === "TERMINATED", "lease terminated");

// ── Compliance & ledger ────────────────────────────
const ctype = await db.complianceType.findFirstOrThrow();
r = await act("upsertComplianceAction", { propertyId: prop.id, complianceTypeId: ctype.id, status: "COMPLIANT", dueDate: nextYear, notes: "Renewed", back: `/manager/properties/${prop.id}/finance` },
  { cookie: M, page: `/manager/properties/${prop.id}/finance`, files: { certificate: ["%PDF-1.4 cert", "cert.pdf", "application/pdf"] } });
const rec = await db.complianceRecord.findUnique({ where: { propertyId_complianceTypeId: { propertyId: prop.id, complianceTypeId: ctype.id } } });
check(rec.status === "COMPLIANT" && rec.certificatePath, "compliance record updated with certificate");
r = await act("addLedgerEntryAction", { propertyId: prop.id, kind: "EXPENSE", category: "Insurance", amount: "12000" }, { cookie: M, page: `/manager/properties/${prop.id}/finance` });
check(await db.ledgerEntry.findFirst({ where: { category: "Insurance", amount: 12000 } }), "expense recorded");

// ── Admin ──────────────────────────────────────────
r = await act("saveSettingsAction", { section: "automation", autoGenerateInvoices__present: "1", autoGenerateInvoices: "on", sendPaymentReminders__present: "1", overdueNotifications__present: "1", overdueNotifications: "on", complianceExpiryAlerts__present: "1", complianceExpiryAlerts: "on", invoiceDueDay: "25", reminderDaysBefore: "5", complianceAlertDays: "30" }, { cookie: A, page: "/manager/settings" });
const sr = await db.setting.findUnique({ where: { key: "sendPaymentReminders" } });
check(sr?.value === "false" && (await db.setting.findUnique({ where: { key: "invoiceDueDay" } }))?.value === "25", "automation settings saved (toggle off works)");
r = await act("saveSettingsAction", { section: "automation", sendPaymentReminders__present: "1", sendPaymentReminders: "on", invoiceDueDay: "28" }, { cookie: A, page: "/manager/settings" });
r = await act("saveSettingsAction", { section: "general", companyName: "Hacked" }, { cookie: M, page: "/manager" });
check((await db.setting.findUnique({ where: { key: "companyName" } }))?.value !== "Hacked", "manager cannot change admin settings");
r = await act("createUserAction", { name: "E2E Manager", email: "e2e.manager@realtyprojectsales.co.zm", role: "MANAGER", password: "Manager12345" }, { cookie: A, page: "/manager/settings" });
check(await db.user.findUnique({ where: { email: "e2e.manager@realtyprojectsales.co.zm" } }), "admin created staff user");
const adminUser = await db.user.findFirstOrThrow({ where: { role: "ADMIN" } });
r = await act("updateUserAction", { id: adminUser.id, role: "MANAGER", active: "true" }, { cookie: A, page: "/manager/settings" });
check(r.location.includes("error=") && (await db.user.findUnique({ where: { id: adminUser.id } })).role === "ADMIN", "admin cannot demote self");
r = await act("runAutomationAction", {}, { cookie: A, page: "/manager/settings" });
check(r.location.includes("Automation complete"), `automation ran: ${r.location.split("ok=")[1]?.slice(0, 120)}`);

// ── Logout ─────────────────────────────────────────
r = await act("logoutAction", {}, { cookie: T, page: "/tenant" });
check(r.location.includes("/login"), "logout redirects to login");

console.log(fail ? `\n${fail} FAILED` : "\nALL E2E FLOWS PASSED");
await db.$disconnect();
process.exit(fail ? 1 : 0);
