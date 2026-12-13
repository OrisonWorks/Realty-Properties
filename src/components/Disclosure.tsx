"use client";

import { useState, type ReactNode } from "react";
import { Pencil, X } from "lucide-react";

/** A button that reveals an inline form. */
export function Disclosure({ label, children, className = "btn-outline btn-sm mt-3", icon = true }: { label: string; children: ReactNode; className?: string; icon?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} className={className}>
        {open ? <X className="h-3.5 w-3.5" /> : icon && <Pencil className="h-3.5 w-3.5" />} {open ? "Cancel" : label}
      </button>
      {open && children}
    </div>
  );
}
