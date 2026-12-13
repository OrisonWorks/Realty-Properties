export function HouseMark({ className = "h-10 w-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 52" className={className} aria-hidden>
      <path d="M2 28 40 2l38 26h-9v22H11V28z" fill="#9b1c24" />
      <rect x="56" y="6" width="8" height="12" fill="#9b1c24" />
      <g fill="#fff">
        <rect x="33" y="30" width="6" height="6" />
        <rect x="41" y="30" width="6" height="6" />
        <rect x="33" y="38" width="6" height="12" />
        <rect x="41" y="38" width="6" height="12" />
      </g>
    </svg>
  );
}

export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const t = size === "lg" ? "text-3xl md:text-4xl" : size === "sm" ? "text-[13px]" : "text-xl md:text-2xl";
  const m = size === "lg" ? "h-12 w-16" : size === "sm" ? "h-4 w-6" : "h-8 w-12";
  return (
    <div className="flex flex-col items-center leading-none whitespace-nowrap select-none">
      <div className={`flex items-end ${size === "sm" ? "gap-1" : "gap-2"}`}>
        <span className={`${t} font-serif font-bold tracking-tight text-brand`} style={{ fontStretch: "condensed" }}>
          REALTY
        </span>
        <HouseMark className={m} />
        <span className={`${t} font-serif font-bold tracking-tight text-brand`}>PROJECT SALES</span>
      </div>
      {size !== "sm" && (
        <span className="mt-1 text-[8px] tracking-[0.35em] text-accent md:text-[9px]">RELIABLE PROPERTY PROFESSIONALS</span>
      )}
    </div>
  );
}

/** The red/white swoosh used at the bottom of sidebars and footers. */
export function Swoosh({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 70" preserveAspectRatio="none" className={className} aria-hidden>
      <path d="M0 70 C60 20 140 5 220 10 L220 0 C130 -4 50 15 0 50 Z" fill="#c8102e" />
      <path d="M0 70 C70 30 150 18 220 22 L220 12 C140 8 60 25 0 62 Z" fill="#fff" />
    </svg>
  );
}
