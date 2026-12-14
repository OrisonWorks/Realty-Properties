import { requireTenant } from "@/lib/auth";
import { tutorialsFor } from "@/lib/tutorials";
import { TutorialsView } from "@/components/TutorialsView";

export const metadata = { title: "Help & Tutorials" };

export default async function TenantHelpPage() {
  await requireTenant();
  return <TutorialsView groups={tutorialsFor("TENANT")} />;
}
