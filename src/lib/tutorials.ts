import manifest from "./tutorials.json";

/**
 * Tutorial videos recorded by training/record.mjs. The MP4s live in public/tutorials/ and
 * tutorials.json is a copy of training/videos/index.json (see training/README.md).
 */
export type Tutorial = { code: string; title: string; summary: string; role: string; file: string; seconds: number };
export type TutorialGroup = { key: string; title: string; blurb: string; items: Tutorial[] };

const all = Object.values(manifest as Record<string, Tutorial>).sort((a, b) => a.code.localeCompare(b.code));
const byRole = (r: string) => all.filter((t) => t.role === r);

export const tutorialSrc = (t: Tutorial) => `/tutorials/${t.file}`;

export function tutorialsFor(role: "TENANT" | "MANAGER" | "ADMIN"): TutorialGroup[] {
  const groups: TutorialGroup[] = [{ key: "everyone", title: "Getting started", blurb: "Signing in and finding your way around.", items: byRole("everyone") }];
  if (role === "TENANT") {
    groups.push({ key: "tenant", title: "Using the tenant portal", blurb: "Your shops, balance, payments, notices and queries.", items: byRole("tenant") });
  } else {
    groups.push({ key: "manager", title: "Property management", blurb: "Properties, tenants, accounts, notices and approvals.", items: byRole("manager") });
    if (role === "ADMIN") groups.push({ key: "admin", title: "System administration", blurb: "Settings, users, automation and data exports.", items: byRole("admin") });
    groups.push({ key: "tenant", title: "What tenants see", blurb: "The tenant portal, to help tenants who call the office.", items: byRole("tenant") });
  }
  return groups.filter((g) => g.items.length);
}
