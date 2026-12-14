import { requireStaff } from "@/lib/auth";
import { tutorialsFor } from "@/lib/tutorials";
import { TutorialsView } from "@/components/TutorialsView";

export const metadata = { title: "Help & Tutorials" };

export default async function ManagerHelpPage() {
  const user = await requireStaff();
  return <TutorialsView groups={tutorialsFor(user.role === "ADMIN" ? "ADMIN" : "MANAGER")} />;
}
