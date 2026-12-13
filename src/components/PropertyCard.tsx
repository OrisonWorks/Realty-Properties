import Link from "next/link";
import { MapPin, Store, Users, ArrowRight, Building2 } from "lucide-react";
import { fileUrl } from "@/lib/storage";
import { StatusBadge } from "./ui";

type P = { id: string; name: string; location: string; imagePath: string | null; unitCount: number; tenants: number; status: string; occupancy: number };

export function PropertyThumb({ name, imagePath, className = "" }: { name: string; imagePath: string | null; className?: string }) {
  const url = fileUrl(imagePath);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} className={`object-cover ${className}`} />
  ) : (
    <div className={`relative grid place-items-center overflow-hidden bg-gradient-to-br from-sky-200 to-brand/70 ${className}`}>
      <Building2 className="h-12 w-12 text-white/90" />
      <span className="absolute bottom-2 left-2 rounded bg-surface/85 px-1.5 py-0.5 text-[10px] font-bold text-brand">{name}</span>
    </div>
  );
}

export function PropertyCard({ p }: { p: P }) {
  return (
    <div className="card flex min-w-[280px] gap-3 overflow-hidden p-2">
      <PropertyThumb name={p.name} imagePath={p.imagePath} className="h-28 w-32 shrink-0 rounded-lg" />
      <div className="flex min-w-0 flex-1 flex-col py-1 pr-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate font-bold text-brand">{p.name}</h3>
          <StatusBadge status={p.status} />
        </div>
        <div className="mt-1 space-y-0.5 text-xs text-ink/80">
          <div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-brand" /> {p.location}</div>
          <div className="flex items-center gap-1.5"><Store className="h-3.5 w-3.5 text-brand" /> {p.unitCount} Shops/Units · {p.occupancy.toFixed(0)}% let</div>
          <div className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-brand" /> {p.tenants} Tenants</div>
        </div>
        <Link href={`/manager/properties/${p.id}`} className="btn-outline btn-sm mt-auto self-start">View Property <ArrowRight className="h-3 w-3" /></Link>
      </div>
    </div>
  );
}
