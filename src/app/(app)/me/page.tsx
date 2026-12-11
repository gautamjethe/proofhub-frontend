"use client";
import clsx from "clsx";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity, Bookmark, CalendarDays, CircleCheck, Circle, Clock, EllipsisVertical, Folder, ListChecks, Megaphone, Pin, Plus,
  RefreshCw, Settings, Star, StickyNote, Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { dayHeading, formatMinutes, greeting, isOverdue, relTime, shortDate } from "@/lib/format";
import { useAuth, useUser } from "@/components/providers/AuthProvider";
import { useUI } from "@/components/providers/UIProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { Card, CountBadge, EmptyState, Tabs, Spinner, RecencyTag } from "@/components/ui/misc";
import { Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import type { Task } from "@/lib/types";

type DashProject = { id: string; title: string; start_date: string | null; end_date: string | null; color: string | null; starred: boolean; touched_at: string };
type Dashboard = {
  counts: { my_tasks: number; today: number; overdue: number; upcoming: number; stickies: number; bookmarks: number };
  projects: { recent: DashProject[]; starred: DashProject[] };
  agenda: { overdue: Task[]; today: Task[]; upcoming: Task[] };
  my_tasks: Task[];
  my_time: { id: string; log_date: string; duration_minutes: number; description: string | null; project_id: string; project_title: string; project_color: string | null }[];
};
type Announcement = { id: string; title: string; body: string | null; pinned: boolean; created_at: string; full_name: string; avatar_color: string | null };

const WIDGETS = [
  { id: "announcements", label: "Announcements" },
  { id: "shortcuts", label: "My shortcuts" },
  { id: "projects", label: "My projects" },
  { id: "agenda", label: "Agenda" },
  { id: "tasks", label: "My tasks" },
  { id: "time", label: "My logged time" },
] as const;
type WidgetId = (typeof WIDGETS)[number]["id"];

function useWidgetPrefs() {
  const [hidden, setHidden] = useState<WidgetId[]>([]);
  useEffect(() => { try { setHidden(JSON.parse(localStorage.getItem("wh-widgets-hidden") || "[]")); } catch { /* ignore */ } }, []);
  const toggle = (id: WidgetId) => setHidden((h) => {
    const next = h.includes(id) ? h.filter((x) => x !== id) : [...h, id];
    localStorage.setItem("wh-widgets-hidden", JSON.stringify(next));
    return next;
  });
  return { hidden, toggle };
}

function MeDashboard() {
  const user = useUser();
  const { version } = useUI();
  const { data, reload } = useApi<Dashboard>("/me/dashboard");
  const { hidden, toggle } = useWidgetPrefs();
  const [showWidgets, setShowWidgets] = useState(false);
  useEffect(() => { if (version) reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = (id: WidgetId) => !hidden.includes(id);

  return (
    <div className="h-full overflow-y-auto bg-gradient-to-b from-[#dfe8f7] via-bg to-bg dark:from-[#1a2233]">
      <div className="mx-auto max-w-[1180px] px-6 pb-10 pt-8 max-md:px-3 max-md:pb-6 max-md:pt-5">
        <div className="mb-5 flex items-center justify-center gap-3">
          <Avatar user={user} size="xl" className="max-sm:hidden" />
          <h1 className="text-2xl font-normal max-sm:text-xl">{greeting(user.timezone)}, <span className="font-semibold">{user.full_name.split(" ")[0]}!</span></h1>
        </div>
        <div className="mx-auto mb-5 flex max-w-[1180px] items-center gap-2 rounded-lg bg-surface px-3 shadow-sm">
          <button onClick={() => window.dispatchEvent(new Event("wh:open-palette"))} className="h-10 flex-1 text-left text-[13px] italic text-subtle">
            <span className="max-md:hidden">Jump to a project/person/bookmark (⌘+J)</span><span className="md:hidden">Search projects and people…</span>
          </button>
          <Button size="sm" variant="ghost" onClick={() => setShowWidgets(true)}><Settings className="size-3.5" /><span className="max-sm:hidden">Widgets</span></Button>
        </div>

        <div className="grid grid-cols-1 gap-4 max-md:gap-3 lg:grid-cols-2">
          {show("announcements") && <AnnouncementsWidget />}
          {show("shortcuts") && <ShortcutsWidget counts={data?.counts} />}
          {show("projects") && <ProjectsWidget data={data} reload={reload} />}
          {show("agenda") && <AgendaWidget data={data} reload={reload} />}
          {show("tasks") && <MyTasksWidget data={data} reload={reload} />}
          {show("time") && <MyTimeWidget data={data} reload={reload} />}
        </div>
        {hidden.length === WIDGETS.length && (
          <EmptyState title="All widgets are hidden" action={<Button variant="outline" onClick={() => setShowWidgets(true)}>Choose widgets</Button>} />
        )}
      </div>
      {showWidgets && (
        <Modal title="Widgets" onClose={() => setShowWidgets(false)} width="max-w-xs">
          <div className="space-y-1">
            {WIDGETS.map((w) => (
              <label key={w.id} className="flex items-center gap-2.5 rounded px-1 py-1.5 hover:bg-surface-3">
                <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={show(w.id)} onChange={() => toggle(w.id)} />
                {w.label}
              </label>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function MePage() {
  return <Suspense><MeDashboard /></Suspense>;
}

/* ---------------- Announcements ---------------- */
function AnnouncementsWidget() {
  const { isOwner, isExternal, can } = useAuth();
  const canManage = can("announcements.post");
  const toast = useToast();
  const params = useSearchParams();
  const { data, reload } = useApi<{ announcements: Announcement[] }>(isOwner || isExternal ? null : "/announcements");
  const [composer, setComposer] = useState(params.get("announce") === "1" && canManage);
  const [form, setForm] = useState({ title: "", body: "" });
  const [saving, setSaving] = useState(false);
  useSocketEvent("announcement:new", () => reload());
  // Announcements are for the team; clients and guests don't get them.
  if (isExternal) return null;

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      await api.post("/announcements", { title: form.title.trim(), body: form.body.trim() || undefined });
      setForm({ title: "", body: "" });
      setComposer(false);
      reload();
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };

  const items = data?.announcements || [];
  return (
    <Card
      title="Announcements" icon={<Megaphone />} className="h-[320px] !bg-announce max-sm:h-auto max-sm:max-h-[420px]"
      actions={canManage && !isOwner && <Button size="sm" variant="outline" onClick={() => setComposer(true)}><Plus className="size-3.5" />Add</Button>}
      bodyClass="overflow-y-auto"
    >
      {isOwner ? (
        <EmptyState icon={<Megaphone />} title="Company announcements" body="Announcements are posted by each company's admins and appear on their team's dashboard." />
      ) : items.length ? (
        <ul className="divide-y divide-black/5 dark:divide-white/5">
          {items.map((a) => (
            <li key={a.id} className="group flex gap-2.5 px-3 py-2.5">
              <Avatar user={a} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 font-semibold">{a.pinned && <Pin className="size-3 text-amber-600" />}{a.title}</div>
                {a.body && <p className="mt-0.5 whitespace-pre-wrap text-[13px] text-muted">{a.body}</p>}
                <div className="mt-1 text-xs text-subtle">{a.full_name} · {relTime(a.created_at)}</div>
              </div>
              {canManage && (
                <Popover align="right" trigger={({ toggle }) => <IconButton label="Announcement actions" onClick={toggle} className="opacity-0 group-hover:opacity-100"><EllipsisVertical className="size-4" /></IconButton>}>
                  {(close) => (
                    <>
                      <MenuItem icon={<Pin />} onClick={() => { close(); api.patch(`/announcements/${a.id}`, { pinned: !a.pinned }).then(reload).catch(toast.error); }}>{a.pinned ? "Unpin" : "Pin to top"}</MenuItem>
                      <MenuItem icon={<Trash2 />} danger onClick={() => { close(); api.del(`/announcements/${a.id}`).then(reload).catch(toast.error); }}>Delete</MenuItem>
                    </>
                  )}
                </Popover>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<Megaphone />} title="" body="Make announcements to appreciate teams, wish on birthdays, or share important information" />
      )}
      {composer && (
        <Modal title="New announcement" onClose={() => setComposer(false)}
          footer={<><Button variant="ghost" onClick={() => setComposer(false)}>Cancel</Button><Button type="submit" form="announce-form" loading={saving}>Post</Button></>}>
          <form id="announce-form" onSubmit={post} className="space-y-3">
            <input className="input" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus required maxLength={200} />
            <textarea className="input" rows={5} placeholder="Share the news…" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </form>
        </Modal>
      )}
    </Card>
  );
}

/* ---------------- Shortcuts ---------------- */
function ShortcutsWidget({ counts }: { counts?: Dashboard["counts"] }) {
  const dock = (p: string) => window.dispatchEvent(new CustomEvent("wh:open-dock", { detail: p }));
  const tiles: { label: string; icon: React.ReactNode; href?: string; onClick?: () => void; badge?: number }[] = [
    { label: "My tasks", icon: <ListChecks />, href: "/everything?mine=1", badge: counts?.my_tasks },
    { label: "My events & milestones", icon: <CalendarDays />, onClick: () => dock("calendar") },
    { label: "My logged time", icon: <Clock />, href: "/time" },
    { label: "My activities", icon: <Activity />, href: "/activity" },
    { label: "Stickies", icon: <StickyNote />, onClick: () => dock("stickies") },
    { label: "Bookmarks", icon: <Bookmark />, onClick: () => dock("bookmarks") },
  ];
  const cls = "relative flex flex-col items-center justify-center gap-2 rounded-lg bg-surface-2 p-3 text-center text-[13px] transition hover:bg-surface-3 [&>svg]:size-6 [&>svg]:stroke-[1.5]";
  return (
    <Card title="My shortcuts" icon={<Bookmark />} className="h-[320px] max-sm:h-auto" bodyClass="grid grid-cols-3 grid-rows-2 gap-2 p-2 max-sm:grid-cols-2 max-sm:grid-rows-none">
      {tiles.map((t) => {
        const inner = (<>{t.icon}<span>{t.label}</span>{!!t.badge && <CountBadge n={t.badge} className="absolute right-[calc(50%-26px)] top-[calc(50%-34px)]" />}</>);
        return t.href
          ? <Link key={t.label} href={t.href} className={cls}>{inner}</Link>
          : <button key={t.label} onClick={t.onClick} className={cls}>{inner}</button>;
      })}
    </Card>
  );
}

/* ---------------- My projects ---------------- */
function ProjectsWidget({ data, reload }: { data: Dashboard | null; reload: () => void }) {
  const [tab, setTab] = useState<"recent" | "starred">("recent");
  const toast = useToast();
  const list = data ? data.projects[tab] : null;
  const star = async (p: DashProject) => {
    try { await (p.starred ? api.del(`/projects/${p.id}/star`) : api.post(`/projects/${p.id}/star`)); reload(); } catch (e) { toast.error(e); }
  };
  return (
    <Card title="My projects" icon={<Folder />} className="h-[340px]" bodyClass="overflow-y-auto"
      actions={<>
        <IconButton label="Refresh" onClick={reload}><RefreshCw className="size-3.5" /></IconButton>
        <Tabs value={tab} onChange={setTab} tabs={[{ value: "recent", label: "Recent" }, { value: "starred", label: "Starred" }]} />
      </>}>
      {!list ? <div className="p-6 text-center"><Spinner /></div> : list.length ? (
        <table className="w-full">
          <thead className="sticky top-0 bg-surface"><tr><th className="th w-8" /><th className="th">Title</th><th className="th w-24 text-center max-sm:hidden">Start</th><th className="th w-24 text-center">End</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="hover:bg-surface-2">
                <td className="td text-center"><button onClick={() => star(p)} aria-label={p.starred ? "Unstar" : "Star"}><Star className={clsx("size-4", p.starred ? "fill-amber-400 text-amber-400" : "text-subtle")} /></button></td>
                <td className="td"><Link href={`/projects/${p.id}/tasks`} className="hover:text-primary">{p.title}</Link> <RecencyTag iso={p.touched_at} /></td>
                <td className="td text-center text-xs max-sm:hidden">{shortDate(p.start_date)}</td>
                <td className="td text-center text-xs">{shortDate(p.end_date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <EmptyState icon={<Star />} title={tab === "starred" ? "No starred projects" : "No projects yet"} body={tab === "starred" ? "Star projects to keep them handy." : "Projects you're assigned to will show up here."} />}
    </Card>
  );
}

/* ---------------- Agenda ---------------- */
function TaskLine({ t, onToggle }: { t: Task; onToggle: (t: Task) => void }) {
  const { openTask } = useUI();
  return (
    <li className="flex items-start gap-2.5 border-b border-border px-3 py-2 last:border-0 hover:bg-surface-2">
      <button onClick={() => onToggle(t)} className="mt-0.5 text-muted hover:text-green-600" aria-label="Complete task">
        {t.completed ? <CircleCheck className="size-4 text-green-600" /> : <Circle className="size-4" />}
      </button>
      <button onClick={() => openTask(t.id)} className="min-w-0 flex-1 text-left">
        <div className={clsx("truncate", t.completed && "text-muted line-through")}>{t.title}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
          <span className="size-2 rounded-full" style={{ background: t.project_color || "#6366f1" }} />
          <span className="truncate">{t.project_title}</span>
          {t.subtask_count > 0 && <span className="text-subtle">· {t.subtask_done}/{t.subtask_count}</span>}
          {t.due_date && <span className={clsx("ml-auto shrink-0", isOverdue(t.due_date, t.completed) && "text-danger")}>{shortDate(t.due_date)}</span>}
        </div>
      </button>
    </li>
  );
}

function useToggle(reload: () => void) {
  const toast = useToast();
  return async (t: Task) => {
    try { await api.patch(`/tasks/${t.id}`, { completed: !t.completed }); reload(); } catch (e) { toast.error(e); }
  };
}

function AgendaWidget({ data, reload }: { data: Dashboard | null; reload: () => void }) {
  const [tab, setTab] = useState<"overdue" | "today" | "upcoming">("today");
  const toggle = useToggle(reload);
  const list = data?.agenda[tab];
  const label = (k: typeof tab, txt: string) => (<span className="relative">{txt}{!!data?.agenda[k].length && <CountBadge n={data.agenda[k].length} className={clsx("absolute -right-3 -top-2", k === "overdue" && "bg-red-500")} />}</span>);
  return (
    <Card title="Agenda" icon={<CalendarDays />} className="h-[340px]" bodyClass="overflow-y-auto"
      actions={<Tabs value={tab} onChange={setTab} tabs={[{ value: "overdue", label: label("overdue", "Overdue") }, { value: "today", label: label("today", "Today") }, { value: "upcoming", label: label("upcoming", "Upcoming") }]} />}>
      {!list ? <div className="p-6 text-center"><Spinner /></div> : list.length ? (
        <ul>{list.map((t) => <TaskLine key={t.id} t={t} onToggle={toggle} />)}</ul>
      ) : <EmptyState icon={<CircleCheck />} title={tab === "overdue" ? "Nothing overdue" : tab === "today" ? "Nothing due today" : "Nothing upcoming"} />}
    </Card>
  );
}

/* ---------------- My tasks ---------------- */
function MyTasksWidget({ data, reload }: { data: Dashboard | null; reload: () => void }) {
  const toggle = useToggle(reload);
  const groups: [string, Task[]][] = [];
  for (const t of data?.my_tasks || []) {
    const key = !t.due_date ? "No due date" : isOverdue(t.due_date) ? "Overdue" : dayHeading(t.due_date) === "Today" ? "Due today" : `Due ${shortDate(t.due_date)}`;
    const g = groups.find(([k]) => k === key);
    if (g) g[1].push(t); else groups.push([key, [t]]);
  }
  return (
    <Card title="My tasks" icon={<ListChecks />} className="h-[380px]" bodyClass="overflow-y-auto"
      actions={<><Link href="/everything?mine=1" className="px-1 text-xs text-primary hover:underline">View all</Link><IconButton label="Refresh" onClick={reload}><RefreshCw className="size-3.5" /></IconButton></>}>
      {!data ? <div className="p-6 text-center"><Spinner /></div> : groups.length ? groups.map(([k, list]) => (
        <div key={k}>
          <div className="sticky top-0 z-[1] bg-surface-2 px-3 py-1 text-xs font-semibold text-muted">{k} <span className="font-normal">({list.length})</span></div>
          <ul>{list.map((t) => <TaskLine key={t.id} t={t} onToggle={toggle} />)}</ul>
        </div>
      )) : <EmptyState icon={<ListChecks />} title="No open tasks" body="Tasks assigned to you will appear here." />}
    </Card>
  );
}

/* ---------------- My logged time ---------------- */
function MyTimeWidget({ data, reload }: { data: Dashboard | null; reload: () => void }) {
  const { openAddTime } = useUI();
  const byProject: Record<string, { title: string; color: string | null; id: string; days: Record<string, number> }> = {};
  for (const l of data?.my_time || []) {
    const p = (byProject[l.project_id] ||= { title: l.project_title, color: l.project_color, id: l.project_id, days: {} });
    p.days[l.log_date] = (p.days[l.log_date] || 0) + l.duration_minutes;
  }
  return (
    <Card title="My logged time" icon={<Clock />} className="h-[380px]" bodyClass="overflow-y-auto"
      actions={<><Link href="/time" className="px-1 text-xs text-primary hover:underline">View all</Link><IconButton label="Add time" onClick={() => openAddTime({ onSaved: reload })}><Plus className="size-4" /></IconButton></>}>
      {!data ? <div className="p-6 text-center"><Spinner /></div> : Object.values(byProject).length ? Object.values(byProject).map((p) => (
        <div key={p.id} className="border-b border-border">
          <div className="flex items-center gap-2 bg-surface-2 px-3 py-1.5 text-xs font-semibold">
            <span className="size-2 rounded-full" style={{ background: p.color || "#6366f1" }} />
            <Link href={`/projects/${p.id}/time`} className="hover:text-primary">{p.title} – Timesheet</Link>
            <button onClick={() => openAddTime({ projectId: p.id, onSaved: reload })} className="ml-auto rounded p-0.5 text-muted hover:bg-surface-3" aria-label={`Add time to ${p.title}`}><Plus className="size-3.5" /></button>
          </div>
          <ul>
            {Object.entries(p.days).slice(0, 5).map(([d, m]) => (
              <li key={d} className="flex px-3 py-1.5 text-[13px]"><span className="text-muted">{dayHeading(d)}</span><span className="ml-auto font-medium">{formatMinutes(m)}</span></li>
            ))}
          </ul>
        </div>
      )) : <EmptyState icon={<Clock />} title="No time logged yet" action={<Button size="sm" onClick={() => openAddTime({ onSaved: reload })}><Plus className="size-3.5" />Add time</Button>} />}
    </Card>
  );
}
