"use client";
import { useEffect } from "react";
import { ChartColumn, Clock, Download, FileSpreadsheet, Flag, ListChecks, RefreshCw, Users } from "lucide-react";
import { useApi } from "@/lib/useApi";
import { formatMinutes, longDate, shortDate, STATUS_LABEL } from "@/lib/format";
import { downloadCsv } from "@/lib/csv";
import { useProject } from "@/components/projects/ProjectContext";
import { useUI } from "@/components/providers/UIProvider";
import { useUser } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { ErrorState, PageLoader, StatusBadge } from "@/components/ui/misc";
import { BarList, BurnupChart, Legend, RadialProgress } from "@/components/charts/Charts";
import type { ProjectDetail, UserLite } from "@/lib/types";

type Report = {
  project: ProjectDetail & { creator: UserLite | null };
  time_scope: "project" | "own";
  kpis: { percent_complete: number; tasks_open: number; tasks_total: number; milestones_open: number; milestones_total: number; people_assigned: number; logged_minutes: number; estimated_minutes: number };
  burnup: { date: string; added: number; completed: number }[];
  time_by_user: (UserLite & { minutes: number })[];
  tasks_by_resource: (UserLite & { assigned: number; completed: number; overdue: number })[];
};

export default function ReportPage() {
  const { project } = useProject();
  const user = useUser();
  const { version } = useUI();
  const { data, error, loading, reload } = useApi<Report>(`/projects/${project.id}/report`);
  useEffect(() => { if (version) reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoader />;
  const p = data.project;
  const k = data.kpis;

  const exportCsv = () => downloadCsv(`${p.title}-report.csv`, [
    ["Project", p.title], ["Status", STATUS_LABEL[p.status]], ["Category", p.category], ["Manager", p.manager?.full_name || ""],
    ["Start date", p.start_date || ""], ["End date", p.end_date || ""], ["Percent complete", `${k.percent_complete}%`],
    ["Open tasks", String(k.tasks_open)], ["Total tasks", String(k.tasks_total)], ["People assigned", String(k.people_assigned)],
    ["Time logged (hours)", (k.logged_minutes / 60).toFixed(2)], [],
    ["Person", "Hours logged"], ...data.time_by_user.map((u) => [u.full_name, (u.minutes / 60).toFixed(2)]), [],
    ["Person", "Assigned", "Completed", "Overdue"], ...data.tasks_by_resource.map((r) => [r.full_name, String(r.assigned), String(r.completed), String(r.overdue)]), [],
    ["Date", "Tasks added (cumulative)", "Tasks completed (cumulative)"], ...data.burnup.map((b) => [b.date, String(b.added), String(b.completed)]),
  ]);

  const tile = (icon: React.ReactNode, label: string, value: React.ReactNode, sub?: React.ReactNode) => (
    <div className="card flex items-center gap-3 p-4">
      <span className="flex size-10 items-center justify-center rounded-lg bg-surface-3 text-muted [&>svg]:size-5">{icon}</span>
      <div><div className="text-xs text-muted">{label}</div><div className="text-lg font-semibold tabular-nums">{value}</div>{sub && <div className="text-xs text-subtle">{sub}</div>}</div>
    </div>
  );

  return (
    <div className="h-full overflow-y-auto bg-bg">
      <div className="flex h-12 items-center gap-2 border-b border-border bg-surface px-4 max-md:px-2">
        <ChartColumn className="size-4 text-muted max-sm:hidden" /><h1 className="truncate font-semibold">Project report</h1>
        <div className="ml-auto flex items-center gap-1">
          <IconButton label="Refresh" onClick={reload}><RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /></IconButton>
          <Button size="sm" variant="outline" onClick={exportCsv}><Download className="size-3.5" /><span className="max-sm:hidden">Download </span>CSV</Button>
          <a href={`/api/projects/${p.id}/report/export.xlsx`} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-text hover:bg-surface-2 print:hidden"><FileSpreadsheet className="size-3.5" />Excel</a>
          <Button size="sm" variant="outline" onClick={() => window.print()}><span className="max-sm:hidden">Print / </span>PDF</Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 p-4 max-md:gap-3 max-md:p-3 xl:grid-cols-[280px_1fr]">
        <aside className="card h-fit p-4">
          <h2 className="mb-3 text-[15px] font-semibold">{p.title}</h2>
          <dl className="space-y-2.5 text-[13px]">
            {[
              ["Project manager", p.manager ? <span className="flex items-center gap-1.5"><Avatar user={p.manager} size="xs" />{p.manager.full_name}</span> : "—"],
              ["Category", p.category],
              ["Start date", p.start_date ? longDate(p.start_date, user.date_format) : "No date"],
              ["End date", p.end_date ? longDate(p.end_date, user.date_format) : "No date"],
              ["Status", <StatusBadge key="s" status={p.status} />],
              ["Created by", p.creator?.full_name || "—"],
              ["Created on", shortDate(p.created_at)],
            ].map(([l, v]) => (
              <div key={l as string} className="flex justify-between gap-2"><dt className="text-muted">{l}</dt><dd className="text-right">{v}</dd></div>
            ))}
          </dl>
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="card col-span-2 flex items-center gap-4 p-4 lg:col-span-1">
              <RadialProgress value={k.percent_complete} size={84} label="Completed" />
              <div className="text-xs text-muted">Project status</div>
            </div>
            {tile(<ListChecks />, "Tasks", <>{k.tasks_open} <span className="text-sm font-normal text-muted">open / {k.tasks_total}</span></>)}
            {tile(<Flag />, "Milestones", <>{k.milestones_open} <span className="text-sm font-normal text-muted">open / {k.milestones_total}</span></>)}
            {tile(<Users />, "People", <>{k.people_assigned} <span className="text-sm font-normal text-muted">assigned</span></>)}
            {tile(<Clock />, data.time_scope === "own" ? "Your time logged" : "Time logged", formatMinutes(k.logged_minutes), k.estimated_minutes ? `of ${formatMinutes(k.estimated_minutes)} estimated` : undefined)}
          </div>

          <section className="card p-4">
            <div className="mb-2 flex items-center">
              <h3 className="font-semibold">Burn-up chart · Tasks</h3>
              <div className="ml-auto"><Legend items={[{ label: "Completed", color: "var(--series-1)" }, { label: "Added", color: "var(--series-2)", kind: "line" }]} /></div>
            </div>
            <p className="mb-2 text-xs text-muted">The gap between the lines is remaining work; a rising &ldquo;Added&rdquo; line shows scope growth.</p>
            <BurnupChart data={data.burnup} />
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="card p-4">
              <h3 className="mb-3 font-semibold">Time: By resource {data.time_scope === "own" && <span className="text-xs font-normal text-muted">(your entries)</span>}</h3>
              <BarList format={(m) => formatMinutes(m)} empty="No time logged yet"
                rows={data.time_by_user.map((u) => ({ key: u.id, value: u.minutes, label: <span className="flex items-center gap-1.5"><Avatar user={u} size="xs" />{u.full_name}</span> }))} />
            </section>
            <section className="card p-4">
              <h3 className="mb-3 font-semibold">Tasks: By resource</h3>
              {data.tasks_by_resource.length ? (
                <table className="w-full text-[13px]">
                  <thead><tr><th className="th">Person</th><th className="th text-right">Assigned</th><th className="th text-right">Completed</th><th className="th text-right">Overdue</th><th className="th w-28" /></tr></thead>
                  <tbody>
                    {data.tasks_by_resource.map((r) => (
                      <tr key={r.id}>
                        <td className="td"><span className="flex items-center gap-1.5"><Avatar user={r} size="xs" />{r.full_name}</span></td>
                        <td className="td text-right tabular-nums">{r.assigned}</td>
                        <td className="td text-right tabular-nums">{r.completed}</td>
                        <td className="td text-right tabular-nums">{r.overdue ? <span className="text-danger">{r.overdue}</span> : 0}</td>
                        <td className="td"><div className="h-2 overflow-hidden rounded-sm bg-surface-3"><div className="h-full bg-[var(--series-1)]" style={{ width: `${(r.completed / Math.max(1, r.assigned)) * 100}%` }} /></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <div className="py-6 text-center text-xs text-subtle">No assigned tasks</div>}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
