import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { PropertyTabs } from "./PropertyTabs";

export default async function PropertyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const p = await db.property.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!p) notFound();
  return (
    <>
      <PropertyTabs id={p.id} name={p.name} />
      {children}
    </>
  );
}
