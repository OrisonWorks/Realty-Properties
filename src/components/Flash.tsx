"use client";

import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { CheckCircle2, AlertTriangle, X } from "lucide-react";

/** Shows ?ok= / ?error= messages set by server-action redirects. */
export function Flash() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const ok = sp.get("ok");
  const error = sp.get("error");
  if (!ok && !error) return null;
  const dismiss = () => {
    const p = new URLSearchParams(sp.toString());
    p.delete("ok");
    p.delete("error");
    router.replace(`${pathname}${p.size ? `?${p}` : ""}`, { scroll: false });
  };
  return (
    <div className={`mb-4 flex items-start gap-3 rounded-lg px-4 py-3 text-sm ring-1 ${error ? "bg-accent-light text-accent ring-red-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200"}`}>
      {error ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
      <span className="flex-1">{error ?? ok}</span>
      <button onClick={dismiss} aria-label="Dismiss">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
