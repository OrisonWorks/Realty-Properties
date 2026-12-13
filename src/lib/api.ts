import "server-only";
import { getCurrentUser } from "./auth";

export async function apiUser() {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: new Response("Unauthorized", { status: 401 }) } as const;
  return { user, error: null } as const;
}

export const isStaff = (role: string) => role === "MANAGER" || role === "ADMIN";

/** May this user access this tenant's records? */
export function canAccessTenant(user: { role: string; tenantId: string | null }, tenantId: string) {
  return isStaff(user.role) || user.tenantId === tenantId;
}

export function pdfResponse(buf: Buffer, filename: string, inline = false) {
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export function csvResponse(rows: (string | number)[][], filename: string) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
  return new Response(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
  });
}
