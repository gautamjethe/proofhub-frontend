"use client";
import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown, ChevronRight, Circle, CircleCheck, Columns3, Copy, FileUp, Filter, FolderInput, Hourglass, Kanban, ListChecks, Plus, Repeat, Search, Settings2, Table2, Trash2, X,
} from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsMobile } from "@/lib/useIsMobile";
import { addDaysISO, isOverdue, shortDate, todayISO } from "@/lib/format";
import { ViewsMenu } from "@/components/views/SavedViews";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { useUser } from "@/components/providers/AuthProvider";
import { Avatar, AvatarStack } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { EmptyState, ErrorState, PageLoader, ProgressBar } from "@/components/ui/misc";
import TaskFormModal from "@/components/tasks/TaskFormModal";
import { CustomFieldInput, CustomFieldsManager, TransferModal } from "@/components/tasks/TaskPlanning";
import { ImportModal } from "@/components/ImportModal";
import type { CustomField, Stage, Task, Tasklist } from "@/lib/types";
import { useAuth } from "@/components/providers/AuthProvider";

const COLUMNS = [
  { id: "subtasks", label: "Subtasks" }, { id: "start", label: "Start date" }, { id: "due", label: "Due date" }, { id: "stage", label: "Stage" },
  { id: "assignees", label: "Assignees" }, { id: "progress", label: "Progress" }, { id: "labels", label: "Labels" },
] as const;
type ColId = (typeof COLUMNS)[number]["id"] | `cf:${string}`;

type TaskFilters = {
  q: string;
  /** "me", "none" (unassigned) or user ids. */
  assignees: string[];
  stages: string[];
  labels: string[];
  due: "" | "overdue" | "today" | "week" | "none";
  status: "all" | "open" | "completed";
  sort: "manual" | "due" | "start" | "title" | "newest" | "progress";
};
const NO_FILTERS: TaskFilters = { q: "", assignees: [], stages: [], labels: [], due: "", status: "all", sort: "manual" };
/** What a saved view stores: the filters plus layout, columns and tasklist. */
type ViewState = TaskFilters & { layout: "table" | "board"; hidden: ColId[]; list: string };

const DUE_OPTIONS = [["", "Any time"], ["overdue", "Overdue"], ["today", "Due today"], ["week", "Due in the next 7 days"], ["none", "No due date"]] as const;
const SORT_OPTIONS = [["manual", "Manual order"], ["due", "Due date"], ["start", "Start date"], ["title", "Title (A–Z)"], ["newest", "Newest first"], ["progress", "Progress"]] as const;

function toggle<T>(list: T[], v: T) { return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]; }

/** Small markers after a task title: repeats, and waiting on other tasks. */
function TaskMarkers({ t }: { t: Task }) {
  return (<>
    {t.recurrence && <span title={t.recurrence_label || "Repeats"} className="ml-1.5 inline-flex align-[-2px] text-violet-600 dark:text-violet-400"><Repeat className="size-3.5" /></span>}
    {t.blocked_by > 0 && !t.completed && <span title={`Waiting on ${t.blocked_by} task${t.blocked_by > 1 ? "s" : ""}`} className="ml-1.5 inline-flex align-[-2px] text-amber-600"><Hourglass className="size-3.5" /></span>}
  </>);
}

function usePersisted<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(initial);
  useEffect(() => { try { const s = localStorage.getItem(key); if (s) setV(JSON.parse(s)); } catch { /* ignore */ } }, [key]);
  return [v, (n: T) => { setV(n); localStorage.setItem(key, JSON.stringify(n)); }] as const;
}

export default function TasksPage() {
  const { can } = useAuth();
  const { project, stages, tasklists, custom_fields: fields, reload: reloadProject } = useProject();
  const user = useUser();
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { openTask, version } = useUI();
  const listId = params.get("list");
  const { data, error, loading, reload, setData } = useApi<{ tasks: Task[] }>(`/projects/${project.id}/tasks`);
  const [view, setView] = usePersisted<"table" | "board">("wh-task-view", "table");
  const [hidden, setHidden] = usePersisted<ColId[]>("wh-task-cols-hidden", []);
  const [filters, setFilters] = useState<TaskFilters>(NO_FILTERS);
  const q = filters.q;
  const setQ = (v: string) => setFilters((f) => ({ ...f, q: v }));
  const mine = filters.assignees.includes("me");
  const [selected, setSelected] = useState<string[]>([]);
  const [adding, setAdding] = useState<{ tasklistId?: string; stageId?: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [transfer, setTransfer] = useState<"copy" | "move" | null>(null);
  const [importing, setImporting] = useState(false);
  const [managingFields, setManagingFields] = useState(false);
  const mobile = useIsMobile();

  // Debounced refetch on realtime changes from other users.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useSocketEvent<{ projectId: string }>("task:changed", (e) => {
    if (e.projectId !== project.id) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(reload, 250);
  });
  useEffect(() => { if (version) reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep link: /projects/:id/tasks?task=<id>
  const deepTask = params.get("task");
  useEffect(() => {
    if (!deepTask) return;
    openTask(deepTask, reload);
    const p = new URLSearchParams(params.toString());
    p.delete("task");
    router.replace(`/projects/${project.id}/tasks${p.toString() ? `?${p}` : ""}`);
  }, [deepTask]); // eslint-disable-line react-hooks/exhaustive-deps

  const tasks = useMemo(() => {
    let list = (data?.tasks || []).filter((t) => !t.parent_id);
    if (listId) list = list.filter((t) => t.tasklist_id === listId);
    if (q) list = list.filter((t) => t.title.toLowerCase().includes(q.toLowerCase()));
    if (filters.assignees.length) {
      const ids = filters.assignees.map((a) => (a === "me" ? user.id : a));
      list = list.filter((t) => (ids.includes("none") && !t.assignees.length) || t.assignees.some((a) => ids.includes(a.id)));
    }
    if (filters.status === "open") list = list.filter((t) => !t.completed);
    if (filters.status === "completed") list = list.filter((t) => t.completed);
    if (filters.stages.length) list = list.filter((t) => !!t.stage_id && filters.stages.includes(t.stage_id));
    if (filters.labels.length) list = list.filter((t) => t.labels.some((l) => filters.labels.includes(l.name)));
    if (filters.due) {
      const today = todayISO();
      const week = addDaysISO(today, 7);
      list = list.filter((t) => {
        if (filters.due === "none") return !t.due_date;
        if (!t.due_date || t.completed) return false;
        if (filters.due === "overdue") return t.due_date < today;
        if (filters.due === "today") return t.due_date === today;
        return t.due_date >= today && t.due_date <= week;
      });
    }
    const byDate = (k: "due_date" | "start_date") => (a: Task, b: Task) => (a[k] || "9999") < (b[k] || "9999") ? -1 : (a[k] || "9999") > (b[k] || "9999") ? 1 : 0;
    if (filters.sort === "due") list = [...list].sort(byDate("due_date"));
    if (filters.sort === "start") list = [...list].sort(byDate("start_date"));
    if (filters.sort === "title") list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    if (filters.sort === "newest") list = [...list].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    if (filters.sort === "progress") list = [...list].sort((a, b) => b.progress - a.progress);
    return list;
  }, [data, listId, q, filters, user.id]);
  const activeFilters = Number(filters.assignees.length > 0) + Number(filters.stages.length > 0) + Number(filters.labels.length > 0)
    + Number(!!filters.due) + Number(filters.status !== "all") + Number(filters.sort !== "manual");
  // While filtering, lists with no matching tasks are hidden.
  const visibleLists = (listId ? tasklists.filter((l) => l.id === listId) : tasklists)
    .filter((l) => listId || (!q && activeFilters - Number(filters.sort !== "manual") === 0) || tasks.some((t) => t.tasklist_id === l.id));
  const labelNames = useMemo(() => [...new Set((data?.tasks || []).flatMap((t) => t.labels.map((l) => l.name)))].sort(), [data]);

  const viewState: ViewState = { ...filters, layout: view, hidden, list: listId || "" };
  const viewDefaults: ViewState = { ...NO_FILTERS, layout: view, hidden, list: "" };
  const applyView = (v: ViewState) => {
    const { layout, hidden: cols, list, ...f } = v;
    setFilters({ ...NO_FILTERS, ...f });
    if (layout && layout !== view) setView(layout);
    if (cols) setHidden(cols);
    const p = new URLSearchParams(params.toString());
    if (list && tasklists.some((l) => l.id === list)) p.set("list", list); else p.delete("list");
    if ((p.get("list") || "") !== (listId || "")) router.replace(`/projects/${project.id}/tasks${p.toString() ? `?${p}` : ""}`);
  };

  /** Optimistic patch: update locally, send, then reconcile with the server's version. */
  const patchTask = async (t: Task, body: Partial<Task> & Record<string, unknown>) => {
    setData((d) => d && { tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, ...body } as Task : x)) });
    try {
      const { task } = await api.patch<{ task: Task }>(`/tasks/${t.id}`, body);
      setData((d) => d && { tasks: d.tasks.map((x) => (x.id === t.id ? task : x)) });
      reloadProject();
    } catch (e) {
      toast.error(e);
      reload();
    }
  };

  const bulk = async (body: Record<string, unknown> | "delete") => {
    const ids = [...selected];
    setSelected([]);
    setConfirmDelete(false);
    const results = await Promise.allSettled(ids.map((id) => (body === "delete" ? api.del(`/tasks/${id}`) : api.patch(`/tasks/${id}`, body))));
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed) toast.error(`${failed} of ${ids.length} tasks could not be ${body === "delete" ? "deleted" : "updated"} (permissions)`);
    else if (body === "delete") toast.success(`${ids.length} task${ids.length > 1 ? "s" : ""} moved to the trash`, { label: "View trash", onClick: () => router.push(`/trash?project=${project.id}`) });
    else toast.success(`${ids.length} task${ids.length > 1 ? "s" : ""} updated`);
    reload();
    reloadProject();
  };

  const currentList = listId ? tasklists.find((l) => l.id === listId) : null;
  return (
    <div className="flex h-full flex-col">
      {/* Breadcrumb */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-4 text-[13px] text-muted max-md:hidden">
        <ListChecks className="size-4" />
        <span>{currentList ? currentList.name : "All tasklists"}</span>
      </div>

      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4 max-md:gap-1 max-md:px-2">
        {(can("tasks.create") || project.can_manage) && <Popover trigger={({ toggle }) => (
          <Button size="sm" variant="outline" onClick={toggle} className="border-accent/40"><Plus className="size-3.5" /><span className="max-sm:hidden">Add</span><ChevronDown className="size-3" /></Button>
        )}>
          {(close) => (<>
            {can("tasks.create") && <MenuItem onClick={() => { close(); setAdding({ tasklistId: listId || undefined }); }}>Task</MenuItem>}
            {project.can_manage && <MenuItem onClick={() => { close(); document.querySelector<HTMLButtonElement>('[aria-label="Add tasklist"]')?.click(); }}>Tasklist</MenuItem>}
            {project.can_manage && <MenuItem icon={<FileUp />} onClick={() => { close(); setImporting(true); }}>Import from CSV</MenuItem>}
          </>)}
        </Popover>}
        <div className="ml-1 flex shrink-0 rounded-md bg-surface-3 p-0.5">
          {([["board", Kanban, "Board"], ["table", Table2, "Table"]] as const).map(([v, Icon, label]) => (
            <button key={v} onClick={() => setView(v)} aria-pressed={view === v} className={clsx("flex h-7 items-center gap-1.5 rounded px-2.5 text-[13px]", view === v ? "bg-surface font-medium shadow-sm" : "text-muted hover:text-text")}>
              <Icon className="size-3.5" /><span className="max-sm:hidden">{mobile && v === "table" ? "List" : label}</span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex min-w-0 items-center gap-1.5 max-md:gap-0.5">
          <div className="relative min-w-0 max-md:flex-1">
            <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
            <input className="input h-7 w-48 pl-7 max-md:w-full" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <ViewsMenu page="tasks" projectId={project.id} current={viewState} defaults={viewDefaults} onApply={applyView} storageKey={`wh-view-${project.id}`} />
          <Popover align="right" className="max-h-[70vh] w-72 space-y-3 overflow-y-auto p-3" trigger={({ toggle }) => (
            <button onClick={toggle} aria-label="Filters" className={clsx("relative flex size-7 items-center justify-center rounded-md hover:bg-surface-3", activeFilters && "text-primary")}>
              <Filter className="size-4" />
              {!!activeFilters && <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] text-white">{activeFilters}</span>}
            </button>
          )}>
            <div>
              <span className="label">Status</span>
              <div className="flex rounded-md bg-surface-3 p-0.5">
                {([["all", "All"], ["open", "Open"], ["completed", "Completed"]] as const).map(([v, label]) => (
                  <button key={v} onClick={() => setFilters({ ...filters, status: v })} aria-pressed={filters.status === v}
                    className={clsx("h-6 flex-1 rounded text-xs", filters.status === v ? "bg-surface font-medium shadow-sm" : "text-muted")}>{label}</button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Assignee</span>
              <div className="max-h-36 space-y-0.5 overflow-y-auto">
                {[{ id: "me", full_name: "Me" }, { id: "none", full_name: "Unassigned" }, ...project.members.filter((m) => m.id !== user.id)].map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="accent-[var(--primary)]" checked={filters.assignees.includes(m.id)} onChange={() => setFilters({ ...filters, assignees: toggle(filters.assignees, m.id) })} /><span className="truncate">{m.full_name}</span></label>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Stage</span>
              <div className="flex flex-wrap gap-1">
                {stages.map((s) => (
                  <button key={s.id} onClick={() => setFilters({ ...filters, stages: toggle(filters.stages, s.id) })} aria-pressed={filters.stages.includes(s.id)}
                    className={clsx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs", filters.stages.includes(s.id) ? "border-primary bg-primary-soft text-primary" : "border-border text-muted")}>
                    <span className="size-2 rounded-sm" style={{ background: s.color }} />{s.name}
                  </button>
                ))}
              </div>
            </div>
            {labelNames.length > 0 && (
              <div>
                <span className="label">Labels</span>
                <div className="flex flex-wrap gap-1">
                  {labelNames.map((n) => (
                    <button key={n} onClick={() => setFilters({ ...filters, labels: toggle(filters.labels, n) })} aria-pressed={filters.labels.includes(n)}
                      className={clsx("rounded-full border px-2 py-0.5 text-xs", filters.labels.includes(n) ? "border-primary bg-primary-soft text-primary" : "border-border text-muted")}>{n}</button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div><span className="label">Due</span>
                <select className="input h-8" value={filters.due} onChange={(e) => setFilters({ ...filters, due: e.target.value as TaskFilters["due"] })}>
                  {DUE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <div><span className="label">Sort by</span>
                <select className="input h-8" value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value as TaskFilters["sort"] })}>
                  {SORT_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </div>
            {activeFilters > 0 && <button className="text-[13px] text-primary hover:underline" onClick={() => setFilters({ ...NO_FILTERS, q: filters.q })}>Clear filters</button>}
          </Popover>
          <button onClick={() => setFilters({ ...filters, assignees: toggle(filters.assignees, "me") })} title="Only my tasks" className={clsx("rounded-full", mine && "ring-2 ring-primary")}>
            <Avatar user={user} size="sm" />
          </button>
          {view === "table" && !mobile && (
            <Popover align="right" className="w-52" trigger={({ toggle }) => (
              <button onClick={toggle} aria-label="Columns" className="flex size-7 items-center justify-center rounded-md hover:bg-surface-3"><Columns3 className="size-4" /></button>
            )}>
              <div className="px-2.5 py-1 text-[11px] font-semibold uppercase text-subtle">Columns</div>
              {[...COLUMNS, ...fields.map((f) => ({ id: `cf:${f.id}` as ColId, label: f.name }))].map((c) => (
                <label key={c.id} className="flex items-center gap-2 rounded px-2.5 py-1.5 hover:bg-surface-3">
                  <input type="checkbox" className="accent-[var(--primary)]" checked={!hidden.includes(c.id)} onChange={() => setHidden(hidden.includes(c.id) ? hidden.filter((x) => x !== c.id) : [...hidden, c.id])} /><span className="truncate">{c.label}</span>
                </label>
              ))}
              {project.can_manage && (
                <button onClick={() => setManagingFields(true)} className="mt-1 flex w-full items-center gap-2 border-t border-border px-2.5 pb-1 pt-2 text-left text-[13px] text-primary hover:underline">
                  <Settings2 className="size-3.5" />Custom fields…
                </button>
              )}
            </Popover>
          )}
        </div>
      </div>

      {selected.length > 0 && (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-primary-soft px-4 max-md:gap-1 max-md:px-2">
          <span className="font-medium">{selected.length}<span className="max-sm:hidden"> selected</span></span>
          <Button size="sm" variant="outline" className="ml-2 max-md:ml-1" onClick={() => bulk({ completed: true })} aria-label="Complete"><CircleCheck className="size-3.5" /><span className="max-sm:hidden">Complete</span></Button>
          <Popover trigger={({ toggle }) => <Button size="sm" variant="outline" onClick={toggle}><span className="max-sm:hidden">Move to </span>stage<ChevronDown className="size-3" /></Button>}>
            {(close) => stages.map((s) => <MenuItem key={s.id} onClick={() => { close(); bulk({ stage_id: s.id }); }} icon={<span className="size-2.5 rounded-sm" style={{ background: s.color }} />}>{s.name}</MenuItem>)}
          </Popover>
          <Button size="sm" variant="outline" onClick={() => setTransfer("copy")} aria-label="Copy to project"><Copy className="size-3.5" /><span className="max-lg:hidden">Copy to…</span></Button>
          <Button size="sm" variant="outline" onClick={() => setTransfer("move")} aria-label="Move to project"><FolderInput className="size-3.5" /><span className="max-lg:hidden">Move to…</span></Button>
          <Button size="sm" variant="outline" className="text-danger" onClick={() => setConfirmDelete(true)}><Trash2 className="size-3.5" /><span className="max-sm:hidden">Delete</span></Button>
          <button className="ml-auto text-muted" onClick={() => setSelected([])} aria-label="Clear selection"><X className="size-4" /></button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !tasklists.length ? (
          <EmptyState icon={<ListChecks />} title="No tasklists yet" body="Create a tasklist from the sidebar to start adding tasks." />
        ) : view === "table" && mobile ? (
          <MobileTaskList lists={visibleLists} tasks={tasks} selected={selected} setSelected={setSelected} onPatch={patchTask} onOpen={(t) => openTask(t.id, reload)} />
        ) : view === "table" ? (
          <TaskTable lists={visibleLists} tasks={tasks} stages={stages} fields={fields} hidden={hidden} selected={selected} setSelected={setSelected}
            onPatch={patchTask} onOpen={(t) => openTask(t.id, reload)} projectId={project.id} onCreated={() => { reload(); reloadProject(); }} />
        ) : (
          <TaskBoard tasks={tasks} stages={stages} onPatch={patchTask} onOpen={(t) => openTask(t.id, reload)} onAdd={(stageId) => setAdding({ stageId, tasklistId: listId || undefined })} />
        )}
      </div>

      {adding && <TaskFormModal projectId={project.id} tasklistId={adding.tasklistId} stageId={adding.stageId} onClose={() => setAdding(null)} onSaved={() => { reload(); reloadProject(); }} />}
      {transfer && (
        <TransferModal mode={transfer} taskIds={selected} sourceProjectId={project.id} onClose={() => setTransfer(null)}
          onDone={() => { setSelected([]); reload(); reloadProject(); }} />
      )}
      {managingFields && <CustomFieldsManager projectId={project.id} fields={fields} onClose={() => setManagingFields(false)} onChanged={() => { reloadProject(); reload(); }} />}
      {importing && (
        <ImportModal title="Import tasks from CSV" endpoint={`/projects/${project.id}/import/tasks`}
          columns={["Title", "Description", "Tasklist", "Stage", "Assignees", "Start date", "Due date", "Estimated hours", "Labels", "Parent", ...fields.map((f) => f.name)]}
          sample={["Write the launch plan", "First draft for review", tasklists[0]?.name || "To-Do", stages[0]?.name || "", user.email, "2026-01-05", "2026-01-09", "6", "planning; launch", "", ...fields.map((f) => (f.type === "dropdown" ? f.options[0] : f.type === "number" ? "1" : f.type === "date" ? "2026-01-09" : ""))]}
          help={<>
            Only <b>Title</b> is required. Assignees are emails or full names of project members, separated by semicolons.
            Dates can be YYYY-MM-DD or {user.date_format}. A tasklist that doesn&apos;t exist yet is created. Put a task&apos;s title in <b>Parent</b> to make a row its subtask.
            {fields.length > 0 && <> Columns named after this project&apos;s custom fields ({fields.map((f) => f.name).join(", ")}) fill those fields.</>}
          </>}
          describe={(r) => [r.tasklist && `${r.tasklist}${r.new_tasklist ? " (new)" : ""}`, r.stage, r.assignees ? `${r.assignees} assignee${r.assignees === 1 ? "" : "s"}` : null, r.due_date && `due ${r.due_date}`, r.subtask_of && `subtask of “${r.subtask_of}”`].filter(Boolean).join(" · ")}
          onClose={() => setImporting(false)} onImported={() => { reload(); reloadProject(); }} />
      )}
      {confirmDelete && <ConfirmDialog title={`Delete ${selected.length} task${selected.length > 1 ? "s" : ""}?`} body="Subtasks are deleted too. Logged time is kept but unlinked from the task." onClose={() => setConfirmDelete(false)} onConfirm={() => bulk("delete")} />}
    </div>
  );
}

/* ================= Table view ================= */

function TaskTable({
  lists, tasks, stages, fields, hidden, selected, setSelected, onPatch, onOpen, projectId, onCreated,
}: {
  lists: Tasklist[]; tasks: Task[]; stages: Stage[]; fields: CustomField[]; hidden: ColId[]; selected: string[]; setSelected: (s: string[]) => void;
  onPatch: (t: Task, body: Record<string, unknown>) => void; onOpen: (t: Task) => void; projectId: string; onCreated: () => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const show = (c: ColId) => !hidden.includes(c);
  const shownFields = fields.filter((f) => show(`cf:${f.id}`));
  const colCount = 3 + COLUMNS.filter((c) => show(c.id)).length + shownFields.length;
  const allIds = tasks.map((t) => t.id);

  return (
    <table className="w-full border-collapse" style={{ minWidth: 980 + shownFields.length * 150 }}>
      <thead className="sticky top-0 z-10 bg-surface">
        <tr>
          <th className="th w-9 text-center">
            <input type="checkbox" aria-label="Select all" className="accent-[var(--primary)]" checked={allIds.length > 0 && allIds.every((id) => selected.includes(id))}
              onChange={(e) => setSelected(e.target.checked ? allIds : [])} />
          </th>
          <th className="th" colSpan={2}>Title</th>
          {show("subtasks") && <th className="th w-20 border-l text-center">Subtasks</th>}
          {show("start") && <th className="th w-28 border-l text-center">Start date</th>}
          {show("due") && <th className="th w-28 border-l text-center">Due date</th>}
          {show("stage") && <th className="th w-32 border-l text-center">Stage</th>}
          {show("assignees") && <th className="th w-28 border-l text-center">Assignees</th>}
          {show("progress") && <th className="th w-28 border-l text-center">Progress</th>}
          {show("labels") && <th className="th w-36 border-l text-center">Labels</th>}
          {shownFields.map((f) => <th key={f.id} className="th w-36 border-l text-center" title={f.name}><span className="line-clamp-1">{f.name}</span></th>)}
        </tr>
      </thead>
      <tbody>
        {lists.map((l) => {
          const rows = tasks.filter((t) => t.tasklist_id === l.id);
          return (
            <ListGroup key={l.id} list={l} rows={rows} colCount={colCount} collapsed={!!collapsed[l.id]} onToggle={() => setCollapsed((c) => ({ ...c, [l.id]: !c[l.id] }))}
              projectId={projectId} onCreated={onCreated}>
              {rows.map((t) => (
                <tr key={t.id} className={clsx("group hover:bg-surface-2", selected.includes(t.id) && "bg-primary-soft/50")}>
                  <td className="td w-9 text-center">
                    <input type="checkbox" aria-label={`Select ${t.title}`} className="accent-[var(--primary)]" checked={selected.includes(t.id)}
                      onChange={() => setSelected(selected.includes(t.id) ? selected.filter((x) => x !== t.id) : [...selected, t.id])} />
                  </td>
                  <td className="td w-8 pr-0">
                    <button onClick={() => onPatch(t, { completed: !t.completed, progress: t.completed ? 0 : 100 })} aria-label={t.completed ? "Mark incomplete" : "Mark complete"} className="text-muted hover:text-green-600">
                      {t.completed ? <CircleCheck className="size-[18px] text-green-600" /> : <Circle className="size-[18px]" />}
                    </button>
                  </td>
                  <td className="td">
                    <button onClick={() => onOpen(t)} className={clsx("text-left hover:text-primary", t.completed && "text-muted line-through")}>{t.title}</button><TaskMarkers t={t} />
                  </td>
                  {show("subtasks") && <td className="td border-l text-center text-xs text-muted">{t.subtask_count ? <button onClick={() => onOpen(t)} className="hover:text-primary">{t.subtask_done}/{t.subtask_count}</button> : ""}</td>}
                  {show("start") && <td className="td border-l p-0"><DateCell value={t.start_date} onChange={(v) => onPatch(t, { start_date: v })} /></td>}
                  {show("due") && <td className="td border-l p-0"><DateCell value={t.due_date} overdue={isOverdue(t.due_date, t.completed)} onChange={(v) => onPatch(t, { due_date: v })} /></td>}
                  {show("stage") && (
                    <td className="td border-l p-0 [&>div]:flex [&>div]:w-full">
                      <Popover className="w-44" trigger={({ toggle }) => (
                        <button onClick={toggle} className="flex h-9 w-full items-center justify-center text-[12px] font-semibold text-white" style={{ background: t.stage_color || "#475569" }}>{t.stage_name || "—"}</button>
                      )}>
                        {(close) => stages.map((s) => (
                          <MenuItem key={s.id} active={s.id === t.stage_id} onClick={() => { close(); const st = stages.find((x) => x.id === s.id); onPatch(t, { stage_id: s.id, stage_name: s.name, stage_color: s.color, ...(st?.is_done ? { progress: 100, completed: true } : {}) }); }}
                            icon={<span className="size-2.5 rounded-sm" style={{ background: s.color }} />}>{s.name}</MenuItem>
                        ))}
                      </Popover>
                    </td>
                  )}
                  {show("assignees") && <td className="td border-l"><div className="flex justify-center"><AvatarStack users={t.assignees} max={3} size="xs" /></div></td>}
                  {show("progress") && (
                    <td className="td border-l px-2.5 [&>div]:flex [&>div]:w-full">
                      <ProgressCell value={t.progress} onChange={(v) => onPatch(t, { progress: v, completed: v === 100 })} />
                    </td>
                  )}
                  {show("labels") && (
                    <td className="td border-l">
                      <div className="flex flex-wrap justify-center gap-1">
                        {t.labels.map((lb, i) => <span key={i} className="rounded px-1.5 text-[10px] font-medium leading-4 text-white" style={{ background: lb.color }}>{lb.name}</span>)}
                      </div>
                    </td>
                  )}
                  {shownFields.map((f) => (
                    <td key={f.id} className="td border-l px-1.5">
                      <CustomFieldInput compact field={f} value={t.custom[f.id]} onSave={(v) => onPatch(t, { custom_fields: { [f.id]: v }, custom: { ...t.custom, [f.id]: v ?? "" } })} />
                    </td>
                  ))}
                </tr>
              ))}
            </ListGroup>
          );
        })}
      </tbody>
    </table>
  );
}

function ListGroup({ list, rows, colCount, collapsed, onToggle, projectId, onCreated, children }: {
  list: Tasklist; rows: Task[]; colCount: number; collapsed: boolean; onToggle: () => void; projectId: string; onCreated: () => void; children: React.ReactNode;
}) {
  const canAdd = useAuth().can("tasks.create");
  const toast = useToast();
  const [title, setTitle] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const create = async () => {
    if (!title?.trim()) return setTitle(null);
    setSaving(true);
    try {
      await api.post(`/projects/${projectId}/tasks`, { title: title.trim(), tasklist_id: list.id });
      setTitle("");
      onCreated();
    } catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  return (
    <>
      <tr>
        <td colSpan={colCount} className="h-9 border-b border-border px-3">
          <button onClick={onToggle} className="flex items-center gap-1 font-semibold">
            {collapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}{list.name}<span className="font-normal text-muted">({rows.length})</span>
          </button>
        </td>
      </tr>
      {!collapsed && children}
      {!collapsed && canAdd && (
        <tr>
          <td />
          <td colSpan={colCount - 1} className="h-9 border-b border-border px-2">
            {title === null ? (
              <button onClick={() => setTitle("")} className="flex items-center gap-1.5 text-[13px] text-muted hover:text-primary"><Plus className="size-3.5" /><span className="underline decoration-dotted underline-offset-2">Add task</span></button>
            ) : (
              <input autoFocus disabled={saving} className="input h-7 max-w-lg" placeholder="Task title, then Enter (Esc to cancel)" value={title}
                onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") create(); if (e.key === "Escape") setTitle(null); }} onBlur={() => !title && setTitle(null)} />
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function DateCell({ value, onChange, overdue }: { value: string | null; onChange: (v: string | null) => void; overdue?: boolean }) {
  return (
    <label className={clsx("relative flex h-9 cursor-pointer items-center justify-center text-xs hover:bg-surface-3", overdue && "font-medium text-danger")}>
      {value ? shortDate(value) : <span className="text-transparent group-hover:text-subtle">+</span>}
      <input type="date" value={value || ""} onChange={(e) => onChange(e.target.value || null)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Date" />
    </label>
  );
}

function ProgressCell({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <Popover className="w-56 p-3" trigger={({ toggle }) => <button onClick={toggle} className="w-full" aria-label={`Progress ${value}%`}><ProgressBar value={value} /></button>}>
      {(close) => (
        <div className="space-y-2">
          <div className="flex justify-between text-xs"><span className="text-muted">Progress</span><span className="font-semibold">{v}%</span></div>
          <input type="range" min={0} max={100} step={5} value={v} onChange={(e) => setV(Number(e.target.value))} className="w-full accent-[var(--success)]" />
          <div className="flex gap-1">
            {[0, 25, 50, 75, 100].map((p) => <button key={p} onClick={() => setV(p)} className="flex-1 rounded bg-surface-3 py-0.5 text-[11px] hover:bg-border">{p}%</button>)}
          </div>
          <Button size="sm" className="w-full" onClick={() => { close(); if (v !== value) onChange(v); }}>Update</Button>
        </div>
      )}
    </Popover>
  );
}

/* ================= Board view ================= */

function TaskBoard({ tasks, stages, onPatch, onOpen, onAdd }: { tasks: Task[]; stages: Stage[]; onPatch: (t: Task, b: Record<string, unknown>) => void; onOpen: (t: Task) => void; onAdd: (stageId: string) => void }) {
  const canAdd = useAuth().can("tasks.create");
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const drop = (stage: Stage) => {
    const t = tasks.find((x) => x.id === dragId);
    setDragId(null); setOver(null);
    if (!t || t.stage_id === stage.id) return;
    onPatch(t, { stage_id: stage.id, stage_name: stage.name, stage_color: stage.color, ...(stage.is_done ? { completed: true, progress: 100 } : {}) });
  };
  return (
    <div className="flex h-full gap-3 overflow-x-auto bg-bg p-4 max-md:snap-x max-md:snap-mandatory max-md:px-3 max-md:py-3">
      {stages.map((s) => {
        const col = tasks.filter((t) => t.stage_id === s.id);
        return (
          <div key={s.id} onDragOver={(e) => { e.preventDefault(); setOver(s.id); }} onDragLeave={() => setOver((o) => (o === s.id ? null : o))} onDrop={() => drop(s)}
            className={clsx("flex w-72 shrink-0 flex-col rounded-lg bg-surface-3/70 transition max-md:w-[85vw] max-md:snap-center", over === s.id && "ring-2 ring-primary")}>
            <div className="flex h-10 items-center gap-2 px-3">
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
              <span className="font-semibold">{s.name}</span>
              <span className="text-xs text-muted">{col.length}</span>
              {canAdd && <button onClick={() => onAdd(s.id)} className="ml-auto rounded p-0.5 text-muted hover:bg-surface" aria-label={`Add task to ${s.name}`}><Plus className="size-4" /></button>}
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-2">
              {col.map((t) => (
                <div key={t.id} draggable onDragStart={() => setDragId(t.id)} onDragEnd={() => { setDragId(null); setOver(null); }} onClick={() => onOpen(t)}
                  className={clsx("cursor-pointer rounded-md border border-border bg-surface p-2.5 shadow-sm transition hover:border-primary/50", dragId === t.id && "opacity-40")}>
                  <div className="flex items-start gap-2">
                    <button onClick={(e) => { e.stopPropagation(); onPatch(t, { completed: !t.completed, progress: t.completed ? 0 : 100 }); }} className="mt-0.5 text-muted" aria-label="Toggle complete">
                      {t.completed ? <CircleCheck className="size-4 text-green-600" /> : <Circle className="size-4" />}
                    </button>
                    <span className={clsx("flex-1", t.completed && "text-muted line-through")}>{t.title}<TaskMarkers t={t} /></span>
                  </div>
                  {!!t.labels.length && <div className="mt-2 flex flex-wrap gap-1">{t.labels.map((l, i) => <span key={i} className="rounded px-1.5 text-[10px] font-medium leading-4 text-white" style={{ background: l.color }}>{l.name}</span>)}</div>}
                  {t.progress > 0 && t.progress < 100 && <ProgressBar value={t.progress} className="mt-2 h-1.5" showLabel={false} />}
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                    <span className="truncate">{t.tasklist_name}</span>
                    {t.subtask_count > 0 && <span>· {t.subtask_done}/{t.subtask_count}</span>}
                    {t.due_date && <span className={clsx("ml-auto", isOverdue(t.due_date, t.completed) && "text-danger")}>{shortDate(t.due_date)}</span>}
                    <span className={clsx(!t.due_date && "ml-auto")}><AvatarStack users={t.assignees} max={2} size="xs" /></span>
                  </div>
                </div>
              ))}
              {!col.length && <div className="rounded-md border border-dashed border-border-strong p-4 text-center text-xs text-subtle">Drop tasks here</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ================= Phone list view ================= */

function MobileTaskList({ lists, tasks, selected, setSelected, onPatch, onOpen }: {
  lists: Tasklist[]; tasks: Task[]; selected: string[]; setSelected: (s: string[]) => void; onPatch: (t: Task, b: Record<string, unknown>) => void; onOpen: (t: Task) => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggleSel = (id: string) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="pb-6">
      {lists.map((l) => {
        const rows = tasks.filter((t) => t.tasklist_id === l.id);
        return (
          <section key={l.id}>
            <button onClick={() => setCollapsed((c) => ({ ...c, [l.id]: !c[l.id] }))} className="sticky top-0 z-10 flex w-full items-center gap-1.5 border-b border-border bg-surface-2 px-3 py-2 text-left text-[13px] font-semibold">
              {collapsed[l.id] ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}{l.name}<span className="ml-auto text-xs font-normal text-subtle">{rows.length}</span>
            </button>
            {!collapsed[l.id] && (rows.length ? rows.map((t) => (
              <div key={t.id} className={clsx("flex items-start gap-3 border-b border-border px-3 py-2.5", selected.includes(t.id) && "bg-primary-soft/50")}
                onContextMenu={(e) => { e.preventDefault(); toggleSel(t.id); }}>
                <button onClick={() => onPatch(t, { completed: !t.completed, progress: t.completed ? 0 : 100 })} aria-label={t.completed ? "Mark incomplete" : "Mark complete"} className="-m-1 p-1 text-muted">
                  {t.completed ? <CircleCheck className="size-5 text-green-600" /> : <Circle className="size-5" />}
                </button>
                <button onClick={() => (selected.length ? toggleSel(t.id) : onOpen(t))} className="min-w-0 flex-1 text-left">
                  <div className={clsx("text-sm", t.completed && "text-muted line-through")}>{t.title}<TaskMarkers t={t} /></div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    {t.stage_name && <span className="flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: t.stage_color || "#475569" }} />{t.stage_name}</span>}
                    {t.due_date && <span className={clsx(isOverdue(t.due_date, t.completed) && "font-medium text-danger")}>Due {shortDate(t.due_date)}</span>}
                    {t.subtask_count > 0 && <span>{t.subtask_done}/{t.subtask_count} subtasks</span>}
                    {t.progress > 0 && t.progress < 100 && <span>{t.progress}%</span>}
                    {t.labels.map((lb, i) => <span key={i} className="rounded px-1.5 text-[10px] font-medium leading-4 text-white" style={{ background: lb.color }}>{lb.name}</span>)}
                  </div>
                </button>
                <input type="checkbox" aria-label={`Select ${t.title}`} className="mt-1 size-4 accent-[var(--primary)]" checked={selected.includes(t.id)} onChange={() => toggleSel(t.id)} />
                {!!t.assignees.length && <AvatarStack users={t.assignees} max={2} size="xs" />}
              </div>
            )) : <p className="border-b border-border px-3 py-3 text-xs text-subtle">No tasks</p>)}
          </section>
        );
      })}
    </div>
  );
}
