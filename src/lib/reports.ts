import { db } from "./db";
import { balancesByTenant, collectionStats } from "./billing";
import { propertySummaries } from "./queries";
import { fmtDate, fmtPeriod, label, zmw } from "./format";
import { propertyStatement } from "./property-finance";

export type Report = { title: string; subtitle: string; columns: { header: string; width: number; align?: "left" | "right" }[]; rows: string[][]; summary?: [string, string][] };

export const REPORTS: Record<string, { name: string; description: string }> = {
  collections: { name: "Rental Collection Report", description: "Rentals billed, collected and outstanding (all properties)" },
  arrears: { name: "Arrears Report", description: "Tenants with outstanding balances" },
  turnover: { name: "Tenant Turnover Report", description: "Tenant exits, new leases and turnover rate (12 months)" },
  occupancy: { name: "Occupancy Report", description: "Occupancy rates by property and overall" },
  compliance: { name: "Compliance Report", description: "Statutory compliance status and expiry dates" },
  performance: { name: "Property Performance Report", description: "Financial and operational summary by property" },
  tenants: { name: "Tenant Register", description: "All tenants with shops, rent and balances" },
};

export async function turnoverStats() {
  const since = new Date(Date.now() - 365 * 864e5);
  const [exits, newLeases, tenants] = await Promise.all([
    db.lease.findMany({ where: { status: { in: ["TERMINATED", "EXPIRED"] }, endDate: { gte: since, lte: new Date() } }, include: { tenant: true, unit: { include: { property: true } } } }),
    db.lease.findMany({ where: { startDate: { gte: since } }, include: { tenant: true, unit: { include: { property: true } } } }),
    db.tenant.count({ where: { leases: { some: { status: "ACTIVE" } } } }),
  ]);
  return { exits, newLeases, tenants, rate: tenants ? (exits.length / tenants) * 100 : 0 };
}

export async function buildReport(type: string, period: string): Promise<Report | null> {
  switch (type) {
    case "collections": {
      const props = await propertySummaries();
      const rows = await Promise.all(props.map(async (p) => ({ p, s: await collectionStats({ propertyId: p.id, period }) })));
      const t = await collectionStats({ period });
      return {
        title: "RENTAL COLLECTION REPORT",
        subtitle: `Period: ${fmtPeriod(period)}`,
        columns: [{ header: "Property", width: 140 }, { header: "Billed", width: 90, align: "right" }, { header: "Collected", width: 90, align: "right" }, { header: "Outstanding", width: 90, align: "right" }, { header: "Rate", width: 89, align: "right" }],
        rows: [...rows.map(({ p, s }) => [p.name, zmw(s.billed, false), zmw(s.collected, false), zmw(s.outstanding, false), `${s.collectionRate.toFixed(1)}%`]), ["TOTAL", zmw(t.billed, false), zmw(t.collected, false), zmw(t.outstanding, false), `${t.collectionRate.toFixed(1)}%`]],
        summary: [["On-time rate", `${t.onTimeRate.toFixed(1)}%`], ["Avg. collection", `${t.avgCollectionDays} days`]],
      };
    }
    case "arrears":
    case "tenants": {
      const [tenants, bal] = await Promise.all([
        db.tenant.findMany({ include: { leases: { where: { status: "ACTIVE" }, include: { unit: { include: { property: true } } } } }, orderBy: { businessName: "asc" } }),
        balancesByTenant(),
      ]);
      const list = tenants.map((t) => ({ t, b: bal.get(t.id) ?? 0 })).filter((x) => type === "tenants" || x.b > 0).sort((a, b) => (type === "arrears" ? b.b - a.b : 0));
      return {
        title: type === "arrears" ? "ARREARS REPORT" : "TENANT REGISTER",
        subtitle: `As at ${fmtDate(new Date())}`,
        columns: [{ header: "Account", width: 65 }, { header: "Tenant", width: 110 }, { header: "Property / Shop", width: 120 }, { header: "Monthly", width: 65, align: "right" }, { header: "Balance", width: 70, align: "right" }, { header: "Phone", width: 69 }],
        rows: list.map(({ t, b }) => [
          t.accountNo,
          t.businessName,
          t.leases.map((l) => `${l.unit.property.name} ${l.unit.code}`).join(", ") || "—",
          zmw(t.leases.reduce((s, l) => s + l.monthlyRent + l.serviceCharge, 0), false),
          zmw(b, false),
          t.primaryPhone,
        ]),
        summary: [["Tenants", String(list.length)], ["Total balance", zmw(list.reduce((s, x) => s + x.b, 0))]],
      };
    }
    case "turnover": {
      const t = await turnoverStats();
      return {
        title: "TENANT TURNOVER REPORT",
        subtitle: "Last 12 months",
        columns: [{ header: "Event", width: 70 }, { header: "Tenant", width: 140 }, { header: "Property / Shop", width: 140 }, { header: "Date", width: 149 }],
        rows: [
          ...t.newLeases.map((l) => ["New lease", l.tenant.businessName, `${l.unit.property.name} ${l.unit.code}`, fmtDate(l.startDate)]),
          ...t.exits.map((l) => ["Exit", l.tenant.businessName, `${l.unit.property.name} ${l.unit.code}`, fmtDate(l.endDate)]),
        ],
        summary: [["New leases", String(t.newLeases.length)], ["Exits", String(t.exits.length)], ["Turnover rate", `${t.rate.toFixed(1)}%`]],
      };
    }
    case "occupancy": {
      const props = await propertySummaries();
      const units = props.reduce((s, p) => s + p.unitCount, 0);
      const occ = props.reduce((s, p) => s + p.occupied, 0);
      return {
        title: "OCCUPANCY REPORT",
        subtitle: `As at ${fmtDate(new Date())}`,
        columns: [{ header: "Property", width: 150 }, { header: "Location", width: 90 }, { header: "Units", width: 60, align: "right" }, { header: "Occupied", width: 65, align: "right" }, { header: "Vacant", width: 60, align: "right" }, { header: "Occupancy", width: 74, align: "right" }],
        rows: props.map((p) => [p.name, p.location, String(p.unitCount), String(p.occupied), String(p.vacant), `${p.occupancy.toFixed(1)}%`]),
        summary: [["Overall occupancy", `${units ? ((occ / units) * 100).toFixed(1) : 0}%`]],
      };
    }
    case "compliance": {
      const recs = await db.complianceRecord.findMany({ include: { property: true, complianceType: true }, orderBy: { dueDate: "asc" } });
      return {
        title: "COMPLIANCE REPORT",
        subtitle: `As at ${fmtDate(new Date())}`,
        columns: [{ header: "Requirement", width: 150 }, { header: "Property", width: 120 }, { header: "Status", width: 90 }, { header: "Due Date", width: 80 }, { header: "Proof", width: 59 }],
        rows: recs.map((r) => [r.complianceType.name, r.property.name, label(r.status), fmtDate(r.dueDate), r.certificatePath ? "Uploaded" : "—"]),
        summary: [["Compliant", String(recs.filter((r) => r.status === "COMPLIANT").length)], ["Pending", String(recs.filter((r) => r.status === "PENDING").length)], ["Not compliant", String(recs.filter((r) => r.status === "NOT_COMPLIANT").length)]],
      };
    }
    case "performance": {
      const props = await propertySummaries();
      const rows = await Promise.all(props.map(async (p) => ({ p, s: await collectionStats({ propertyId: p.id, period }), st: await propertyStatement(p.id, period) })));
      return {
        title: "PROPERTY PERFORMANCE REPORT",
        subtitle: `Period: ${fmtPeriod(period)}`,
        columns: [{ header: "Property", width: 110 }, { header: "Occupancy", width: 60, align: "right" }, { header: "Income", width: 85, align: "right" }, { header: "Expenses", width: 80, align: "right" }, { header: "Net", width: 85, align: "right" }, { header: "Collection", width: 79, align: "right" }],
        rows: rows.map(({ p, s, st }) => [p.name, `${p.occupancy.toFixed(1)}%`, zmw(st.totalIncome, false), zmw(st.totalExpenses, false), zmw(st.net, false), `${s.collectionRate.toFixed(1)}%`]),
      };
    }
  }
  return null;
}
