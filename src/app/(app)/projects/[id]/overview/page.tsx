"use client";
import clsx from "clsx";
import { useEffect, useState } from "react";
import Link from "next/link";
import { LayoutDashboard, ListChecks } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { dayHeading, shortDate } from "@/lib/format";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useUI } from "@/components/providers/UIProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, PageLoader, StatusBadge, Tabs } from "@/components/ui/misc";
import { ActivityItem } from "@/components/ActivityItem";
import { BarList, ProgressChart } from "@/components/charts/Charts";
import type { Activity, ProjectDetail } from "@/lib/types";

type Overview = {
  project: ProjectDetail;
  tasks_breakdown: Record<"overdue" | "today" | "upcoming" | "no_date", { my: number; all: number }>;
  stage_distribution: { id: string | null; name: string; color: string; count: number }[];
  totals: { total: number; completed: number };
  progress: { date: string; completed: number | null }[];
  deadline: string | null;
  milestones: Matrix;
  events: Matrix;
};
type Matrix = { overdue: number; today: number; upcoming: number };

function MatrixCard({ title, href, m, overdueLabel = "Overdue" }: { title: string; href: string; m: Matrix; overdueLabel?: string | null }) {
  const rows: [string, keyof Matrix][] = [...(overdueLabel ? [[overdueLabel, "overdue"] as [string, keyof Matrix]] : []), ["Today", "today"], ["Upcoming", "upcoming"]];
  return (
    <section className="card p-4">
      <div className="mb-2 flex items-baseline"><h3 className="font-semibold">{title}</h3><Link href={href} className="ml-auto text-xs text-primary hover:underline">Open calendar</Link></div>
      <table className="w-full text-[13px]">
        <tbody>
          {rows.map(([label, key]) => (
            <tr key={key}><td className={clsx("td", key === "overdue" && m.overdue > 0 && "text-danger")}>{label}</td><td className="td w-16 text-right tabular-nums">{m[key]}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function OverviewPage() {
  const [tab, setTab] = useState<"summary" | "activities">("summary");
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4">
        <LayoutDashboard className="size-4 text-muted max-sm:hidden" /><h1 className="font-semibold">Overview</h1>
        <Tabs className="ml-4 max-sm:ml-auto" value={tab} onChange={setTab} tabs={[{ value: "summary", label: "Summary" }, { value: "activities", label: "Activities" }]} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-bg">{tab === "summary" ? <Summary /> : <ActivityFeed />}</div>
    </div>
  );
}

function Summary() {
  const { project } = useProject();
  const { version } = useUI();
  const { data, error, reload } = useApi<Overview>(`/projects/${project.id}/overview`);
  useEffect(() => { if (version) reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoader />;
  const p = data.project;
  const rows: [string, keyof Overview["tasks_breakdown"]][] = [["Overdue", "overdue"], ["Today", "today"], ["Upcoming", "upcoming"], ["No date set", "no_date"]];
  return (
    <div className="grid grid-cols-1 gap-4 p-4 max-md:gap-3 max-md:p-3 xl:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-4">
        <section className="card p-4">
          <div className="mb-1 flex items-baseline gap-2">
            <h3 className="font-semibold">Project progress</h3>
            <span className="text-xs text-muted">{data.totals.completed} of {data.totals.total} tasks completed</span>
          </div>
          <ProgressChart data={data.progress} deadline={data.deadline} />
        </section>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="card p-4">
            <h3 className="mb-2 font-semibold">Tasks</h3>
            <table className="w-full text-[13px]">
              <thead><tr><th className="th" /><th className="th w-16 text-right">My</th><th className="th w-16 text-right">All</th></tr></thead>
              <tbody>
                {rows.map(([label, key]) => (
                  <tr key={key}>
                    <td className={clsx("td", key === "overdue" && data.tasks_breakdown[key].all && "text-danger")}>{label}</td>
                    <td className="td text-right tabular-nums">{data.tasks_breakdown[key].my}</td>
                    <td className="td text-right tabular-nums">{data.tasks_breakdown[key].all}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="card p-4">
            <h3 className="mb-3 font-semibold">Tasks by stage</h3>
            <BarList rows={data.stage_distribution.map((s) => ({ key: s.id || "none", label: s.name, value: s.count, swatch: s.color }))} empty="No tasks yet" />
          </section>
          <MatrixCard title="Milestones" href={`/projects/${p.id}/calendar`} m={data.milestones} />
          <MatrixCard title="Events" href={`/projects/${p.id}/calendar`} m={data.events} overdueLabel={null} />
        </div>
      </div>
      <aside className="card h-fit p-4">
        <dl className="space-y-2.5 text-[13px]">
          <div className="flex justify-between"><dt className="text-muted">Status</dt><dd><StatusBadge status={p.status} /></dd></div>
          <div className="flex justify-between"><dt className="text-muted">Category</dt><dd>{p.category}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-muted">Manager</dt><dd className="flex items-center gap-1.5">{p.manager ? <><Avatar user={p.manager} size="xs" />{p.manager.full_name}</> : "—"}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Created</dt><dd>{p.creator?.full_name || "—"} on {shortDate(p.created_at)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Start date</dt><dd>{shortDate(p.start_date) || "—"}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Due date</dt><dd>{shortDate(p.end_date) || "—"}</dd></div>
        </dl>
        {p.description && <p className="mt-3 whitespace-pre-wrap border-t border-border pt-3 text-[13px] text-muted">{p.description}</p>}
        <h4 className="mb-2 mt-4 border-t border-border pt-3 text-xs font-semibold uppercase tracking-wide text-muted">Assignees ({p.members.length})</h4>
        <ul className="space-y-1.5">
          {p.members.map((m) => <li key={m.id} className="flex items-center gap-2"><Avatar user={m} size="sm" />{m.full_name}</li>)}
        </ul>
      </aside>
    </div>
  );
}

function ActivityFeed() {
  const { project } = useProject();
  const [items, setItems] = useState<Activity[] | null>(null);
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const load = async (before?: string) => {
    setLoading(true);
    try {
      const { activity } = await api.get<{ activity: Activity[] }>(`/projects/${project.id}/activity?limit=50${before ? `&before=${encodeURIComponent(before)}` : ""}`);
      setItems((cur) => (before && cur ? [...cur, ...activity] : activity));
      setMore(activity.length === 50);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useSocketEvent<{ projectId: string }>("activity:new", (e) => e.projectId === project.id && load());

  if (!items) return <PageLoader />;
  if (!items.length) return <EmptyState icon={<ListChecks />} title="No activity yet" />;
  const groups: [string, Activity[]][] = [];
  for (const a of items) {
    const d = new Date(a.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const last = groups[groups.length - 1];
    if (last?.[0] === key) last[1].push(a); else groups.push([key, [a]]);
  }
  return (
    <div className="mx-auto max-w-3xl p-4">
      {groups.map(([day, list]) => (
        <section key={day} className="mb-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{dayHeading(day)}</h3>
          <ul className="card divide-y divide-border">
            {list.map((a) => <ActivityItem key={a.id} a={a} />)}
          </ul>
        </section>
      ))}
      {more && <div className="text-center"><Button variant="outline" loading={loading} onClick={() => load(items[items.length - 1].created_at)}>Load older</Button></div>}
    </div>
  );
}
