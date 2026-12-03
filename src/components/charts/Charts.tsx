"use client";
import clsx from "clsx";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Line, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { formatMinutes, shortDate } from "@/lib/format";

const AXIS = { fontSize: 11, fill: "var(--muted)" };
const tick = (d: string) => shortDate(d);

function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-md border border-border bg-surface px-2.5 py-2 text-xs shadow-lg">
      <div className="mb-1 font-semibold">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2">
          {r.color && <span className="size-2 rounded-sm" style={{ background: r.color }} />}
          <span className="text-muted">{r.label}</span>
          <span className="ml-auto pl-3 font-semibold tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; kind?: "line" | "area" }[] }) {
  return (
    <div className="flex items-center gap-4 text-xs text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className={clsx(i.kind === "line" ? "h-0.5 w-3.5" : "size-2.5 rounded-sm")} style={{ background: i.color }} />{i.label}
        </span>
      ))}
    </div>
  );
}

/** Burn-up: cumulative completed (area) vs cumulative scope added (line). */
export function BurnupChart({ data, height = 260 }: { data: { date: string; added: number | null; completed: number | null }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="date" tickFormatter={tick} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ stroke: "var(--border-strong)" }} content={({ active, payload, label }) => active && payload?.length ? (
          <TooltipBox title={shortDate(String(label))} rows={[
            { label: "Added", value: String(payload.find((p) => p.dataKey === "added")?.value ?? "—"), color: "var(--series-2)" },
            { label: "Completed", value: String(payload.find((p) => p.dataKey === "completed")?.value ?? "—"), color: "var(--series-1)" },
          ]} />
        ) : null} />
        <Area type="monotone" dataKey="completed" stroke="var(--series-1)" strokeWidth={2} fill="var(--series-1)" fillOpacity={0.18} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} />
        <Line type="monotone" dataKey="added" stroke="var(--series-2)" strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Completed-task trajectory with a dashed deadline marker. */
export function ProgressChart({ data, deadline, height = 220 }: { data: { date: string; completed: number | null }[]; deadline: string | null; height?: number }) {
  const hasDeadline = deadline && data.some((d) => d.date >= deadline);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 16, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="date" tickFormatter={tick} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ stroke: "var(--border-strong)" }} content={({ active, payload, label }) => active && payload?.length && payload[0].value != null ? (
          <TooltipBox title={shortDate(String(label))} rows={[{ label: "Tasks completed", value: String(payload[0].value), color: "var(--series-1)" }]} />
        ) : null} />
        {hasDeadline && <ReferenceLine x={data.find((d) => d.date >= deadline!)!.date} stroke="var(--danger)" strokeDasharray="4 4" label={{ value: `Deadline ${shortDate(deadline)}`, position: "top", fontSize: 11, fill: "var(--muted)" }} />}
        <Area type="monotone" dataKey="completed" stroke="var(--series-1)" strokeWidth={2} fill="var(--series-1)" fillOpacity={0.18} connectNulls={false} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Daily hours, single series. */
export function DailyBars({ data, height = 220 }: { data: { date: string; minutes: number }[]; height?: number }) {
  const rows = data.map((d) => ({ ...d, hours: +(d.minutes / 60).toFixed(2) }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap={2}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="date" tickFormatter={tick} tick={AXIS} axisLine={false} tickLine={false} minTickGap={20} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} unit="h" />
        <Tooltip cursor={{ fill: "var(--surface-3)" }} content={({ active, payload, label }) => active && payload?.length ? (
          <TooltipBox title={shortDate(String(label))} rows={[{ label: "Logged", value: formatMinutes(Number(payload[0].payload.minutes), { zero: "0h" }), color: "var(--series-1)" }]} />
        ) : null} />
        <Bar dataKey="hours" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Radial meter for a single percentage (not a pie of categories). */
export function RadialProgress({ value, size = 96, label }: { value: number; size?: number; label?: string }) {
  const r = (size - 12) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${v}% ${label || ""}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={10} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--success)" strokeWidth={10} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} className="transition-all" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-semibold tabular-nums">{v}%</span>
        {label && <span className="text-[10px] text-muted">{label}</span>}
      </div>
    </div>
  );
}

/** Ranked horizontal bars rendered in HTML (names stay readable; value labels in text ink). */
export function BarList({ rows, format = String, color = "var(--series-1)", empty = "No data" }: {
  rows: { key: string; label: React.ReactNode; value: number; swatch?: string; sub?: React.ReactNode }[];
  format?: (v: number) => string; color?: string; empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <div className="py-6 text-center text-xs text-subtle">{empty}</div>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key} className="group" title={`${typeof r.label === "string" ? r.label : ""} ${format(r.value)}`}>
          <div className="mb-1 flex items-center gap-2 text-[13px]">
            {r.swatch && <span className="size-2.5 shrink-0 rounded-sm" style={{ background: r.swatch }} />}
            <span className="min-w-0 flex-1 truncate">{r.label}</span>
            {r.sub && <span className="text-xs text-subtle">{r.sub}</span>}
            <span className="font-semibold tabular-nums">{format(r.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-sm bg-surface-3">
            <div className="h-full rounded-sm transition-all group-hover:brightness-110" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
