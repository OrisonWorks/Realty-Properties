"use client";

import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LineChart, Line, PieChart, Pie, Cell,
} from "recharts";

// Series colours are CSS variables (globals.css) with validated light & dark values.
import { SERIES } from "@/lib/chart-colors";
const AXIS = { fontSize: 11, fill: "var(--color-muted)" };
const GRID = "var(--color-line)";
const k = (n: number) => (Math.abs(n) >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`);
const money = (n: number) => `ZMW ${Number(n).toLocaleString("en-ZM", { maximumFractionDigits: 0 })}`;

const tooltipStyle = { borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-surface)", color: "var(--color-ink)", fontSize: 12, boxShadow: "0 4px 12px rgba(0,0,0,.08)" };

/** Billed vs collected per month (grouped bars). */
export function BilledCollectedChart({ data, height = 220 }: { data: { label: string; billed: number; collected: number }[]; height?: number }) {
  return (
    <div role="img" aria-label="Rentals billed versus collected by month" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 480, height: 200 }}>
        <BarChart data={data} barGap={2} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={k} tick={AXIS} axisLine={false} tickLine={false} width={44} />
          <Tooltip formatter={(v) => money(Number(v))} contentStyle={tooltipStyle} cursor={{ fill: "var(--color-brand-light)", fillOpacity: 0.5 }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--color-ink)" }} />
          <Bar isAnimationActive={false} dataKey="billed" name="Billed" fill={SERIES.billed} radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Bar isAnimationActive={false} dataKey="collected" name="Collected" fill={SERIES.collected} radius={[4, 4, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Collection & on-time rates (%) per month â€” one % axis, two lines. */
export function RatesChart({ data, height = 220 }: { data: { label: string; collection: number; onTime: number }[]; height?: number }) {
  return (
    <div role="img" aria-label="Collection rate and on-time collection rate by month" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 480, height: 200 }}>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={AXIS} axisLine={false} tickLine={false} width={40} />
          <Tooltip formatter={(v) => `${Number(v).toFixed(1)}%`} contentStyle={tooltipStyle} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--color-ink)" }} />
          <Line isAnimationActive={false} type="monotone" dataKey="collection" name="Overall Collection Rate" stroke={SERIES.billed} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--color-surface)" }} />
          <Line isAnimationActive={false} type="monotone" dataKey="onTime" name="On-Time Collection Rate" stroke={SERIES.collected} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--color-surface)" }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Collected vs outstanding donut with the collected % in the centre. */
export function CollectionDonut({ collected, outstanding, size = 150 }: { collected: number; outstanding: number; size?: number }) {
  const total = collected + outstanding;
  const pctVal = total ? (collected / total) * 100 : 0;
  const data = [
    { name: "Collected", value: collected, color: SERIES.collected },
    { name: "Outstanding", value: outstanding, color: SERIES.outstanding },
  ];
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${pctVal.toFixed(1)}% collected`}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 480, height: 200 }}>
        <PieChart>
          <Pie isAnimationActive={false} data={total ? data : [{ name: "None", value: 1, color: "var(--color-line)" }]} dataKey="value" innerRadius="68%" outerRadius="100%" stroke="var(--color-surface)" strokeWidth={2} startAngle={90} endAngle={-270}>
            {(total ? data : [{ color: "var(--color-line)" }]).map((d, i) => <Cell key={i} fill={d.color} />)}
          </Pie>
          {total > 0 && <Tooltip formatter={(v) => money(Number(v))} contentStyle={tooltipStyle} />}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-xl font-bold text-ink">{pctVal.toFixed(1)}%</div>
          <div className="text-[11px] text-muted">Collected</div>
        </div>
      </div>
    </div>
  );
}

/** Single-series vertical bars (e.g. ageing buckets). */
export function SimpleBars({ data, height = 200, color = SERIES.billed, valueFormat = "money" }: { data: { label: string; value: number }[]; height?: number; color?: string; valueFormat?: "money" | "pct" | "count" }) {
  const fmt = (v: number) => (valueFormat === "money" ? money(v) : valueFormat === "pct" ? `${v.toFixed(1)}%` : String(v));
  return (
    <div style={{ height }} role="img" aria-label={data.map((d) => `${d.label}: ${fmt(d.value)}`).join(", ")}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 480, height: 200 }}>
        <BarChart data={data} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} interval={0} />
          <YAxis tickFormatter={valueFormat === "money" ? k : undefined} tick={AXIS} axisLine={false} tickLine={false} width={44} />
          <Tooltip formatter={(v) => fmt(Number(v))} contentStyle={tooltipStyle} cursor={{ fill: "var(--color-brand-light)", fillOpacity: 0.5 }} />
          <Bar isAnimationActive={false} dataKey="value" name="Amount" fill={color} radius={[4, 4, 0, 0]} maxBarSize={40} label={{ position: "top", fontSize: 11, fill: "var(--color-ink)", formatter: (v: unknown) => (valueFormat === "money" ? k(Number(v)) : fmt(Number(v))) }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal percentage bars (e.g. occupancy by property). Plain HTML for crisp labels. */
export function PercentBars({ rows }: { rows: { label: string; value: number }[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[110px_1fr_48px] items-center gap-2 text-xs" title={`${r.label}: ${r.value.toFixed(1)}%`}>
          <span className="truncate text-ink">{r.label}</span>
          <span className="h-3 overflow-hidden rounded-full bg-slate-100">
            <span className="block h-full rounded-full" style={{ width: `${Math.min(100, r.value)}%`, background: SERIES.collected }} />
          </span>
          <span className="text-right font-semibold text-ink">{r.value.toFixed(1)}%</span>
        </li>
      ))}
    </ul>
  );
}
