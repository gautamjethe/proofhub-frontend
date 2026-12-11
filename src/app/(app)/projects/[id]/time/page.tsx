"use client";
import { useAuth } from "@/components/providers/AuthProvider";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Clock, Download, FileSpreadsheet, EllipsisVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { api, qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { BILLING_LABEL, formatMinutes, shortDate } from "@/lib/format";
import { downloadCsv } from "@/lib/csv";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { useUser } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/misc";
import type { TimeLog } from "@/lib/types";

type Resp = {
  scope: "project" | "own";
  summary: { estimated_minutes: number; total_minutes: number; billable_minutes: number; non_billable_minutes: number; billed_minutes: number };
  logs: TimeLog[];
};

const BILLING_STYLE: Record<string, string> = {
  billable: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  billed: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  non_billable: "bg-gray-200 text-gray-700 dark:bg-gray-700/60 dark:text-gray-300",
};

export default function ProjectTimePage() {
  const { project } = useProject();
  const { can } = useAuth();
  const user = useUser();
  const toast = useToast();
  const { openAddTime, version } = useUI();
  const [filters, setFilters] = useState({ user_id: "", from: "", to: "", billing_status: "" });
  const { data, error, loading, reload } = useApi<Resp>(`/projects/${project.id}/time${qs(filters)}`);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<TimeLog[] | null>(null);
  useSocketEvent<{ projectId: string }>("time:changed", (e) => e.projectId === project.id && reload());
  useEffect(() => { if (version) reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const g: [string, TimeLog[]][] = [];
    for (const l of data?.logs || []) {
      const last = g[g.length - 1];
      if (last && last[0] === l.log_date) last[1].push(l); else g.push([l.log_date, [l]]);
    }
    return g;
  }, [data]);
  const canEdit = (l: TimeLog) => l.user_id === user.id || project.can_manage;

  const remove = async () => {
    if (!deleting) return;
    const res = await Promise.allSettled(deleting.map((l) => api.del(`/time/${l.id}`)));
    const failed = res.filter((r) => r.status === "rejected").length;
    if (failed) toast.error(`${failed} entr${failed > 1 ? "ies" : "y"} could not be deleted`); else toast.success("Deleted");
    setDeleting(null);
    setSelected([]);
    reload();
  };

  const exportCsv = () => {
    const rows = (data?.logs || []).filter((l) => !selected.length || selected.includes(l.id));
    downloadCsv(`${project.title}-timesheet.csv`, [
      ["Date", "Logged by", "Hours", "Minutes", "Status", "Tasklist", "Task", "Description"],
      ...rows.map((l) => [l.log_date, l.full_name || "", String(Math.floor(l.duration_minutes / 60)), String(l.duration_minutes % 60), BILLING_LABEL[l.billing_status], l.tasklist_name || "", l.task_title || "", l.description || ""]),
    ]);
  };

  return (
    <div className="flex h-full max-md:flex-col max-md:overflow-y-auto">
      <div className="flex min-w-0 flex-1 flex-col max-md:flex-none">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4 max-md:h-auto max-md:flex-wrap max-md:px-2 max-md:py-2">
          <Clock className="size-4 text-muted max-md:hidden" />
          <h1 className="truncate font-semibold max-xl:hidden">{project.title} timesheet</h1><h1 className="font-semibold max-md:hidden xl:hidden">Timesheet</h1>
          {data?.scope === "own" && <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[11px] text-muted">Showing your entries</span>}
          <div className="ml-auto flex items-center gap-2 max-md:ml-0 max-md:w-full max-md:flex-wrap">
            {data?.scope === "project" && (
              <select className="input h-7 w-40" value={filters.user_id} onChange={(e) => setFilters({ ...filters, user_id: e.target.value })} aria-label="Filter by person">
                <option value="">Everyone</option>
                {project.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </select>
            )}
            <select className="input h-7 w-32" value={filters.billing_status} onChange={(e) => setFilters({ ...filters, billing_status: e.target.value })} aria-label="Billing status">
              <option value="">Any status</option>{Object.entries(BILLING_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input type="date" className="input h-7 w-36 max-md:w-[calc(50%-1rem)]" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} aria-label="From" />
            <span className="text-subtle">–</span>
            <input type="date" className="input h-7 w-36 max-md:w-[calc(50%-1rem)]" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} aria-label="To" />
            <IconButton label="Export CSV" onClick={exportCsv}><Download className="size-4" /></IconButton>
            <a href={`/api/projects/${project.id}/time/export.xlsx${qs(filters)}`} className="inline-flex size-7 items-center justify-center rounded-md text-muted transition hover:bg-surface-3 hover:text-text" aria-label="Export Excel" title="Export Excel"><FileSpreadsheet className="size-4" /></a>
            {can("time.log") && <Button size="sm" className="max-md:ml-auto" onClick={() => openAddTime({ projectId: project.id, onSaved: reload })}><Plus className="size-3.5" />Add time</Button>}
          </div>
        </div>

        {selected.length > 0 && (
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-primary-soft px-4 max-md:px-2">
            <span className="font-medium">{selected.length}<span className="max-sm:hidden"> selected</span></span>
            <Button size="sm" variant="outline" className="ml-2" onClick={exportCsv}><Download className="size-3.5" />Export</Button>
            <Button size="sm" variant="outline" className="text-danger" onClick={() => setDeleting((data?.logs || []).filter((l) => selected.includes(l.id) && canEdit(l)))}><Trash2 className="size-3.5" />Delete</Button>
            <button onClick={() => setSelected([])} className="ml-auto text-xs text-muted hover:underline">Clear</button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-auto max-md:flex-none max-md:overflow-visible">
          {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !groups.length ? (
            <EmptyState icon={<Clock />} title="No time logged" body="Log time against this project to see it here." action={can("time.log") ? <Button onClick={() => openAddTime({ projectId: project.id, onSaved: reload })}><Plus className="size-4" />Add time</Button> : undefined} />
          ) : (
            <table className="w-full min-w-[900px] border-collapse max-md:min-w-0">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th className="th w-9" />
                  <th className="th w-48 max-md:w-auto">Logged by</th>
                  <th className="th w-24">Time logged</th>
                  <th className="th max-md:hidden w-24">Date</th>
                  <th className="th max-md:hidden">Description</th>
                  <th className="th max-md:hidden w-28">Tasklist</th>
                  <th className="th max-md:hidden w-44">Task</th>
                  <th className="th max-md:hidden w-24">Status</th>
                  <th className="th w-9" />
                </tr>
              </thead>
              <tbody>
                {groups.map(([date, logs]) => {
                  const total = logs.reduce((s, l) => s + l.duration_minutes, 0);
                  const isCollapsed = collapsed[date];
                  return (
                    <DayGroup key={date}>
                      <tr className="bg-surface-2">
                        <td className="h-8 border-b border-border text-center">
                          <input type="checkbox" aria-label={`Select ${date}`} className="accent-[var(--primary)]" checked={logs.every((l) => selected.includes(l.id))}
                            onChange={(e) => setSelected(e.target.checked ? [...new Set([...selected, ...logs.map((l) => l.id)])] : selected.filter((id) => !logs.some((l) => l.id === id)))} />
                        </td>
                        <td colSpan={2} className="h-8 border-b border-border px-2">
                          <button onClick={() => setCollapsed({ ...collapsed, [date]: !isCollapsed })} className="flex items-center gap-1 font-semibold">
                            {isCollapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}{shortDate(date)}
                          </button>
                        </td>
                        <td colSpan={6} className="h-8 border-b border-border px-2 text-xs font-semibold text-muted max-md:whitespace-nowrap max-md:text-right">{formatMinutes(total)}</td>
                      </tr>
                      {!isCollapsed && logs.map((l) => (
                        <tr key={l.id} className={clsx("group align-top hover:bg-surface-2", selected.includes(l.id) && "bg-primary-soft/50")}>
                          <td className="border-b border-border py-2 text-center">
                            <input type="checkbox" aria-label="Select entry" className="accent-[var(--primary)]" checked={selected.includes(l.id)} onChange={() => setSelected(selected.includes(l.id) ? selected.filter((x) => x !== l.id) : [...selected, l.id])} />
                          </td>
                          <td className="border-b border-border px-2 py-2"><span className="flex items-center gap-2"><Avatar user={{ full_name: l.full_name || "", avatar_color: l.avatar_color ?? null }} size="sm" />{l.full_name}</span>
                            <div className="mt-1 space-y-0.5 text-xs text-muted md:hidden">
                              {l.description && <p className="line-clamp-2 whitespace-pre-wrap">{l.description}</p>}
                              {(l.task_title || l.billing_status !== "none") && <p className="flex flex-wrap items-center gap-1.5">{l.task_title && <span className="truncate">{l.task_title}</span>}{l.billing_status !== "none" && <span className={clsx("rounded px-1.5 text-[11px] font-medium", BILLING_STYLE[l.billing_status])}>{BILLING_LABEL[l.billing_status]}</span>}</p>}
                            </div>
                          </td>
                          <td className="border-b border-border px-2 py-2 font-medium">{formatMinutes(l.duration_minutes)}</td>
                          <td className="border-b border-border px-2 py-2 text-xs max-md:hidden">{shortDate(l.log_date)}</td>
                          <td className="border-b border-border px-2 py-2 max-md:hidden"><p className="line-clamp-3 whitespace-pre-wrap text-[13px] text-muted" title={l.description || ""}>{l.description || "—"}</p></td>
                          <td className="border-b border-border px-2 py-2 text-xs max-md:hidden">{l.tasklist_name || "—"}</td>
                          <td className="border-b border-border px-2 py-2 text-xs max-md:hidden"><span className="line-clamp-2">{l.task_title || "—"}</span></td>
                          <td className="border-b border-border px-2 py-2 max-md:hidden">{l.billing_status !== "none" && <span className={clsx("rounded px-1.5 py-0.5 text-[11px] font-medium", BILLING_STYLE[l.billing_status])}>{BILLING_LABEL[l.billing_status]}</span>}</td>
                          <td className="border-b border-border py-1.5 text-center">
                            {canEdit(l) && (
                              <Popover align="right" trigger={({ toggle }) => <IconButton label="Entry actions" onClick={toggle} className="opacity-0 group-hover:opacity-100 max-md:opacity-100"><EllipsisVertical className="size-4" /></IconButton>}>
                                {(close) => (<>
                                  <MenuItem icon={<Pencil />} onClick={() => { close(); openAddTime({ edit: l, onSaved: reload }); }}>Edit</MenuItem>
                                  <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDeleting([l]); }}>Delete</MenuItem>
                                </>)}
                              </Popover>
                            )}
                          </td>
                        </tr>
                      ))}
                    </DayGroup>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Summary sidebar */}
      <aside className="w-60 shrink-0 border-l border-border bg-surface-2 p-4 max-md:order-first max-md:w-full max-md:border-b max-md:border-l-0">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Summary</h2>
        {data && (
          <dl className="space-y-3 max-md:grid max-md:grid-cols-2 max-md:gap-x-4 max-md:gap-y-2 max-md:space-y-0">
            {[
              ["Estimated time", data.summary.estimated_minutes],
              ["Total logged time", data.summary.total_minutes],
              ["Billed time", data.summary.billed_minutes],
              ["Billable time", data.summary.billable_minutes],
              ["Non-billable time", data.summary.non_billable_minutes],
            ].map(([label, m]) => (
              <div key={label as string} className="flex items-baseline justify-between">
                <dt className="text-[13px] text-muted">{label}</dt>
                <dd className={clsx("font-semibold tabular-nums", label === "Total logged time" && "text-lg max-md:text-[13px]")}>{formatMinutes(m as number)}</dd>
              </div>
            ))}
            {data.summary.estimated_minutes > 0 && (
              <div className="pt-1">
                <div className="h-1.5 overflow-hidden rounded bg-border">
                  <div className={clsx("h-full", data.summary.total_minutes > data.summary.estimated_minutes ? "bg-red-500" : "bg-primary")} style={{ width: `${Math.min(100, (data.summary.total_minutes / data.summary.estimated_minutes) * 100)}%` }} />
                </div>
                <div className="mt-1 text-xs text-subtle">{Math.round((data.summary.total_minutes / data.summary.estimated_minutes) * 100)}% of estimate used</div>
              </div>
            )}
          </dl>
        )}
      </aside>

      {deleting && (
        <ConfirmDialog title={deleting.length > 1 ? `Delete ${deleting.length} entries?` : "Delete time entry?"} body="This can't be undone." onClose={() => setDeleting(null)} onConfirm={remove} />
      )}
    </div>
  );
}

function DayGroup({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
