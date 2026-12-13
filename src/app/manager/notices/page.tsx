import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { NoticesQueriesView } from "@/components/NoticesQueriesView";

export const metadata = { title: "Notices and Queries" };

export default async function NoticesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireStaff();
  return (
    <>
      <PageHeader title="Notices and Queries" subtitle="Manage all property notices, tenant queries and communications in one place." />
      <NoticesQueriesView sp={await searchParams} basePath="/manager/notices" />
    </>
  );
}
