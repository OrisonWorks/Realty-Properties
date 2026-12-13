// Shared read helpers for pages.
import { db } from "./db";
import { overdueAmount } from "./billing";

export async function tenantLeases(tenantId: string, activeOnly = true) {
  return db.lease.findMany({
    where: { tenantId, ...(activeOnly ? { status: "ACTIVE" } : {}) },
    include: { unit: { include: { property: true } } },
    orderBy: { startDate: "asc" },
  });
}

/** Active, unexpired notices relevant to a tenant (their properties or company-wide). */
export async function noticesForTenant(tenantId: string, take?: number) {
  const leases = await tenantLeases(tenantId);
  const propertyIds = [...new Set(leases.map((l) => l.unit.propertyId))];
  const inArrears = (await overdueAmount(tenantId)) > 0;
  const now = new Date();
  return db.notice.findMany({
    where: {
      status: "ACTIVE",
      publishedAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gte: now } }],
      AND: [
        { OR: [{ propertyId: null }, { propertyId: { in: propertyIds } }] },
        { OR: [{ audience: "ALL_TENANTS" }, ...(inArrears ? [{ audience: "IN_ARREARS" }] : [])] },
      ],
    },
    include: { property: true },
    orderBy: { publishedAt: "desc" },
    take,
  });
}

export function noticeStatus(n: { status: string; expiresAt: Date | null }) {
  if (n.status === "ARCHIVED") return "ARCHIVED";
  if (n.expiresAt && n.expiresAt < new Date()) return "EXPIRED";
  return "ACTIVE";
}

/** Property-level occupancy & tenant counts. */
export async function propertySummaries() {
  const props = await db.property.findMany({
    orderBy: { name: "asc" },
    include: { units: { include: { leases: { where: { status: "ACTIVE" }, select: { tenantId: true } } } } },
  });
  return props.map((p) => {
    const occupied = p.units.filter((u) => u.leases.length > 0).length;
    const tenants = new Set(p.units.flatMap((u) => u.leases.map((l) => l.tenantId))).size;
    const area = p.units.reduce((s, u) => s + u.sqm, 0);
    return {
      ...p,
      unitCount: p.units.length,
      occupied,
      vacant: p.units.length - occupied,
      tenants,
      area,
      occupancy: p.units.length ? (occupied / p.units.length) * 100 : 0,
    };
  });
}

export async function unreadCount(userId: string) {
  return db.notification.count({ where: { userId, read: false } });
}
