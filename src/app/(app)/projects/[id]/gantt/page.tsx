"use client";
import clsx from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, GanttChart, Info } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsMobile } from "@/lib/useIsMobile";
import { addDaysISO, parseDate, shortDate, todayISO } from "@/lib/format";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, PageLoader, Tabs } from "@/components/ui/misc";
import type { Milestone, Task } from "@/lib/types";

const DAY_MS = 86400000;
const ZOOM = { day: 30, week: 12, month: 4 } as const;
type Zoom = keyof typeof ZOOM;
const ROW = 34;

const diffDays = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / DAY_MS);

type Drag = { id: string; mode: "move" | "start" | "end"; x0: number; start: string; end: string; delta: number };

export default function GanttPage() {
  const { project, tasklists } = useProject();
  const toast = useToast();
  const { openTask, version } = useUI();
  const tasksQ = useApi<{ tasks: Task[] }>(`/projects/${project.id}/tasks`);
  const msQ = useApi<{ milestones: Milestone[] }>(`/projects/${project.id}/milestones`);
  const [zoom, setZoom] = useState<Zoom>("day");
  const LEFT = useIsMobile() ? 140 : 300; // label column width
  const [hideDone, setHideDone] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => { dragRef.current = d; setDragState(d); };
  const scroller = useRef<HTMLDivElement>(null);
  const px = ZOOM[zoom];
  useSocketEvent<{ projectId: string }>("task:changed", (e) => e.projectId === project.id && !dragRef.current && tasksQ.reload());
  useSocketEvent<{ projectId: string; kind: string }>("module:changed", (e) => e.projectId === project.id && e.kind === "milestones" && msQ.reload());
  useEffect(() => { if (version) tasksQ.reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const tasks = useMemo(() => (tasksQ.data?.tasks || []).filter((t) => !t.parent_id && (!hideDone || !t.completed)), [tasksQ.data, hideDone]);
  const milestones = useMemo(() => msQ.data?.milestones || [], [msQ.data]);

  // Visible date range, padded around all scheduled items and today.
  const range = useMemo(() => {
    const t0 = todayISO();
    const dates = [t0, project.start_date, project.end_date, ...tasks.flatMap((t) => [t.start_date, t.due_date]), ...milestones.map((m) => m.due_date)].filter(Boolean) as string[];
    const min = dates.reduce((a, b) => (a < b ? a : b));
    const max = dates.reduce((a, b) => (a > b ? a : b));
    const from = addDaysISO(min, -7);
    const to = addDaysISO(max, 21);
    const days: string[] = [];
    for (let d = from; d <= to && days.length < 1500; d = addDaysISO(d, 1)) days.push(d);
    return { from, days };
  }, [tasks, milestones, project.start_date, project.end_date]);

  const xOf = (iso: string) => diffDays(range.from, iso) * px;
  const width = range.days.length * px;

  // Scroll so today is in view on first render / zoom change.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = Math.max(0, xOf(todayISO()) - 200);
  }, [zoom, range.from]); // eslint-disable-line react-hooks/exhaustive-deps

  const spanOf = (t: Task) => {
    let start = t.start_date || t.due_date;
    let end = t.due_date || t.start_date;
    if (!start || !end) return null;
    if (drag?.id === t.id) {
      if (drag.mode !== "end") start = addDaysISO(drag.start, drag.delta);
      if (drag.mode !== "start") end = addDaysISO(drag.end, drag.delta);
      if (start > end) [start, end] = drag.mode === "start" ? [end, end] : [start, start];
    }
    return { start, end };
  };

  const save = async (t: Task, start: string, end: string) => {
    tasksQ.setData((d) => d && { tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, start_date: start, due_date: end } : x)) });
    try { await api.patch(`/tasks/${t.id}`, { start_date: start, due_date: end }); }
    catch (e) { toast.error(e); tasksQ.reload(); }
  };

  const onPointerDown = (e: React.PointerEvent, t: Task, mode: Drag["mode"]) => {
    const s = spanOf(t);
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: t.id, mode, x0: e.clientX, start: s.start, end: s.end, delta: 0 });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const delta = Math.round((e.clientX - d.x0) / px);
    if (delta !== d.delta) setDrag({ ...d, delta });
  };
  const onPointerUp = (t: Task) => {
    const d = dragRef.current;
    if (!d || d.id !== t.id) return;
    const s = spanOf(t);
    setDrag(null);
    if (!d.delta) { openTask(t.id, tasksQ.reload); return; }
    if (s) save(t, s.start, s.end);
  };

  const headerMonths = useMemo(() => {
    const out: { label: string; x: number; w: number }[] = [];
    for (const d of range.days) {
      const label = parseDate(d).toLocaleDateString(undefined, { month: "short", year: "numeric" });
      const last = out[out.length - 1];
      if (last?.label === label) last.w += px; else out.push({ label, x: xOf(d), w: px });
    }
    return out;
  }, [range, px]); // eslint-disable-line react-hooks/exhaustive-deps

  if (tasksQ.error) return <ErrorState error={tasksQ.error} onRetry={tasksQ.reload} />;
  if (!tasksQ.data) return <PageLoader />;
  const t0 = todayISO();

  const groups = tasklists.map((l) => ({ list: l, tasks: tasks.filter((t) => t.tasklist_id === l.id) })).filter((g) => g.tasks.length);

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border px-4 py-1.5 max-md:px-2">
        <GanttChart className="size-4 text-muted max-md:hidden" /><h1 className="font-semibold max-md:hidden">Gantt</h1>
        <Tabs value={zoom} onChange={setZoom} tabs={[{ value: "day", label: "Days" }, { value: "week", label: "Weeks" }, { value: "month", label: "Months" }]} />
        <label className="flex items-center gap-1.5 text-[13px] text-muted"><input type="checkbox" className="accent-[var(--primary)]" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />Hide<span className="max-sm:hidden"> completed</span></label>
        <span className="ml-auto hidden items-center gap-1.5 text-xs text-subtle lg:flex"><Info className="size-3.5" />Drag bars to move, drag edges to change dates, click to open</span>
        <Button size="sm" variant="outline" className="max-lg:ml-auto" onClick={() => scroller.current && (scroller.current.scrollLeft = Math.max(0, xOf(t0) - 200))}>Today</Button>
      </div>
      {!tasks.length && !milestones.length ? <EmptyState icon={<GanttChart />} title="Nothing to plan yet" body="Add tasks with start and due dates to see them on the timeline." /> : (
        <div ref={scroller} className="min-h-0 flex-1 overflow-auto" onPointerMove={onPointerMove}>
          <div className="relative" style={{ width: LEFT + width }}>
            {/* Header */}
            <div className="sticky top-0 z-20 flex border-b border-border bg-surface">
              <div style={{ width: LEFT }} className="sticky left-0 z-10 flex shrink-0 items-end border-r border-border bg-surface px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">Task</div>
              <div className="relative h-12" style={{ width }}>
                {headerMonths.map((m) => <div key={m.label + m.x} className="absolute top-0 h-6 truncate border-l border-border px-1.5 pt-1 text-[11px] font-semibold" style={{ left: m.x, width: m.w }}>{m.label}</div>)}
                {range.days.map((d) => {
                  const dt = parseDate(d);
                  const show = zoom === "day" || (zoom === "week" && dt.getDay() === 1) || (zoom === "month" && dt.getDate() === 1);
                  return show ? (
                    <div key={d} className={clsx("absolute top-6 h-6 border-l border-border pt-1 text-center text-[10px]", d === t0 ? "font-bold text-primary" : "text-muted")} style={{ left: xOf(d), width: zoom === "day" ? px : px * 7 }}>
                      {zoom === "day" ? dt.getDate() : shortDate(d)}
                    </div>
                  ) : null;
                })}
              </div>
            </div>

            {/* Grid background: weekends, today, deadline */}
            <div className="pointer-events-none absolute bottom-0 top-12" style={{ left: LEFT, width }}>
              {zoom === "day" && range.days.map((d) => [0, 6].includes(parseDate(d).getDay()) && <div key={d} className="absolute inset-y-0 bg-surface-3/60" style={{ left: xOf(d), width: px }} />)}
              <div className="absolute inset-y-0 z-10 w-0.5 bg-primary" style={{ left: xOf(t0) + px / 2 }} title="Today" />
              {project.end_date && <div className="absolute inset-y-0 z-10 border-l-2 border-dashed border-danger" style={{ left: xOf(project.end_date) + px }} title={`Project end ${shortDate(project.end_date)}`} />}
            </div>

            {/* Milestones row */}
            {milestones.length > 0 && (
              <div className="flex border-b border-border" style={{ height: ROW }}>
                <div style={{ width: LEFT }} className="sticky left-0 z-10 flex shrink-0 items-center border-r border-border bg-surface-2 px-3 text-[13px] font-semibold">Milestones</div>
                <div className="relative" style={{ width }}>
                  {milestones.map((m) => (
                    <div key={m.id} className="group absolute top-1/2 z-10 -translate-y-1/2" style={{ left: xOf(m.due_date) + px / 2 - 7 }} title={`${m.title} · ${shortDate(m.due_date)}${m.completed ? " · done" : ""}`}>
                      <div className={clsx("size-3.5 rotate-45 border-2", m.completed ? "border-success bg-success" : m.due_date < t0 ? "border-danger bg-surface" : "border-amber-500 bg-amber-400")} />
                      <span className="absolute left-5 top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] text-muted">{m.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {groups.map(({ list, tasks: rows }) => (
              <div key={list.id}>
                <div className="flex border-b border-border bg-surface-2" style={{ height: 30 }}>
                  <button onClick={() => setCollapsed((c) => ({ ...c, [list.id]: !c[list.id] }))} style={{ width: LEFT }} className="sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-border bg-surface-2 px-3 text-[13px] font-semibold">
                    {collapsed[list.id] ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}{list.name}<span className="font-normal text-muted">({rows.length})</span>
                  </button>
                  <div style={{ width }} />
                </div>
                {!collapsed[list.id] && rows.map((t) => {
                  const s = spanOf(t);
                  const left = s ? xOf(s.start) : 0;
                  const w = s ? (diffDays(s.start, s.end) + 1) * px : 0;
                  const color = t.stage_color || "#475569";
                  return (
                    <div key={t.id} className="group flex border-b border-border hover:bg-surface-2/60" style={{ height: ROW }}>
                      <button onClick={() => openTask(t.id, tasksQ.reload)} style={{ width: LEFT }} className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-border bg-surface px-3 text-left text-[13px] group-hover:bg-surface-2 max-md:px-2">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
                        <span className={clsx("truncate", t.completed && "text-muted line-through")}>{t.title}</span>
                        <span className="ml-auto shrink-0 text-[11px] text-subtle max-md:hidden">{s ? `${shortDate(s.start)}${s.start !== s.end ? ` – ${shortDate(s.end)}` : ""}` : ""}</span>
                      </button>
                      <div className="relative" style={{ width }}
                        onClick={(e) => {
                          if (s) return;
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          const day = addDaysISO(range.from, Math.floor((e.clientX - rect.left) / px));
                          save(t, day, day);
                        }}>
                        {s ? (
                          <div
                            className={clsx("absolute top-1.5 z-10 flex h-[22px] cursor-grab touch-none select-none items-center overflow-hidden rounded-[5px] shadow-sm ring-1 ring-black/10", drag?.id === t.id && "cursor-grabbing opacity-90 ring-2 ring-primary")}
                            style={{ left, width: Math.max(w, px), background: `color-mix(in srgb, ${color} 35%, var(--surface))` }}
                            onPointerDown={(e) => onPointerDown(e, t, "move")}
                            onPointerUp={() => onPointerUp(t)}
                            title={`${t.title}: ${shortDate(s.start)} → ${shortDate(s.end)} · ${t.progress}%`}
                          >
                            <div className="absolute inset-y-0 left-0" style={{ width: `${t.progress}%`, background: color }} />
                            <span className="relative truncate px-2 text-[11px] font-medium" style={{ color: t.progress > 50 ? "#fff" : "var(--text)" }}>{w > 60 ? t.title : ""}</span>
                            <span className="absolute inset-y-0 left-0 w-2 cursor-ew-resize touch-none max-md:w-3" onPointerDown={(e) => onPointerDown(e, t, "start")} onPointerUp={() => onPointerUp(t)} />
                            <span className="absolute inset-y-0 right-0 w-2 cursor-ew-resize touch-none max-md:w-3" onPointerDown={(e) => onPointerDown(e, t, "end")} onPointerUp={() => onPointerUp(t)} />
                          </div>
                        ) : (
                          <span className="absolute inset-0 hidden cursor-copy items-center pl-3 text-[11px] italic text-subtle group-hover:flex [@media(hover:none)]:flex" style={{ left: Math.max(0, xOf(t0) - 120) }}>Tap a day to schedule</span>
                        )}
                        {s && w <= 60 && <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] text-muted" style={{ left: left + Math.max(w, px) + 6 }}>{t.title}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
