/* Demo data for Realty Project Sales PMS.  Run: npm run db:seed  (wipes existing data) */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

// Retries operations when the connection to a remote database drops mid-seed.
const RETRYABLE = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);
const db = new PrismaClient().$extends({
  query: {
    async $allOperations({ args, query }) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await query(args);
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (!code || !RETRYABLE.has(code) || attempt >= 6) throw e;
          console.warn(`  connection issue (${code}), retrying… [${attempt}]`);
          await new Promise((r) => setTimeout(r, 1500 * attempt));
        }
      }
    },
  },
});

// deterministic PRNG
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
const pad = (n: number, w = 4) => String(n).padStart(w, "0");
const periodOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

const PROPERTIES = [
  { name: "Riverside Mall", location: "Lusaka", units: 40, rentPerSqm: 850, type: "Retail Mall", since: "2024-01-15", desc: "A modern retail shopping centre offering quality retail and service spaces in a prime, accessible location. Managed by Realty Project Sales, ensuring a safe, well-maintained and professional trading environment for all tenants." },
  { name: "Retail Plaza", location: "Lusaka", units: 32, rentPerSqm: 780, type: "Shopping Centre", since: "2023-06-01", desc: "Neighbourhood shopping plaza with strong daily foot traffic, ample parking and anchor grocery tenant." },
  { name: "Maple Centre", location: "Ndola", units: 14, rentPerSqm: 600, type: "Retail Mall", since: "2024-08-01", desc: "Compact Copperbelt retail centre serving the Ndola CBD." },
  { name: "Civic Centre", location: "Lusaka", units: 20, rentPerSqm: 700, type: "Mixed Use", since: "2022-03-01", desc: "Mixed-use complex with ground floor retail and upper floor offices near government offices." },
  { name: "State Lodge Mall", location: "Lusaka", units: 48, rentPerSqm: 820, type: "Retail Mall", since: "2023-01-10", desc: "Growing suburban mall serving State Lodge and surrounding residential areas." },
  { name: "Lilayi Green Park", location: "Lusaka", units: 28, rentPerSqm: 650, type: "Shopping Centre", since: "2025-02-01", desc: "Green, open-air shopping park within the Lilayi estate." },
];

const BIZ = [
  ["Fresh Mart", "Groceries"], ["Style Wear", "Clothing & Fashion"], ["HealthPlus Pharmacy", "Pharmacy"], ["Food Corner", "Restaurant"],
  ["Green Life Stores", "Health Foods"], ["Brew Café", "Coffee Shop"], ["FitZone Gym", "Fitness"], ["Tech Solutions", "IT Services"],
  ["Zed Phones", "Mobile Phones"], ["Copper Crafts", "Crafts & Gifts"], ["Kwacha Bureau", "Bureau de Change"], ["Mosi Liquor", "Liquor Store"],
  ["Lusaka Optics", "Optician"], ["Smile Dental", "Dental Clinic"], ["Chilli Grill", "Fast Food"], ["Baby World", "Kids & Baby"],
  ["Shoe Palace", "Footwear"], ["Book Nook", "Books & Stationery"], ["Glam Salon", "Hair & Beauty"], ["Home Decor Hub", "Furniture"],
  ["Pet Paradise", "Pet Supplies"], ["Sports Direct ZM", "Sporting Goods"], ["Quick Print", "Printing"], ["Zambezi Jewellers", "Jewellery"],
  ["Urban Barber", "Barber"], ["Agro Supplies", "Agricultural"], ["Bright Electricals", "Electrical"], ["Cell City", "Mobile Phones"],
  ["Mama's Kitchen", "Restaurant"], ["Fabric House", "Textiles"], ["Toy Kingdom", "Toys"], ["Pizza Hub", "Fast Food"],
];
const FIRST = ["Peter", "Mary", "John", "Grace", "Joseph", "Ruth", "Moses", "Esther", "David", "Chanda", "Mwila", "Bwalya", "Mutale", "Natasha", "Kelvin", "Precious"];
const LAST = ["Banda", "Phiri", "Mwale", "Tembo", "Zulu", "Mulenga", "Daka", "Lungu", "Sakala", "Chola", "Musonda", "Ngoma"];

async function main() {
  console.log("Clearing data…");
  for (const t of ["notification", "auditLog", "queryReply", "query", "changeRequest", "salesReport", "payment", "invoice", "lease", "user", "tenant", "complianceRecord", "complianceType", "ledgerEntry", "notice", "unit", "property", "setting", "counter"] as const) {
    // @ts-expect-error dynamic delegate
    await db[t].deleteMany();
  }

  // SEED_SECURE=1 (for hosted/public deployments): the three demo logins get random
  // strong passwords and every other tenant gets an unusable random password.
  const secure = process.env.SEED_SECURE === "1";
  const strong = () => randomBytes(12).toString("base64url");
  const pw = secure ? { admin: strong(), manager: strong(), tenant: strong(), others: strong() + strong() } : { admin: "Password123!", manager: "Password123!", tenant: "Password123!", others: "Password123!" };
  const [adminHash, managerHash, tenantHash, hash] = await Promise.all([pw.admin, pw.manager, pw.tenant, pw.others].map((p) => bcrypt.hash(p, 10)));
  const admin = await db.user.create({ data: { email: "admin@realtyprojectsales.co.zm", name: "System Administrator", role: "ADMIN", passwordHash: adminHash } });
  const manager = await db.user.create({ data: { email: "manager@realtyprojectsales.co.zm", name: "David Daka", role: "MANAGER", passwordHash: managerHash } });

  const types = await Promise.all(
    [
      ["Property Rates (LCC)", "Local council property rates"],
      ["Fire Safety Certificate", "Fire brigade inspection certificate"],
      ["Health & Hygiene Cert.", "Public health inspection"],
      ["Public Liability Insurance", "Annual public liability cover"],
      ["Electrical Safety Cert.", "Electrical installation inspection"],
      ["Trade Licence (Local Authority)", "Trading licence for common areas"],
      ["Waste Management Contract", "Licensed waste collection contract"],
    ].map(([name, description]) => db.complianceType.create({ data: { name, description } })),
  );

  const now = new Date();
  const periods: string[] = [];
  for (let i = 5; i >= 0; i--) periods.push(periodOf(new Date(now.getFullYear(), now.getMonth() - i, 1)));

  let tenantNo = 240, leaseNo = 140, invNo = 0, rctNo = 0, bizIdx = 0;
  const tenantIds: string[] = [];
  const queryRows: { tenantId: string; propertyId: string }[] = [];

  for (const [pi, P] of PROPERTIES.entries()) {
    console.log(`Seeding ${P.name}…`);
    const prop = await db.property.create({
      data: { name: P.name, location: P.location, type: P.type, description: P.desc, address: `${P.name}, ${P.location}`, managementSince: new Date(P.since) },
    });
    const rows = ["A", "B", "C", "D", "E"];
    const units = [];
    for (let u = 0; u < P.units; u++) {
      const sqm = [30, 36, 45, 50, 60, 80, 120][Math.floor(rand() * 7)];
      units.push(
        await db.unit.create({
          data: { propertyId: prop.id, code: `${rows[Math.floor(u / 10) % rows.length]}${(u % 10) + 1}`, sqm, monthlyRent: Math.round((sqm * P.rentPerSqm) / 1000) * 1000, serviceCharge: Math.round(sqm * 110 / 500) * 500 },
        }),
      );
    }
    // occupancy ~ 86–93%
    const occupiedCount = Math.round(P.units * (0.86 + rand() * 0.07));
    for (let u = 0; u < occupiedCount; u++) {
      const unit = units[u];
      const isDemo = pi === 0 && u === 0;
      const [bn, bt] = isDemo ? ["ABC Electronics", "Electronics & Appliances"] : BIZ[bizIdx++ % BIZ.length];
      const businessName = isDemo || bizIdx <= BIZ.length ? bn : `${bn} ${P.name.split(" ")[0]}`;
      const contact = `${pick(FIRST)} ${pick(LAST)}`;
      const email = isDemo ? "abc@abcretail.co.zm" : `${businessName.toLowerCase().replace(/[^a-z0-9]+/g, ".")}.${tenantNo}@example.co.zm`;
      const start = new Date(now.getFullYear() - (1 + Math.floor(rand() * 2)), Math.floor(rand() * 12), 1);
      const tenant = await db.tenant.create({
        data: {
          accountNo: `TEN-${pad(++tenantNo, 6)}`,
          businessName,
          businessType: bt,
          contactPerson: isDemo ? "Mr. Peter Banda" : contact,
          primaryPhone: `+260 97 ${Math.floor(1000000 + rand() * 8999999)}`,
          altPhone: `+260 96 ${Math.floor(1000000 + rand() * 8999999)}`,
          email,
          since: start,
          user: { create: { email, name: isDemo ? "Peter Banda" : contact, role: "TENANT", passwordHash: isDemo ? tenantHash : hash } },
        },
      });
      tenantIds.push(tenant.id);
      const end = new Date(start.getFullYear() + 3, start.getMonth(), 0);
      // a few leases expiring soon
      const endDate = rand() < 0.08 ? new Date(now.getFullYear(), now.getMonth() + 2, 28) : end < now ? new Date(now.getFullYear() + 1, start.getMonth(), 0) : end;
      const lease = await db.lease.create({
        data: { agreementNo: `LSE-${pad(++leaseNo)}`, tenantId: tenant.id, unitId: unit.id, startDate: start, endDate, monthlyRent: unit.monthlyRent, serviceCharge: unit.serviceCharge },
      });

      // payment behaviour: 0 = always on time, 1 = sometimes late, 2 = in arrears
      const r = rand();
      const behaviour = isDemo ? 0 : r < 0.78 ? 0 : r < 0.9 ? 1 : 2;
      const amount = lease.monthlyRent + lease.serviceCharge;
      for (const [i, period] of periods.entries()) {
        const [y, m] = period.split("-").map(Number);
        const issuedAt = new Date(y, m - 1, 1, 8);
        const dueDate = new Date(y, m - 1, 28, 23, 59, 59);
        if (issuedAt > now) continue;
        invNo++;
        await db.invoice.create({
          data: { number: `INV-${y}-${pad(invNo)}`, tenantId: tenant.id, leaseId: lease.id, period, description: `Rent + Service Charge – Shop ${unit.code}, ${P.name}`, amount, dueDate, issuedAt },
        });
        const last = i === periods.length - 1;
        let pay = true;
        let day = 1 + Math.floor(rand() * 27); // most tenants pay during the month, before the 28th
        if (behaviour === 1 && rand() < 0.4) day = 28 + 3 + Math.floor(rand() * 12);
        if (behaviour === 2 && i >= periods.length - 1 - Math.floor(rand() * 3)) pay = false;
        const paidAt = new Date(y, m - 1, day, 11);
        if (last && (paidAt > now || rand() < 0.15)) pay = false; // current month: not everyone has paid yet
        if (!pay || paidAt > now) continue;
        rand(); // was a random payment method; kept so the rest of the demo data stays the same
        await db.payment.create({
          data: {
            receiptNo: `RCT-${paidAt.getFullYear()}-${pad(++rctNo)}`,
            tenantId: tenant.id,
            amount,
            method: "BANK_TRANSFER", // card and mobile money aren't offered until a payment provider is connected
            channel: "ONLINE",
            reference: `Rent – ${period}`,
            status: "COMPLETED",
            createdAt: paidAt,
            paidAt,
          },
        });
      }
      if (isDemo) {
        for (const [i, p] of periods.slice(-3).entries()) await db.salesReport.create({ data: { tenantId: tenant.id, period: p, amount: 320000 + i * 30000 } });
      }
      if (rand() < 0.2 || isDemo) queryRows.push({ tenantId: tenant.id, propertyId: prop.id });
    }

    // some ended leases (turnover)
    if (occupiedCount < P.units && rand() < 0.8) {
      const unit = units[occupiedCount];
      const t = await db.tenant.create({ data: { accountNo: `TEN-${pad(++tenantNo, 6)}`, businessName: `Former Tenant ${tenantNo}`, email: `former${tenantNo}@example.co.zm`, status: "INACTIVE", since: new Date(now.getFullYear() - 3, 0, 1) } });
      await db.lease.create({ data: { agreementNo: `LSE-${pad(++leaseNo)}`, tenantId: t.id, unitId: unit.id, startDate: new Date(now.getFullYear() - 3, 0, 1), endDate: new Date(now.getFullYear(), now.getMonth() - 2, 28), monthlyRent: unit.monthlyRent, serviceCharge: unit.serviceCharge, status: "TERMINATED" } });
    }

    // compliance
    for (const [ti, t] of types.entries()) {
      if (ti > 4 && rand() < 0.5) continue;
      const roll = rand();
      const status = roll < 0.72 ? "COMPLIANT" : roll < 0.9 ? "PENDING" : "NOT_COMPLIANT";
      const due = status === "NOT_COMPLIANT" ? new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 2)) : new Date(now.getFullYear() + (status === "COMPLIANT" ? 1 : 0), now.getMonth() + Math.floor(rand() * 6), 15 + Math.floor(rand() * 10));
      await db.complianceRecord.create({ data: { propertyId: prop.id, complianceTypeId: t.id, status, dueDate: due } });
    }

    // ledger (other income & expenses) for each period
    for (const period of periods) {
      const scale = P.units / 40;
      await db.ledgerEntry.createMany({
        data: [
          { propertyId: prop.id, period, kind: "INCOME", category: "Other Income (advertising, utilities recovery)", description: "Advertising & utilities recovery", amount: Math.round(60000 * scale) },
          { propertyId: prop.id, period, kind: "EXPENSE", category: "Operating Costs (cleaning, security, utilities)", description: "Cleaning, security & utilities", amount: Math.round(180000 * scale) },
          { propertyId: prop.id, period, kind: "EXPENSE", category: "Maintenance and Repairs", description: "General maintenance", amount: Math.round(60000 * scale) },
          { propertyId: prop.id, period, kind: "EXPENSE", category: "Statutory Charges and Licences", description: "Rates & licences", amount: Math.round(40000 * scale) },
        ],
      });
    }
  }

  // Allocate payments FIFO (same logic as the app)
  console.log("Allocating payments…");
  const { reallocate } = await import("../src/lib/billing");
  for (const id of tenantIds) {
    // retry on dropped connections (long seeds against a remote database)
    for (let attempt = 1; ; attempt++) {
      try { await reallocate(id); break; } catch (e) {
        if (attempt >= 4) throw e;
        await new Promise((r) => setTimeout(r, 2000 * attempt));
      }
    }
  }

  // Queries
  const SUBJECTS: [string, string, string][] = [
    ["Maintenance", "Air conditioning not working in shop", "HIGH"],
    ["Maintenance", "Water leak near the storeroom", "MEDIUM"],
    ["Signage / Branding", "Request for additional signage approval", "LOW"],
    ["Lease", "Lease renewal inquiry", "LOW"],
    ["Maintenance", "Lighting issue in common area", "MEDIUM"],
    ["Billing", "Clarification on service charge", "MEDIUM"],
    ["Security", "Security guard absent at night", "HIGH"],
  ];
  let qn = 240;
  for (const [i, q] of queryRows.entries()) {
    const [type, subject, priority] = SUBJECTS[i % SUBJECTS.length];
    const created = new Date(now.getTime() - (i % 25) * 864e5 - 3600e3);
    const status = i % 3 === 0 ? "RESOLVED" : i % 3 === 1 ? "IN_PROGRESS" : "OPEN";
    const qq = await db.query.create({
      data: { ref: `QRY-${pad(++qn)}`, tenantId: q.tenantId, propertyId: q.propertyId, type, subject, message: `${subject}. Please assist as soon as possible.`, priority, status, createdAt: created },
    });
    if (status !== "OPEN") {
      await db.queryReply.create({ data: { queryId: qq.id, authorId: manager.id, message: status === "RESOLVED" ? "The issue has been fixed by our maintenance team. Thank you for your patience." : "Thank you. A technician has been scheduled to attend to this.", createdAt: new Date(created.getTime() + 864e5) } });
    }
  }

  // Notices
  const props = await db.property.findMany();
  const riverside = props.find((p) => p.name === "Riverside Mall")!;
  const mon = now.toLocaleString("en-GB", { month: "long" });
  const notices = [
    { title: "Rent Due Reminder", type: "Rent", message: `Rent for ${mon} ${now.getFullYear()} is due by the 28th. Pay conveniently via the tenant portal.`, propertyId: null, days: 2 },
    { title: "Planned Maintenance", type: "Maintenance", message: "Water system maintenance will take place this Saturday from 09:00 to 14:00. Please store water in advance.", propertyId: riverside.id, days: 4 },
    { title: "Holiday Trading Hours", type: "General", message: "Updated trading hours for the festive period are now available. All shops may trade 08:00–21:00.", propertyId: null, days: 7 },
    { title: "Fire Drill – Riverside Mall", type: "Safety", message: "A fire evacuation drill will be conducted next Wednesday at 10:00. Please follow marshal instructions.", propertyId: riverside.id, days: 5 },
    { title: "Parking Area Maintenance", type: "Maintenance", message: "Parking bays C1–C20 closed for resurfacing.", propertyId: props.find((p) => p.name === "Maple Centre")!.id, days: 40, expired: true },
  ];
  let nn = 13;
  for (const n of notices) {
    const pub = new Date(now.getTime() - n.days * 864e5);
    await db.notice.create({
      data: { number: `NP-${pad(++nn, 3)}`, title: n.title, type: n.type, message: n.message, propertyId: n.propertyId, publishedAt: pub, expiresAt: n.expired ? new Date(now.getTime() - 10 * 864e5) : new Date(now.getTime() + 30 * 864e5), createdById: manager.id },
    });
  }

  // A pending change request & pending bank transfer
  const abc = await db.tenant.findFirstOrThrow({ where: { businessName: "ABC Electronics" } });
  const style = await db.tenant.findFirst({ where: { businessName: "Style Wear" } });
  if (style) {
    await db.changeRequest.create({ data: { tenantId: style.id, field: "businessName", oldValue: "Style Wear", newValue: "Style Wear Boutique", reason: "Rebranding" } });
    await db.payment.create({ data: { tenantId: style.id, amount: 24000, method: "BANK_TRANSFER", reference: "Rent – arrears", status: "PENDING", notes: "Tenant reports transfer made. Bank ref: ZNC88213" } });
  }
  await db.notification.create({ data: { userId: (await db.user.findFirstOrThrow({ where: { tenantId: abc.id } })).id, title: "Welcome to your tenant portal", body: "View your account, download statements and pay rent online.", link: "/tenant" } });

  // counters so new refs continue the sequences
  const y = now.getFullYear();
  await db.counter.createMany({
    data: [
      { name: "tenant", value: tenantNo }, { name: "lease", value: leaseNo }, { name: `invoice-${y}`, value: invNo }, { name: `receipt-${y}`, value: rctNo },
      { name: "query", value: qn }, { name: "notice", value: nn },
    ],
  });

  console.log(`\nDone. ${tenantIds.length} tenants, ${invNo} invoices, ${rctNo} payments.`);
  if (secure) {
    console.log("Logins (save these now, they are not stored anywhere else):");
    console.log(`  Admin:   ${admin.email}  /  ${pw.admin}`);
    console.log(`  Manager: ${manager.email}  /  ${pw.manager}`);
    console.log(`  Tenant:  abc@abcretail.co.zm  /  ${pw.tenant}  (ABC Electronics)`);
  } else {
    console.log("Logins (password for all: Password123!)");
    console.log(`  Admin:   ${admin.email}`);
    console.log(`  Manager: ${manager.email}`);
    console.log("  Tenant:  abc@abcretail.co.zm  (ABC Electronics)");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
