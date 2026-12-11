"use client";
import clsx from "clsx";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Gauge, Info } from "lucide-react";
import { useApi } from "@/lib/useApi";
import { addDaysISO, formatMinutes, shortDate, todayISO } from "@/lib/format";
import { useUser } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, PageLoader, Tabs } from "@/components/ui/misc";
import type { Company } from "@/lib/types";

type Week = { minutes: number; tasks: number };
type Person = { id: string; full_name: string; avatar_color: string | null; title: string | null; weeks: Week[]; overdue: number; unscheduled: number; unestimated: number };
type WTask = { id: string; title: string; project_id: string; project_title: string; project_color: string | null; parent_id: string | null; start_date: string; due_date: string; estimated_minutes: number; user_ids: string[]; week_minutes: number[] };
type Resp = { from: string; to: string; weeks: string[]; today: string; capacity_minutes: number; people: Person[]; tasks: WTask[] };

const mondayOf = (iso: string) => { const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); return addDaysISO(iso, -((d + 6) % 7)); };
const qs = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "") p.set(k, String(v));
  return p.toString();
};

/**
 * Load is one hue that deepens as it approaches capacity (mixed with the surface so it works in both themes).
 * Over capacity uses the danger colour plus an icon and the number, never colour alone.
 */
function cellStyle(ratio: number): React.CSSProperties | undefined {
  if (ratio <= 0) return undefined;
  if (ratio > 1) return { background: "color-mix(in srgb, var(--danger) 18%, var(--surface))" };
  const step = ratio < 0.25 ? 10 : ratio < 0.5 ? 18 : ratio < 0.8 ? 28 : 40;
  return { background: `color-mix(in srgb, var(--primary) ${step}%, var(--surface))` };
}

export default function WorkloadPage() {
  const me = useUser();
  const [from, setFrom] = useState(() => mondayOf(todayISO()));
  const [weeks, setWeeks] = useState(8);
  const [capacity, setCapacity] = useState(8);
  const [mode, setMode] = useState<"hours" | "tasks">("hours");
  const [companyId, setCompanyId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [onlyBusy, setOnlyBusy] = useState(false);
  const [cell, setCell] = useState<{ person: Person; week: number } | null>(null);
  const isOwner = me.role === "owner";
  const companies = useApi<{ companies: Company[] }>(isOwner ? "/companies" : null);
  const projects = useApi<{ projects: { id: string; title: string }[] }>(`/projects?${qs({ view: "all", company_id: companyId })}`);
  const { data, error, reload } = useApi<Resp>(`/workload?${qs({ from, weeks, capacity, company_id: companyId, project_id: projectId })}`);

  const people = useMemo(() => {
    const list = data?.people || [];
    return onlyBusy ? list.filter((p) => p.weeks.some((w) => w.tasks > 0)) : list;
  }, [data, onlyBusy]);
  const overloaded = useMemo(() => (data ? data.people.filter((p) => p.weeks.some((w) => w.minutes > data.capacity_minutes)).length : 0), [data]);
  const maxTasks = useMemo(() => Math.max(1, ...(data?.people.flatMap((p) => p.weeks.map((w) => w.tasks)) || [1])), [data]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  const cap = data?.capacity_minutes || capacity * 300;

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2 max-md:px-2">
        <Gauge className="size-4 text-muted" /><h1 className="mr-1 font-semibold">Workload</h1>
        <Tabs value={mode} onChange={setMode} tabs={[{ value: "hours", label: "Hours" }, { value: "tasks", label: "Tasks" }]} />
        <div className="flex items-center gap-1">
          <Button size="sm" variant="outline" aria-label="Earlier weeks" onClick={() => setFrom(addDaysISO(from, -7 * Math.min(weeks, 4)))}><ChevronLeft className="size-3.5" /></Button>
          <Button size="sm" variant="outline" onClick={() => setFrom(mondayOf(todayISO()))}>This week</Button>
          <Button size="sm" variant="outline" aria-label="Later weeks" onClick={() => setFrom(addDaysISO(from, 7 * Math.min(weeks, 4)))}><ChevronRight className="size-3.5" /></Button>
        </div>
        <select className="input h-7 w-auto" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} aria-label="Weeks shown">
          {[4, 8, 12, 26].map((n) => <option key={n} value={n}>{n} weeks</option>)}
        </select>
        {isOwner && (
          <select className="input h-7 w-auto max-w-44" value={companyId} onChange={(e) => { setCompanyId(e.target.value); setProjectId(""); }} aria-label="Company">
            <option value="">All companies</option>
            {companies.data?.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <select className="input h-7 w-auto max-w-48" value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
          <option value="">All projects</option>
          {projects.data?.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-[13px] text-muted" title="Working hours per person per day (Monday–Friday)">
          Capacity <input type="number" min={1} max={24} className="input h-7 w-14" value={capacity} onChange={(e) => setCapacity(Math.max(1, Math.min(24, Number(e.target.value) || 8)))} />h/day
        </label>
        <label className="flex items-center gap-1.5 text-[13px] text-muted"><input type="checkbox" className="accent-[var(--primary)]" checked={onlyBusy} onChange={(e) => setOnlyBusy(e.target.checked)} />Only people with work</label>
      </div>

      {!data ? <PageLoader /> : !people.length ? (
        <EmptyState icon={<Gauge />} title="No one to show" body="Assign tasks with dates to see who has how much on their plate." />
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-border px-4 py-2 text-xs text-muted max-md:px-2">
            {mode === "hours" ? (<>
              <span className="flex items-center gap-1.5">Load:
                {[["Light", 0.2], ["Moderate", 0.45], ["Busy", 0.7], ["Near capacity", 0.95]].map(([l, r]) => (
                  <span key={l as string} className="flex items-center gap-1"><span className="size-3 rounded-sm ring-1 ring-border" style={cellStyle(r as number)} />{l}</span>
                ))}
                <span className="flex items-center gap-1"><span className="flex size-3 items-center justify-center rounded-sm ring-1 ring-danger/40" style={cellStyle(1.2)}><AlertTriangle className="size-2 text-danger" /></span>Over capacity</span>
              </span>
              <span>Capacity {formatMinutes(cap)}/week</span>
              {overloaded > 0 && <span className="flex items-center gap-1 font-medium text-danger"><AlertTriangle className="size-3.5" />{overloaded} {overloaded === 1 ? "person is" : "people are"} over capacity</span>}
            </>) : <span>Open tasks active each week (a task counts in every week between its start and due date)</span>}
            <span className="ml-auto hidden items-center gap-1 lg:flex"><Info className="size-3.5" />Estimates are split between assignees and spread over each task&apos;s working days. Click a cell for its tasks.</span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full border-collapse text-[13px]" style={{ minWidth: 260 + data.weeks.length * 92 }}>
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th className="th sticky left-0 z-10 w-60 bg-surface">Person</th>
                  {data.weeks.map((w) => {
                    const current = w <= data.today && data.today <= addDaysISO(w, 6);
                    return <th key={w} className={clsx("th border-l text-center", current && "text-primary")}>{shortDate(w)}{current && <div className="text-[10px] font-normal">this week</div>}</th>;
                  })}
                  <th className="th w-24 border-l text-center">Total</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const total = p.weeks.reduce((a, w) => a + (mode === "hours" ? w.minutes : w.tasks), 0);
                  return (
                    <tr key={p.id} className="hover:bg-surface-2/50">
                      <td className="td sticky left-0 z-[1] bg-surface">
                        <div className="flex items-center gap-2">
                          <Avatar user={p} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-medium">{p.full_name}</div>
                            <div className="flex gap-2 text-[11px] text-subtle">
                              {p.overdue > 0 && <span className="text-danger">{p.overdue} overdue</span>}
                              {p.unscheduled > 0 && <span title="Assigned tasks without dates">{p.unscheduled} unscheduled</span>}
                              {mode === "hours" && p.unestimated > 0 && <span title="Tasks in range without an estimate (not counted in hours)">{p.unestimated} no estimate</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      {p.weeks.map((w, i) => {
                        const ratio = mode === "hours" ? w.minutes / cap : w.tasks / maxTasks;
                        const over = mode === "hours" && w.minutes > cap;
                        const empty = mode === "hours" ? !w.minutes && !w.tasks : !w.tasks;
                        return (
                          <td key={i} className="border-b border-l border-border p-0.5">
                            <button disabled={!w.tasks} onClick={() => setCell({ person: p, week: i })}
                              title={`${p.full_name}, week of ${shortDate(data.weeks[i])}: ${formatMinutes(w.minutes)} estimated (${Math.round((w.minutes / cap) * 100)}% of capacity), ${w.tasks} task${w.tasks === 1 ? "" : "s"}`}
                              className={clsx("flex h-11 w-full flex-col items-center justify-center rounded-[4px] text-xs tabular-nums transition hover:ring-2 hover:ring-primary/50 disabled:cursor-default disabled:hover:ring-0", over && "ring-1 ring-danger/40")}
                              style={mode === "hours" ? cellStyle(ratio) : cellStyle(Math.min(ratio, 0.99))}>
                              {empty ? <span className="text-subtle">–</span> : mode === "hours" && !w.minutes ? (<>
                                <span className="text-muted">{w.tasks} task{w.tasks === 1 ? "" : "s"}</span>
                                <span className="text-[10px] text-subtle">no estimate</span>
                              </>) : mode === "hours" ? (<>
                                <span className={clsx("flex items-center gap-1 font-medium", over && "text-danger")}>{over && <AlertTriangle className="size-3" />}{formatMinutes(w.minutes)}</span>
                                <span className="text-[10px] text-muted">{Math.round((w.minutes / cap) * 100)}% · {w.tasks}t</span>
                              </>) : <span className="font-medium">{w.tasks}</span>}
                            </button>
                          </td>
                        );
                      })}
                      <td className="td border-l text-center font-medium tabular-nums">{mode === "hours" ? formatMinutes(total) : total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {cell && data && (() => {
        const w = data.weeks[cell.week];
        const end = addDaysISO(w, 6);
        const tasks = data.tasks.filter((t) => t.user_ids.includes(cell.person.id) && t.start_date <= end && t.due_date >= w)
          .sort((a, b) => b.week_minutes[cell.week] - a.week_minutes[cell.week]);
        const wk = cell.person.weeks[cell.week];
        return (
          <Modal title={`${cell.person.full_name} · week of ${shortDate(w)}`} onClose={() => setCell(null)} width="max-w-2xl">
            <p className="mb-3 text-[13px] text-muted">{formatMinutes(wk.minutes)} estimated of {formatMinutes(cap)} capacity ({Math.round((wk.minutes / cap) * 100)}%) across {wk.tasks} task{wk.tasks === 1 ? "" : "s"}.</p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                  <span className="size-2.5 shrink-0 rounded-sm" style={{ background: t.project_color || "#6366f1" }} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/projects/${t.project_id}/tasks?task=${t.id}`} className="block truncate font-medium hover:text-primary">{t.parent_id && <span className="text-subtle">↳ </span>}{t.title}</Link>
                    <div className="truncate text-xs text-subtle">{t.project_title} · {shortDate(t.start_date)}{t.start_date !== t.due_date ? ` – ${shortDate(t.due_date)}` : ""}{t.user_ids.length > 1 ? ` · shared by ${t.user_ids.length}` : ""}</div>
                  </div>
                  <span className="shrink-0 text-right text-xs tabular-nums">
                    {t.estimated_minutes ? <><span className="font-medium">{formatMinutes(t.week_minutes[cell.week])}</span><span className="text-subtle"> this week</span></> : <span className="text-subtle">no estimate</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Modal>
        );
      })()}
    </div>
  );
}
