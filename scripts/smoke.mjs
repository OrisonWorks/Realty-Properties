// Smoke test: sign session cookies per role and GET every page / document endpoint.
import { SignJWT } from "jose";
import { PrismaClient } from "@prisma/client";

const BASE = "http://localhost:3100";
const secret = new TextEncoder().encode(process.env.SESSION_SECRET);
const db = new PrismaClient();

const tok = (u) => new SignJWT({ uid: u.id, role: u.role, name: u.name }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(secret);

const admin = await db.user.findFirstOrThrow({ where: { role: "ADMIN" } });
const manager = await db.user.findFirstOrThrow({ where: { role: "MANAGER" } });
const tenantUser = await db.user.findFirstOrThrow({ where: { email: "abc@abcretail.co.zm" } });
const prop = await db.property.findFirstOrThrow({ where: { name: "Riverside Mall" } });
const t = await db.tenant.findFirstOrThrow({ where: { id: tenantUser.tenantId } });
const inv = await db.invoice.findFirstOrThrow({ where: { tenantId: t.id } });
const pay = await db.payment.findFirstOrThrow({ where: { tenantId: t.id, status: "COMPLETED" } });
const q = await db.query.findFirstOrThrow({ where: { tenantId: t.id } });
const otherInv = await db.invoice.findFirstOrThrow({ where: { tenantId: { not: t.id } } });

const tests = [
  // [user, path, expectedStatus, mustContain]
  [null, "/login", 200, "Welcome Back"],
  [null, "/tenant", 307],
  [tenantUser, "/tenant", 200, "Welcome Back!"],
  [tenantUser, "/tenant/details", 200, "My Details"],
  [tenantUser, "/tenant/account", 200, "Account Details"],
  [tenantUser, "/tenant/account?tab=receipts", 200, "RCT-"],
  [tenantUser, "/tenant/account?tab=statement", 200, "Opening balance"],
  [tenantUser, "/tenant/account?tab=payments", 200, "Payment History"],
  [tenantUser, "/tenant/pay", 200, "Choose Payment Method"],
  [tenantUser, "/tenant/notices", 200, "Lodge a Query"],
  [tenantUser, `/tenant/queries/${q.id}`, 200, q.ref],
  [tenantUser, "/tenant/notifications", 200, "Notifications"],
  [tenantUser, "/manager", 307],
  [tenantUser, `/api/docs/invoice/${inv.id}`, 200, "%PDF"],
  [tenantUser, `/api/docs/receipt/${pay.id}`, 200, "%PDF"],
  [tenantUser, "/api/docs/statement?months=12", 200, "%PDF"],
  [tenantUser, `/api/docs/invoice/${otherInv.id}`, 404],
  [tenantUser, "/api/reports/collections", 403],
  [manager, "/manager", 200, "Property Manager Dashboard"],
  [manager, "/manager/properties", 200, "Riverside Mall"],
  [manager, `/manager/properties/${prop.id}`, 200, "Tenant Details"],
  [manager, `/manager/properties/${prop.id}/tenants`, 200, "ABC Electronics"],
  [manager, `/manager/properties/${prop.id}/finance`, 200, "Statutory Compliance"],
  [manager, `/manager/properties/${prop.id}/notices`, 200, "Create Property Notice"],
  [manager, `/manager/tenants/${t.id}`, 200, "Tenant Profile"],
  [manager, `/manager/queries/${q.id}`, 200, "Conversation"],
  [manager, "/manager/accounts", 200, "Accounts Overview"],
  [manager, "/manager/notices", 200, "Tenant Queries"],
  [manager, "/manager/reports", 200, "Compliance Register"],
  [manager, "/manager/approvals", 200, "Style Wear Boutique"],
  [manager, "/manager/settings", 307],
  [manager, "/tenant", 307],
  [manager, `/api/docs/statement?tenantId=${t.id}`, 200, "%PDF"],
  [manager, `/api/docs/property-statement?propertyId=${prop.id}`, 200, "%PDF"],
  ...["collections", "arrears", "turnover", "occupancy", "compliance", "performance", "tenants"].map((r) => [manager, `/api/reports/${r}`, 200, "%PDF"]),
  [manager, "/api/reports/tenants?format=csv", 200, "TENANT REGISTER"],
  [admin, "/manager/settings", 200, "Company Information"],
  ...["users", "roles", "compliance", "automation", "templates", "integrations", "data", "audit"].map((s) => [admin, `/manager/settings?section=${s}`, 200, "Settings"]),
  [admin, "/api/admin/backup", 200, "SQLite format"],
  [manager, "/api/admin/backup", 403],
  [null, "/api/cron", 401],
];

let fail = 0;
for (const [u, path, status, contains] of tests) {
  const headers = u ? { cookie: `rps_session=${await tok(u)}` } : {};
  const res = await fetch(BASE + path, { headers, redirect: "manual" });
  const body = res.status === 200 ? Buffer.from(await res.arrayBuffer()).toString("latin1") : "";
  const ok = res.status === status && (!contains || body.includes(contains)) && !body.includes("Application error");
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${u?.role ?? "anon"} ${path} -> ${res.status}${!ok && contains ? ` (wanted "${contains}")` : ""}`);
}
const cron = await fetch(BASE + "/api/cron", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
console.log("cron:", cron.status, await cron.text());
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED");
await db.$disconnect();
