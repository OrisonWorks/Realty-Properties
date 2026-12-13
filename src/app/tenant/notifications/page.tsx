import { requireTenant } from "@/lib/auth";
import { NotificationsList } from "@/components/NotificationsList";

export const metadata = { title: "Notifications" };

export default async function Page() {
  const { user } = await requireTenant();
  return <NotificationsList userId={user.id} back="/tenant/notifications" />;
}
