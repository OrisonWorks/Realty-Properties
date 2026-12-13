"use client";

import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";

/** Trigger button + modal dialog. Closes on backdrop click, Escape or form submit navigation. */
export function Modal({ label, title, children, className = "btn-outline btn-sm", wide = false }: { label: ReactNode; title: string; children: ReactNode; className?: string; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>{label}</button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div role="dialog" aria-modal aria-label={title} className={`card max-h-[90vh] w-full overflow-y-auto text-left ${wide ? "max-w-3xl" : "max-w-lg"}`}>
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <h3 className="h-section">{title}</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="text-muted hover:text-ink"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-5" onSubmit={() => setTimeout(() => setOpen(false), 50)}>{children}</div>
          </div>
        </div>
      )}
    </>
  );
}
