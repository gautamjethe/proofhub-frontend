"use client";
import clsx from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Download, FileSpreadsheet, GanttChart, History, ImageDown, Info, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsMobile } from "@/lib/useIsMobile";
import { addDaysISO, parseDate, shortDate, todayISO } from "@/lib/format";
import { downloadGanttPng } from "@/lib/ganttImage";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { Button } from "@/components/ui/Button";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { EmptyState, ErrorState, PageLoader, Tabs } from "@/components/ui/misc";
import type { Milestone, Task } from "@/lib/types";

const DAY_MS = 86400000;
const ZOOM = { day: 30, week: 12, month: 4 } as const;
type Zoom = keyof typeof ZOOM;
const ROW = 34;
const GROUP = 30;
const HEAD = 48;

const diffDays = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / DAY_MS);

type Dep = { predecessor_id: string; successor_id: string; lag_days: number };
type Baseline = { id: string; name: string; created_at: string; created_by_name: string | null };
type GanttResp = {
  tasks: Task[]; dependencies: Dep[]; critical: string[]; float: Record<string, number>; end: string | null;
  baselines: Baseline[]; baseline: (Baseline & { tasks: Record<string, { start_date: string | null; due_date: string | null }> }) | null;
};
type Drag = { id: string; mode: "move" | "start" | "end"; x0: number; start: string; end: string; delta: number };
type LinkDrag = { from: string; x0: number; y0: number; x: number; y: number };

export default function GanttPage() {
  const { project, tasklists } = useProject();
  const toast = useToast();
  const { openTask, version } = useUI();
  const [baselineId, setBaselineId] = useState("");
  const ganttQ = useApi<GanttResp>(`/projects/${project.id}/gantt${baselineId ? `?baseline=${baselineId}` : ""}`);
  const msQ = useApi<{ milestones: Milestone[] }>(`/projects/${project.id}/milestones`);
  const [zoom, setZoom] = useState<Zoom>("day");
  const LEFT = useIsMobile() ? 140 : 300; // label column width
  const [hideDone, setHideDone] = useState(false);
  const [showCritical, setShowCritical] = useState(true);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => { dragRef.current = d; setDragState(d); };
  const [link, setLinkState] = useState<LinkDrag | null>(null);
  const linkRef = useRef<LinkDrag | null>(null);
  const setLink = (l: LinkDrag | null) => { linkRef.current = l; setLinkState(l); };
  const scroller = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const px = ZOOM[zoom];
  useSocketEvent<{ projectId: string }>("task:changed", (e) => e.projectId === project.id && !dragRef.current && ganttQ.reload());
  useSocketEvent<{ projectId: string; kind: string }>("module:changed", (e) => e.projectId === project.id && e.kind === "milestones" && msQ.reload());
  useEffect(() => { if (version) ganttQ.reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const allTasks = useMemo(() => ganttQ.data?.tasks || [], [ganttQ.data]);
  const tasks = useMemo(() => allTasks.filter((t) => !t.parent_id && (!hideDone || !t.completed)), [allTasks, hideDone]);
  const milestones = useMemo(() => msQ.data?.milestones || [], [msQ.data]);
  const critical = useMemo(() => new Set(showCritical ? ganttQ.data?.critical || [] : []), [ganttQ.data, showCritical]);
  const deps = useMemo(() => ganttQ.data?.dependencies || [], [ganttQ.data]);
  const baseline = ganttQ.data?.baseline || null;

  // Visible date range, padded around all scheduled items and today.
  const range = useMemo(() => {
    const t0 = todayISO();
    const base = baseline ? Object.values(baseline.tasks).flatMap((b) => [b.start_date, b.due_date]) : [];
    const dates = [t0, project.start_date, project.end_date, ...tasks.flatMap((t) => [t.start_date, t.due_date]), ...milestones.map((m) => m.due_date), ...base].filter(Boolean) as string[];
    const min = dates.reduce((a, b) => (a < b ? a : b));
    const max = dates.reduce((a, b) => (a > b ? a : b));
    const from = addDaysISO(min, -7);
    const to = addDaysISO(max, 21);
    const days: string[] = [];
    for (let d = from; d <= to && days.length < 1500; d = addDaysISO(d, 1)) days.push(d);
    return { from, days };
  }, [tasks, milestones, baseline, project.start_date, project.end_date]);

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
    ganttQ.setData((d) => d && { ...d, tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, start_date: start, due_date: end } : x)) });
    try {
      const r = await api.patch<{ shifted: { title: string }[] }>(`/tasks/${t.id}`, { start_date: start, due_date: end });
      if (r.shifted?.length) toast.success(`${r.shifted.length} dependent task${r.shifted.length > 1 ? "s" : ""} moved later`);
      ganttQ.reload();
    } catch (e) { toast.error(e); ganttQ.reload(); }
  };

  const onPointerDown = (e: React.PointerEvent, t: Task, mode: Drag["mode"]) => {
    const s = spanOf(t);
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: t.id, mode, x0: e.clientX, start: s.start, end: s.end, delta: 0 });
  };
  const localPoint = (e: React.PointerEvent) => {
    const r = body.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const l = linkRef.current;
    if (l) { const p = localPoint(e); setLink({ ...l, x: p.x, y: p.y }); return; }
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
    if (!d.delta) { openTask(t.id, ganttQ.reload); return; }
    if (s) save(t, s.start, s.end);
  };

  // Linking: drag from the dot at a bar's end onto another bar (finish → start).
  const startLink = (e: React.PointerEvent, t: Task) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const p = localPoint(e);
    setLink({ from: t.id, x0: p.x, y0: p.y, x: p.x, y: p.y });
  };
  const endLink = async (e: React.PointerEvent) => {
    const l = linkRef.current;
    setLink(null);
    if (!l) return;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-task-id]")?.dataset.taskId;
    if (!target || target === l.from) return;
    try {
      const r = await api.post<{ shifted: unknown[] }>(`/tasks/${target}/dependencies`, { predecessor_id: l.from });
      toast.success(r.shifted.length ? `Linked. ${r.shifted.length} task${r.shifted.length > 1 ? "s" : ""} moved later to keep the order.` : "Linked");
      ganttQ.reload();
    } catch (err) { toast.error(err); }
  };
  const removeLink = async (d: Dep) => {
    const a = allTasks.find((t) => t.id === d.predecessor_id)?.title;
    const b = allTasks.find((t) => t.id === d.successor_id)?.title;
    if (!window.confirm(`Remove the link "${a}" → "${b}"?`)) return;
    try { await api.del(`/tasks/${d.successor_id}/dependencies/${d.predecessor_id}`); ganttQ.reload(); } catch (err) { toast.error(err); }
  };

  const saveBaseline = async (name: string, close: () => void) => {
    try {
      const r = await api.post<{ id: string }>(`/projects/${project.id}/baselines`, { name });
      close();
      toast.success("Baseline saved");
      setBaselineId(r.id);
    } catch (e) { toast.error(e); }
  };
  const deleteBaseline = async (b: Baseline) => {
    if (!window.confirm(`Delete the baseline "${b.name}"?`)) return;
    try { await api.del(`/baselines/${b.id}`); if (baselineId === b.id) setBaselineId(""); else ganttQ.reload(); } catch (e) { toast.error(e); }
  };
  const exportPng = async () => {
    try {
      await downloadGanttPng({
        title: project.title, lists: tasklists, tasks, milestones, dependencies: deps, critical,
        baseline: baseline?.tasks || null, today: todayISO(),
      }, `${project.title.replace(/[^\w.\- ]+/g, "_")}-gantt.png`);
    } catch (e) { toast.error(e); }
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

  if (ganttQ.error) return <ErrorState error={ganttQ.error} onRetry={ganttQ.reload} />;
  if (!ganttQ.data) return <PageLoader />;
  const t0 = todayISO();
  const groups = tasklists.map((l) => ({ list: l, tasks: tasks.filter((t) => t.tasklist_id === l.id) })).filter((g) => g.tasks.length);

  // Vertical position of each visible task row (relative to the body, below the header).
  const rowY = new Map<string, number>();
  let y = milestones.length ? ROW : 0;
  for (const g of groups) {
    y += GROUP;
    if (collapsed[g.list.id]) continue;
    for (const t of g.tasks) { rowY.set(t.id, y); y += ROW; }
  }
  const bodyHeight = y;
  const barBox = (t: Task) => {
    const s = spanOf(t);
    const top = rowY.get(t.id);
    if (!s || top === undefined) return null;
    const left = xOf(s.start);
    return { left, right: left + Math.max((diffDays(s.start, s.end) + 1) * px, px), mid: top + (baseline ? 15 : 17) };
  };
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const arrows = deps.map((d) => {
    const a = byId.get(d.predecessor_id);
    const b = byId.get(d.successor_id);
    const A = a && barBox(a);
    const B = b && barBox(b);
    if (!A || !B) return null;
    const conflict = (spanOf(b!)!.start <= spanOf(a!)!.end);
    const crit = critical.has(d.predecessor_id) && critical.has(d.successor_id);
    const mid = A.right + 8;
    const path = B.left - 8 >= mid
      ? `M${A.right},${A.mid} H${mid} V${B.mid} H${B.left - 2}`
      : `M${A.right},${A.mid} h8 V${(A.mid + B.mid) / 2} H${B.left - 10} V${B.mid} H${B.left - 2}`;
    return { d, path, crit, conflict };
  }).filter(Boolean) as { d: Dep; path: string; crit: boolean; conflict: boolean }[];
  const canEdit = project.can_manage;

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border px-4 py-1.5 max-md:px-2">
        <GanttChart className="size-4 text-muted max-md:hidden" /><h1 className="font-semibold max-md:hidden">Gantt</h1>
        <Tabs value={zoom} onChange={setZoom} tabs={[{ value: "day", label: "Days" }, { value: "week", label: "Weeks" }, { value: "month", label: "Months" }]} />
        <label className="flex items-center gap-1.5 text-[13px] text-muted"><input type="checkbox" className="accent-[var(--primary)]" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />Hide<span className="max-sm:hidden"> completed</span></label>
        <label className="flex items-center gap-1.5 text-[13px] text-muted" title="Tasks that would delay the project end if they slipped">
          <input type="checkbox" className="accent-[var(--danger)]" checked={showCritical} onChange={(e) => setShowCritical(e.target.checked)} />Critical path
          {showCritical && ganttQ.data.critical.length > 0 && <span className="rounded-full bg-red-50 px-1.5 text-[11px] font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">{ganttQ.data.critical.length}</span>}
        </label>
        <span className="ml-auto hidden items-center gap-1.5 text-xs text-subtle xl:flex"><Info className="size-3.5" />Drag bars to reschedule · drag the dot at a bar&apos;s end onto another bar to link · click a link to remove it</span>
        <Popover align="right" className="w-72 p-2" trigger={({ toggle }) => (
          <Button size="sm" variant={baseline ? "primary" : "outline"} className="max-xl:ml-auto" onClick={toggle}><History className="size-3.5" /><span className="max-sm:hidden">{baseline ? baseline.name : "Baseline"}</span><ChevronDown className="size-3" /></Button>
        )}>
          {(close) => (
            <div className="space-y-2 text-[13px]">
              <div className="px-1 text-xs text-muted">Compare today&apos;s plan with a saved one. Saved dates show as a grey line under each bar.</div>
              <div className="max-h-56 overflow-y-auto">
                <button onClick={() => { setBaselineId(""); close(); }} className={clsx("flex w-full rounded px-2 py-1.5 text-left hover:bg-surface-3", !baselineId && "font-medium text-primary")}>No baseline</button>
                {ganttQ.data!.baselines.map((b) => (
                  <div key={b.id} className={clsx("group flex items-center gap-1 rounded hover:bg-surface-3", baselineId === b.id && "text-primary")}>
                    <button onClick={() => { setBaselineId(b.id); close(); }} className="min-w-0 flex-1 px-2 py-1.5 text-left">
                      <div className={clsx("truncate", baselineId === b.id && "font-medium")}>{b.name}</div>
                      <div className="text-[11px] text-subtle">{shortDate(b.created_at.slice(0, 10))}{b.created_by_name ? ` · ${b.created_by_name}` : ""}</div>
                    </button>
                    {canEdit && <button onClick={() => deleteBaseline(b)} aria-label={`Delete ${b.name}`} className="p-1.5 text-subtle opacity-0 hover:text-danger group-hover:opacity-100"><Trash2 className="size-3.5" /></button>}
                  </div>
                ))}
              </div>
              {canEdit && (
                <form className="flex gap-1.5 border-t border-border pt-2" onSubmit={(e) => { e.preventDefault(); const n = new FormData(e.currentTarget).get("name") as string; if (n.trim()) saveBaseline(n.trim(), close); }}>
                  <input name="name" className="input h-7 flex-1" placeholder="Name, e.g. Approved plan" defaultValue={`Baseline ${shortDate(t0)}`} maxLength={120} />
                  <Button size="sm" type="submit">Save current</Button>
                </form>
              )}
            </div>
          )}
        </Popover>
        <Popover align="right" trigger={({ toggle }) => <Button size="sm" variant="outline" onClick={toggle} aria-label="Export"><Download className="size-3.5" /><span className="max-sm:hidden">Export</span></Button>}>
          {(close) => (<>
            <MenuItem icon={<FileSpreadsheet />} onClick={() => { close(); window.location.href = `/api/projects/${project.id}/gantt/export.xlsx${baselineId ? `?baseline=${baselineId}` : ""}`; }}>Excel (.xlsx)</MenuItem>
            <MenuItem icon={<ImageDown />} onClick={() => { close(); exportPng(); }}>Image (.png)</MenuItem>
          </>)}
        </Popover>
        <Button size="sm" variant="outline" onClick={() => scroller.current && (scroller.current.scrollLeft = Math.max(0, xOf(t0) - 200))}>Today</Button>
      </div>
      {!tasks.length && !milestones.length ? <EmptyState icon={<GanttChart />} title="Nothing to plan yet" body="Add tasks with start and due dates to see them on the timeline." /> : (
        <div ref={scroller} className="min-h-0 flex-1 overflow-auto" onPointerMove={onPointerMove} onPointerUp={(e) => linkRef.current && endLink(e)}>
          <div className="relative" style={{ width: LEFT + width }}>
            {/* Header */}
            <div className="sticky top-0 z-20 flex border-b border-border bg-surface">
              <div style={{ width: LEFT }} className="sticky left-0 z-10 flex shrink-0 items-end border-r border-border bg-surface px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">Task</div>
              <div className="relative" style={{ width, height: HEAD }}>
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

            <div ref={body} className="relative">
              {/* Grid background: weekends, today, deadline */}
              <div className="pointer-events-none absolute inset-y-0" style={{ left: LEFT, width }}>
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
                  <div className="flex border-b border-border bg-surface-2" style={{ height: GROUP }}>
                    <button onClick={() => setCollapsed((c) => ({ ...c, [list.id]: !c[list.id] }))} style={{ width: LEFT }} className="sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-border bg-surface-2 px-3 text-[13px] font-semibold">
                      {collapsed[list.id] ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}{list.name}<span className="font-normal text-muted">({rows.length})</span>
                    </button>
                    <div style={{ width }} />
                  </div>
                  {!collapsed[list.id] && rows.map((t) => {
                    const s = spanOf(t);
                    const left = s ? xOf(s.start) : 0;
                    const w = s ? (diffDays(s.start, s.end) + 1) * px : 0;
                    const isCrit = critical.has(t.id);
                    const color = t.completed ? "#16a34a" : isCrit ? "#dc2626" : t.stage_color || "#475569";
                    const b = baseline?.tasks[t.id];
                    const bs = b && (b.start_date || b.due_date) && { start: (b.start_date || b.due_date)!, end: (b.due_date || b.start_date)! };
                    const slip = b?.due_date && t.due_date ? diffDays(b.due_date, t.due_date) : 0;
                    const float = ganttQ.data!.float[t.id];
                    return (
                      <div key={t.id} className="group flex border-b border-border hover:bg-surface-2/60" style={{ height: ROW }}>
                        <button onClick={() => openTask(t.id, ganttQ.reload)} style={{ width: LEFT }} className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-border bg-surface px-3 text-left text-[13px] group-hover:bg-surface-2 max-md:px-2">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
                          <span className={clsx("truncate", t.completed && "text-muted line-through", isCrit && "font-medium text-red-700 dark:text-red-400")}>{t.title}</span>
                          {baseline && slip !== 0 && <span className={clsx("shrink-0 rounded px-1 text-[10px] font-medium", slip > 0 ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300")} title="Due date compared with the baseline">{slip > 0 ? `+${slip}d` : `${slip}d`}</span>}
                          <span className="ml-auto shrink-0 text-[11px] text-subtle max-md:hidden">{s ? `${shortDate(s.start)}${s.start !== s.end ? ` – ${shortDate(s.end)}` : ""}` : ""}</span>
                        </button>
                        <div className="relative" style={{ width }}
                          onClick={(e) => {
                            if (s) return;
                            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            const day = addDaysISO(range.from, Math.floor((e.clientX - rect.left) / px));
                            save(t, day, day);
                          }}>
                          {bs && <div className="pointer-events-none absolute bottom-1 h-[5px] rounded-full bg-slate-400/70" style={{ left: xOf(bs.start), width: Math.max((diffDays(bs.start, bs.end) + 1) * px, px) }} title={`Baseline: ${shortDate(bs.start)} → ${shortDate(bs.end)}`} />}
                          {s ? (
                            <div
                              data-task-id={t.id}
                              className={clsx("group/bar absolute top-1.5 z-10 flex cursor-grab touch-none select-none items-center rounded-[5px] shadow-sm ring-1 ring-black/10", baseline ? "h-[18px]" : "h-[22px]", drag?.id === t.id && "cursor-grabbing opacity-90 ring-2 ring-primary", isCrit && "ring-2 ring-red-500/70", link && link.from !== t.id && "hover:ring-2 hover:ring-primary")}
                              style={{ left, width: Math.max(w, px), background: `color-mix(in srgb, ${color} 35%, var(--surface))` }}
                              onPointerDown={(e) => onPointerDown(e, t, "move")}
                              onPointerUp={() => onPointerUp(t)}
                              title={`${t.title}: ${shortDate(s.start)} → ${shortDate(s.end)} · ${t.progress}%${isCrit ? " · critical path" : float !== undefined ? ` · ${float} day${float === 1 ? "" : "s"} of slack` : ""}`}
                            >
                              <div className="absolute inset-y-0 left-0 overflow-hidden rounded-[5px]" style={{ width: `${t.progress}%`, background: color }} />
                              <span className="relative truncate px-2 text-[11px] font-medium" style={{ color: t.progress > 50 ? "#fff" : "var(--text)" }}>{w > 60 ? t.title : ""}</span>
                              <span className="absolute inset-y-0 left-0 w-2 cursor-ew-resize touch-none max-md:w-3" onPointerDown={(e) => onPointerDown(e, t, "start")} onPointerUp={() => onPointerUp(t)} />
                              <span className="absolute inset-y-0 right-0 w-2 cursor-ew-resize touch-none max-md:w-3" onPointerDown={(e) => onPointerDown(e, t, "end")} onPointerUp={() => onPointerUp(t)} />
                              {(
                                <span role="button" aria-label={`Link ${t.title} to another task`} title="Drag onto another task: it will start after this one ends"
                                  onPointerDown={(e) => startLink(e, t)}
                                  className="absolute -right-2.5 top-1/2 z-20 hidden size-3 -translate-y-1/2 cursor-crosshair touch-none rounded-full border-2 border-primary bg-surface group-hover/bar:block [@media(hover:none)]:block" />
                              )}
                            </div>
                          ) : (
                            <span className="absolute inset-0 hidden cursor-copy items-center pl-3 text-[11px] italic text-subtle group-hover:flex [@media(hover:none)]:flex" style={{ left: Math.max(0, xOf(t0) - 120) }}>Tap a day to schedule</span>
                          )}
                          {s && w <= 60 && <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] text-muted" style={{ left: left + Math.max(w, px) + 8 }}>{t.title}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}

              {/* Dependency arrows (under the bars, above the grid) */}
              <svg className="pointer-events-none absolute top-0 z-[5] overflow-visible" style={{ left: LEFT, width, height: bodyHeight }}>
                <defs>
                  {[["gantt-arrow", "var(--muted)"], ["gantt-arrow-crit", "#dc2626"]].map(([id, fill]) => (
                    <marker key={id} id={id} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={fill} /></marker>
                  ))}
                </defs>
                {arrows.map(({ d, path, crit, conflict }) => (
                  <g key={`${d.predecessor_id}-${d.successor_id}`} className="group/link">
                    <path d={path} fill="none" stroke="transparent" strokeWidth={10} className={clsx(canEdit && "cursor-pointer")} style={{ pointerEvents: canEdit ? "stroke" : "none" }} onClick={() => removeLink(d)}>
                      <title>{`${byId.get(d.predecessor_id)?.title} → ${byId.get(d.successor_id)?.title}${d.lag_days ? ` (+${d.lag_days}d)` : ""}${conflict ? " · starts before its predecessor ends" : ""}${canEdit ? " · click to remove" : ""}`}</title>
                    </path>
                    <path d={path} fill="none" stroke={crit || conflict ? "#dc2626" : "var(--muted)"} strokeWidth={1.4} strokeDasharray={conflict ? "4 3" : undefined} markerEnd={`url(#${crit || conflict ? "gantt-arrow-crit" : "gantt-arrow"})`} className="group-hover/link:stroke-[2.5]" />
                  </g>
                ))}
                {link && <line x1={link.x0 - LEFT} y1={link.y0} x2={link.x - LEFT} y2={link.y} stroke="var(--primary)" strokeWidth={2} strokeDasharray="5 4" />}
              </svg>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
