"use client";
import clsx from "clsx";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Circle, CircleCheck, Globe, Search } from "lucide-react";
import { api, qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { isOverdue, shortDate } from "@/lib/format";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { AvatarStack } from "@/components/ui/Avatar";
import { EmptyState, ErrorState, PageLoader, ProgressBar, StageBadge, Tabs } from "@/components/ui/misc";
import type { Company, Task, UserRow } from "@/lib/types";
import { ViewsMenu } from "@/components/views/SavedViews";

function Everything() {
  const params = useSearchParams();
  const { canManage, isOwner } = useAuth();
  const toast = useToast();
  const { openTask, version } = useUI();
  const [mine, setMine] = useState(params.get("mine") === "1" || !canManage);
  const [status, setStatus] = useState<"open" | "completed" | "all">("open");
  const [due, setDue] = useState("");
  const [assignee, setAssignee] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  const path = `/tasks${qs({ status, due, q: debounced, assignee_id: mine ? "me" : assignee, company_id: companyId, limit: 500 })}`;
  const { data, error, loading, reload, setData } = useApi<{ tasks: Task[] }>(path);
  const people = useApi<{ users: UserRow[] }>(canManage && !mine ? `/users${qs({ company_id: companyId })}` : null);
  const companies = useApi<{ companies: Company[] }>(isOwner ? "/companies" : null);
  useEffect(() => { if (version) reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  type EverythingFilters = { mine: boolean; status: typeof status; due: string; assignee: string; q: string; company_id: string };
  const current: EverythingFilters = { mine, status, due, assignee, q, company_id: companyId };
  const defaults: EverythingFilters = { mine: params.get("mine") === "1" || !canManage, status: "open", due: "", assignee: "", q: "", company_id: "" };
  const applyView = (f: EverythingFilters) => {
    setMine(canManage ? !!f.mine : true);
    setStatus(f.status || "open");
    setDue(f.due || "");
    setAssignee(canManage ? f.assignee || "" : "");
    setQ(f.q || "");
    if (isOwner) setCompanyId(f.company_id || "");
  };

  const groups = useMemo(() => {
    const g: Record<string, { title: string; color: string | null; id: string; tasks: Task[] }> = {};
    for (const t of data?.tasks || []) (g[t.project_id] ||= { title: t.project_title, color: t.project_color, id: t.project_id, tasks: [] }).tasks.push(t);
    return Object.values(g).sort((a, b) => a.title.localeCompare(b.title));
  }, [data]);

  const toggle = async (t: Task) => {
    setData((d) => d && { tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, completed: !t.completed } : x)) });
    try { await api.patch(`/tasks/${t.id}`, { completed: !t.completed }); } catch (e) { toast.error(e); reload(); }
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4 max-md:h-auto max-md:flex-wrap max-md:gap-2 max-md:px-2 max-md:py-2">
        <Globe className="size-4 text-muted max-md:hidden" />
        <h1 className="font-semibold">{mine ? "My tasks" : "Everything"}</h1>
        {canManage && <Tabs value={mine ? "mine" : "all"} onChange={(v) => setMine(v === "mine")} tabs={[{ value: "all", label: "All tasks" }, { value: "mine", label: "Assigned to me" }]} />}
        <div className="ml-auto flex items-center gap-2 max-md:no-scrollbar max-md:ml-0 max-md:w-full max-md:overflow-x-auto [&>*]:shrink-0">
          <ViewsMenu page="everything" current={current} defaults={defaults} onApply={applyView} storageKey="wh-view-everything" />
          <div className="relative"><Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" /><input className="input h-7 w-48 pl-7 max-md:w-40" placeholder="Search tasks…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {isOwner && (
            <select className="input h-7 w-40" value={companyId} onChange={(e) => { setCompanyId(e.target.value); setAssignee(""); }} aria-label="Company">
              <option value="">All companies</option>{companies.data?.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          {canManage && !mine && (
            <select className="input h-7 w-40" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Assignee">
              <option value="">Anyone</option>{people.data?.users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          )}
          <select className="input h-7 w-32" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due">
            <option value="">Any due date</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="upcoming">Upcoming</option><option value="none">No due date</option>
          </select>
          <select className="input h-7 w-28" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status">
            <option value="open">Open</option><option value="completed">Completed</option><option value="all">All</option>
          </select>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !groups.length ? <EmptyState icon={<CircleCheck />} title="No tasks match" /> : (
          <table className="w-full min-w-[900px] border-collapse max-md:min-w-0">
            <thead className="sticky top-0 z-10 bg-surface"><tr>
              <th className="th w-9" /><th className="th">Task</th><th className="th w-32 max-md:hidden">Tasklist</th><th className="th w-28 text-center max-md:hidden">Due</th><th className="th w-32 text-center max-md:hidden">Stage</th><th className="th w-28 text-center max-md:hidden">Assignees</th><th className="th w-28 max-md:hidden">Progress</th>
            </tr></thead>
            <tbody>
              {groups.map((g) => (
                <ProjectRows key={g.id} g={g} onToggle={toggle} onOpen={(t) => openTask(t.id, reload)} />
              ))}
            </tbody>
          </table>
        )}
        {data && data.tasks.length >= 500 && <p className="p-3 text-center text-xs text-subtle">Showing the first 500 tasks. Narrow the filters to see more.</p>}
      </div>
    </div>
  );
}

function ProjectRows({ g, onToggle, onOpen }: { g: { id: string; title: string; color: string | null; tasks: Task[] }; onToggle: (t: Task) => void; onOpen: (t: Task) => void }) {
  return (
    <>
      <tr className="bg-surface-2"><td colSpan={7} className="h-8 border-b border-border px-3">
        <Link href={`/projects/${g.id}/tasks`} className="flex items-center gap-2 font-semibold hover:text-primary"><span className="size-2.5 rounded-sm" style={{ background: g.color || "#6366f1" }} />{g.title}<span className="font-normal text-muted">({g.tasks.length})</span></Link>
      </td></tr>
      {g.tasks.map((t) => (
        <tr key={t.id} className="hover:bg-surface-2">
          <td className="td text-center"><button onClick={() => onToggle(t)} aria-label="Toggle complete">{t.completed ? <CircleCheck className="size-[18px] text-green-600" /> : <Circle className="size-[18px] text-muted" />}</button></td>
          <td className="td"><button onClick={() => onOpen(t)} className={clsx("text-left hover:text-primary", t.completed && "text-muted line-through")}>{t.title}</button>
            <div className="mb-1.5 mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted md:hidden">
              <StageBadge name={t.stage_name} color={t.stage_color} />{t.due_date && <span className={clsx(isOverdue(t.due_date, t.completed) && "font-medium text-danger")}>Due {shortDate(t.due_date)}</span>}<span>{t.tasklist_name}</span>
              <span className="ml-auto"><AvatarStack users={t.assignees} size="xs" /></span>
            </div>
          </td>
          <td className="td text-xs text-muted max-md:hidden">{t.tasklist_name}</td>
          <td className={clsx("td text-center text-xs max-md:hidden", isOverdue(t.due_date, t.completed) && "font-medium text-danger")}>{shortDate(t.due_date)}</td>
          <td className="td text-center max-md:hidden"><StageBadge name={t.stage_name} color={t.stage_color} /></td>
          <td className="td max-md:hidden"><div className="flex justify-center"><AvatarStack users={t.assignees} size="xs" /></div></td>
          <td className="td max-md:hidden"><ProgressBar value={t.progress} /></td>
        </tr>
      ))}
    </>
  );
}

export default function EverythingPage() { return <Suspense><Everything /></Suspense>; }
