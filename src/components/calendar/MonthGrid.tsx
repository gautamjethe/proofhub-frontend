"use client";
import clsx from "clsx";
import { useState } from "react";
import { Plus } from "lucide-react";
import { addDaysISO, dayHeading, todayISO } from "@/lib/format";
import { useIsMobile } from "@/lib/useIsMobile";
import type { CalEvent, CalTask, CalendarFeed, Milestone } from "@/lib/types";

export type CalItem =
  | { kind: "event"; item: CalEvent }
  | { kind: "milestone"; item: Milestone }
  | { kind: "task"; item: CalTask };

/** Monday-first 6-week grid covering `month` (YYYY-MM-01). */
export function gridRange(month: string) {
  const first = new Date(`${month}T00:00:00`);
  const pad = (first.getDay() + 6) % 7;
  const from = addDaysISO(month, -pad);
  return { from, to: addDaysISO(from, 41) };
}

function itemsByDay(feed: CalendarFeed | null) {
  const map: Record<string, CalItem[]> = {};
  const push = (d: string, it: CalItem) => (map[d] ||= []).push(it);
  for (const e of feed?.events || []) push(e.event_date, { kind: "event", item: e });
  for (const m of feed?.milestones || []) push(m.due_date, { kind: "milestone", item: m });
  for (const t of feed?.tasks || []) if (t.due_date) push(t.due_date, { kind: "task", item: t });
  for (const list of Object.values(map)) {
    list.sort((a, b) => {
      const order = { milestone: 0, event: 1, task: 2 };
      if (a.kind !== b.kind) return order[a.kind] - order[b.kind];
      if (a.kind === "event" && b.kind === "event") return (a.item.start_time || "").localeCompare(b.item.start_time || "");
      return 0;
    });
  }
  return map;
}

export function ItemChip({ it, onClick, showProject }: { it: CalItem; onClick: () => void; showProject?: boolean }) {
  const t0 = todayISO();
  if (it.kind === "milestone") {
    const m = it.item;
    return (
      <button onClick={onClick} className="flex w-full items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium hover:bg-surface-3" title={`Milestone: ${m.title}`}>
        <span className={clsx("size-2 shrink-0 rotate-45", m.completed ? "bg-success" : m.due_date < t0 ? "bg-danger" : "bg-amber-500")} />
        <span className={clsx("truncate", m.completed && "line-through text-muted")}>{m.title}</span>
      </button>
    );
  }
  if (it.kind === "event") {
    const e = it.item;
    return (
      <button onClick={onClick} className="flex w-full items-center gap-1 truncate rounded bg-primary-soft px-1.5 py-0.5 text-left text-[11px] text-primary hover:brightness-95" title={e.title}>
        {e.start_time && <span className="shrink-0 font-semibold">{e.start_time}</span>}<span className="truncate">{e.title}</span>
        {showProject && <span className="ml-auto truncate text-[10px] opacity-70">{e.project_title}</span>}
      </button>
    );
  }
  const t = it.item;
  return (
    <button onClick={onClick} className="flex w-full items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-left text-[11px] hover:bg-surface-3" title={`Task due: ${t.title}`}>
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: t.project_color || "#6366f1" }} />
      <span className={clsx("truncate", t.completed ? "text-muted line-through" : t.due_date! < t0 ? "text-danger" : "")}>{t.title}</span>
    </button>
  );
}

export function MonthGrid({ month, feed, onDayClick, onItemClick, showProject }: {
  month: string; feed: CalendarFeed | null; onDayClick?: (d: string) => void; onItemClick: (it: CalItem) => void; showProject?: boolean;
}) {
  const { from } = gridRange(month);
  const map = itemsByDay(feed);
  const [expanded, setExpanded] = useState<string | null>(null);
  const mobile = useIsMobile();
  const t0 = todayISO();
  const days = Array.from({ length: 42 }, (_, i) => addDaysISO(from, i));
  if (mobile) return <CompactMonth month={month} days={days} map={map} onDayClick={onDayClick} onItemClick={onItemClick} showProject={showProject} />;
  return (
    <div className="grid h-full grid-cols-7 grid-rows-[auto_repeat(6,minmax(0,1fr))] border-l border-t border-border">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="border-b border-r border-border bg-surface-2 py-1.5 text-center text-[11px] font-medium uppercase text-muted">{d}</div>)}
      {days.map((d) => {
        const items = map[d] || [];
        const inMonth = d.slice(0, 7) === month.slice(0, 7);
        const open = expanded === d;
        const shown = open ? items : items.slice(0, 3);
        return (
          <div key={d} onDoubleClick={() => onDayClick?.(d)} className={clsx("group relative flex min-h-24 flex-col border-b border-r border-border p-1", !inMonth && "bg-surface-2/60", open && "z-10 shadow-lg ring-1 ring-primary bg-surface")}>
            <div className="mb-0.5 flex items-center">
              <span className={clsx("flex size-6 items-center justify-center rounded-full text-xs", d === t0 ? "bg-primary font-semibold text-white" : inMonth ? "" : "text-subtle")}>{Number(d.slice(8))}</span>
              {onDayClick && <button onClick={() => onDayClick(d)} className="ml-auto hidden rounded px-1 text-xs text-muted hover:bg-surface-3 group-hover:block" aria-label={`Add on ${d}`}>+</button>}
            </div>
            <div className={clsx("space-y-0.5", open ? "" : "overflow-hidden")}>
              {shown.map((it) => <ItemChip key={`${it.kind}${it.item.id}`} it={it} onClick={() => onItemClick(it)} showProject={showProject} />)}
            </div>
            {items.length > 3 && <button onClick={() => setExpanded(open ? null : d)} className="mt-auto px-1.5 text-left text-[11px] font-medium text-primary hover:underline">{open ? "Show less" : `+${items.length - 3} more`}</button>}
          </div>
        );
      })}
    </div>
  );
}

/** Phone layout: a compact month with dots, plus an agenda for the selected day. */
function CompactMonth({ month, days, map, onDayClick, onItemClick, showProject }: {
  month: string; days: string[]; map: Record<string, CalItem[]>; onDayClick?: (d: string) => void; onItemClick: (it: CalItem) => void; showProject?: boolean;
}) {
  const t0 = todayISO();
  const [picked, setPicked] = useState<string | null>(null);
  const sel = picked && picked.slice(0, 7) === month.slice(0, 7) ? picked : t0.slice(0, 7) === month.slice(0, 7) ? t0 : month;
  const items = map[sel] || [];
  const dot = (it: CalItem) => (it.kind === "milestone" ? "bg-amber-500" : it.kind === "event" ? "bg-primary" : "bg-subtle");
  return (
    <div>
      <div className="grid grid-cols-7 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <div key={i} className="py-1 text-[11px] font-medium text-muted">{d}</div>)}
        {days.map((d) => {
          const list = map[d] || [];
          const inMonth = d.slice(0, 7) === month.slice(0, 7);
          return (
            <button key={d} onClick={() => setPicked(d)} className="flex h-12 flex-col items-center justify-start gap-1 pt-1" aria-label={`${d}, ${list.length} items`} aria-pressed={d === sel}>
              <span className={clsx("flex size-7 items-center justify-center rounded-full text-[13px]", d === sel ? "bg-primary font-semibold text-white" : d === t0 ? "font-semibold text-primary ring-1 ring-primary" : inMonth ? "" : "text-subtle")}>{Number(d.slice(8))}</span>
              <span className="flex h-1.5 gap-0.5">{list.slice(0, 3).map((it, i) => <span key={i} className={clsx("size-1.5 rounded-full", dot(it))} />)}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 border-t border-border pt-3">
        <div className="mb-2 flex items-center">
          <h3 className="font-semibold">{dayHeading(sel)}</h3>
          {onDayClick && <button onClick={() => onDayClick(sel)} className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-[13px] font-medium text-primary hover:bg-primary-soft"><Plus className="size-4" />Add</button>}
        </div>
        {items.length ? <div className="space-y-1 [&>button]:py-2 [&>button]:text-[13px]">{items.map((it) => <ItemChip key={`${it.kind}${it.item.id}`} it={it} onClick={() => onItemClick(it)} showProject={showProject} />)}</div>
          : <p className="py-4 text-center text-xs text-subtle">Nothing scheduled</p>}
      </div>
    </div>
  );
}
