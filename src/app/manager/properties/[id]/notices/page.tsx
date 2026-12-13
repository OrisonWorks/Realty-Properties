import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { NoticesQueriesView } from "@/components/NoticesQueriesView";

export const metadata = { title: "Notices and Queries" };

export default async function PropertyNotices({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireStaff();
  const { id } = await params;
  const p = await db.property.findUniqueOrThrow({ where: { id } });
  return (
    <>
      <PageHeader
        title={`Notices and Queries – ${p.name}`}
        subtitle="Manage notices, tenant queries and communications for this property."
        crumbs={[{ href: "/manager/properties", label: "Properties" }, { href: `/manager/properties/${id}`, label: p.name }, { label: "Notices and Queries" }]}
      />
      <NoticesQueriesView propertyId={id} sp={await searchParams} basePath={`/manager/properties/${id}/notices`} />
    </>
  );
}
