"use client";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Bookmark, CalendarDays, ChevronLeft, ChevronRight, EllipsisVertical, Megaphone, Plus, Star, StickyNote, Timer, Trash2 } from "lucide-react";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { relTime, todayISO } from "@/lib/format";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import type { Notification, ProjectListItem, Task } from "@/lib/types";
import { TimerPanel, useTimer, formatElapsed } from "./Timer";
import { PanelHeader } from "./PanelHeader";

type Panel = "notifications" | "stickies" | "bookmarks" | "calendar" | "timer";

function DockButton({ label, active, onClick, children, dot, className }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode; dot?: boolean; className?: string }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} aria-pressed={active}
      className={clsx("relative flex size-8 items-center justify-center rounded-lg transition [&>svg]:size-[17px]", active ? "bg-primary-soft text-primary" : "hover:bg-surface-3", className)}>
      {children}
      {dot && <span className="absolute right-1 top-1 size-2 rounded-full bg-red-500 ring-2 ring-surface" />}
    </button>
  );
}

export function RightDock() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const router = useRouter();
  const timer = useTimer();
  const notes = useApi<{ notifications: Notification[]; unread: number }>("/notifications");
  useSocketEvent("notification:new", () => notes.reload());

  useEffect(() => {
    const fn = (e: Event) => setPanel((e as CustomEvent<Panel>).detail);
    window.addEventListener("wh:open-dock", fn);
    return () => window.removeEventListener("wh:open-dock", fn);
  }, []);

  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p));
  return (
    <>
      {/* Phones: the dock lives at the right end of the top bar (AppShell reserves the space). */}
      <div className="fixed right-1.5 top-[env(safe-area-inset-top)] z-30 flex h-12 items-center md:hidden">
        <button onClick={() => toggle("notifications")} aria-label="Notifications" className="relative flex size-9 items-center justify-center rounded-lg text-rail-text hover:bg-white/10 hover:text-white">
          <Bell className="size-[18px]" />{!!notes.data?.unread && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-red-500 ring-2 ring-rail" />}
        </button>
        <button onClick={() => toggle("timer")} aria-label="Timer" className={clsx("flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg px-1.5 hover:bg-white/10", timer.running ? "text-green-400" : "text-rail-text hover:text-white")}>
          <Timer className="size-[18px]" />{timer.running && <span className="text-[11px] font-semibold tabular-nums">{formatElapsed(timer.elapsed, true)}</span>}
        </button>
        <Popover align="right" trigger={({ toggle: t }) => <button onClick={t} aria-label="More tools" className="flex size-9 items-center justify-center rounded-lg text-rail-text hover:bg-white/10 hover:text-white"><EllipsisVertical className="size-[18px]" /></button>}>
          {(close) => <>
            <MenuItem icon={<StickyNote />} onClick={() => { close(); setPanel("stickies"); }}>Stickies</MenuItem>
            <MenuItem icon={<Bookmark />} onClick={() => { close(); setPanel("bookmarks"); }}>Bookmarks</MenuItem>
            <MenuItem icon={<CalendarDays />} onClick={() => { close(); setPanel("calendar"); }}>Calendar</MenuItem>
            <MenuItem icon={<Megaphone />} onClick={() => { close(); router.push("/me"); }}>Announcements</MenuItem>
          </>}
        </Popover>
      </div>
      <aside className="hidden w-12 shrink-0 md:flex md:flex-col items-center gap-1.5 border-l border-border bg-surface py-2.5" aria-label="Utilities">
        <DockButton label="Notifications" active={panel === "notifications"} onClick={() => toggle("notifications")} dot={!!notes.data?.unread} className="text-text"><Bell /></DockButton>
        <DockButton label="Stickies" active={panel === "stickies"} onClick={() => toggle("stickies")} className="text-amber-500"><StickyNote /></DockButton>
        <DockButton label="Bookmarks" active={panel === "bookmarks"} onClick={() => toggle("bookmarks")} className="text-blue-500"><Bookmark /></DockButton>
        <DockButton label="Announcements" active={false} onClick={() => router.push("/me")} className="text-muted"><Megaphone /></DockButton>
        <DockButton label="Calendar" active={panel === "calendar"} onClick={() => toggle("calendar")} className="text-red-500"><CalendarDays /></DockButton>
        <DockButton label="Timer" active={panel === "timer"} onClick={() => toggle("timer")} className={timer.running ? "text-green-600" : "text-muted"}><Timer /></DockButton>
        {timer.running && <span className="text-[9px] font-semibold tabular-nums text-green-600">{formatElapsed(timer.elapsed, true)}</span>}
      </aside>
      {panel && (
        <div className="anim-drawer fixed bottom-2 right-14 top-2 z-30 flex w-80 flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl max-md:inset-0 max-md:z-50 max-md:w-auto max-md:rounded-none max-md:border-0 max-md:pb-[env(safe-area-inset-bottom)] max-md:pt-[env(safe-area-inset-top)]">
          {panel === "notifications" && <NotificationsPanel data={notes.data} reload={notes.reload} onClose={() => setPanel(null)} />}
          {panel === "stickies" && <StickiesPanel onClose={() => setPanel(null)} />}
          {panel === "bookmarks" && <BookmarksPanel onClose={() => setPanel(null)} />}
          {panel === "calendar" && <CalendarPanel onClose={() => setPanel(null)} />}
          {panel === "timer" && <TimerPanel timer={timer} onClose={() => setPanel(null)} />}
        </div>
      )}
    </>
  );
}

function NotificationsPanel({ data, reload, onClose }: { data: { notifications: Notification[]; unread: number } | null; reload: () => void; onClose: () => void }) {
  const router = useRouter();
  const open = async (n: Notification) => {
    if (!n.read_at) await api.post("/notifications/read", { ids: [n.id] }).catch(() => {});
    reload();
    if (n.link) { onClose(); router.push(n.link); }
  };
  return (
    <>
      <PanelHeader title="Notifications" onClose={onClose}
        actions={!!data?.unread && <button className="text-xs text-primary hover:underline" onClick={() => api.post("/notifications/read").then(reload)}>Mark all read</button>} />
      <div className="flex-1 overflow-y-auto">
        {data?.notifications.map((n) => (
          <button key={n.id} onClick={() => open(n)} className={clsx("flex w-full gap-2 border-b border-border px-3 py-2.5 text-left hover:bg-surface-2", !n.read_at && "bg-primary-soft/40")}>
            <span className={clsx("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} />
            <span className="flex-1 text-[13px]">{n.title}</span>
            <span className="text-xs text-subtle">{relTime(n.created_at)}</span>
          </button>
        ))}
        {!data?.notifications.length && <div className="p-8 text-center text-[13px] text-subtle">You&apos;re all caught up</div>}
      </div>
    </>
  );
}

const STICKY_BG: Record<string, string> = {
  yellow: "bg-yellow-100 dark:bg-yellow-900/40", green: "bg-green-100 dark:bg-green-900/40", blue: "bg-blue-100 dark:bg-blue-900/40",
  pink: "bg-pink-100 dark:bg-pink-900/40", purple: "bg-purple-100 dark:bg-purple-900/40",
};

function StickiesPanel({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const { data, setData, reload } = useApi<{ stickies: { id: string; body: string; color: string; updated_at: string }[] }>("/stickies");
  const add = async () => {
    try { await api.post("/stickies", { body: "", color: "yellow" }); reload(); } catch (e) { toast.error(e); }
  };
  const save = (id: string, body: string) => api.patch(`/stickies/${id}`, { body }).catch(toast.error);
  const recolor = (id: string, color: string) => {
    setData((d) => d && { stickies: d.stickies.map((s) => (s.id === id ? { ...s, color } : s)) });
    api.patch(`/stickies/${id}`, { color }).catch(toast.error);
  };
  const remove = (id: string) => {
    setData((d) => d && { stickies: d.stickies.filter((s) => s.id !== id) });
    api.del(`/stickies/${id}`).catch(toast.error);
  };
  return (
    <>
      <PanelHeader title="Stickies" onClose={onClose} actions={<button onClick={add} className="rounded p-1 text-primary hover:bg-surface-3" aria-label="New sticky"><Plus className="size-4" /></button>} />
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {data?.stickies.map((s) => (
          <div key={s.id} className={clsx("group rounded-lg p-2", STICKY_BG[s.color] || STICKY_BG.yellow)}>
            <textarea defaultValue={s.body} autoFocus={!s.body} placeholder="Write something…" rows={3}
              onBlur={(e) => e.target.value !== s.body && save(s.id, e.target.value)}
              className="w-full resize-none bg-transparent text-[13px] outline-none placeholder:text-black/30 dark:placeholder:text-white/30" />
            <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
              {Object.keys(STICKY_BG).map((c) => (
                <button key={c} onClick={() => recolor(s.id, c)} aria-label={c} className={clsx("size-3.5 rounded-full border border-black/10", STICKY_BG[c])} />
              ))}
              <button onClick={() => remove(s.id)} className="ml-auto rounded p-0.5 text-muted hover:text-danger" aria-label="Delete sticky"><Trash2 className="size-3.5" /></button>
            </div>
          </div>
        ))}
        {data && !data.stickies.length && <div className="p-6 text-center text-[13px] text-subtle">Private notes only you can see. Click + to add one.</div>}
      </div>
    </>
  );
}

function BookmarksPanel({ onClose }: { onClose: () => void }) {
  const { data } = useApi<{ projects: ProjectListItem[] }>("/projects?view=starred");
  return (
    <>
      <PanelHeader title="Bookmarks" onClose={onClose} />
      <div className="flex-1 overflow-y-auto p-1.5">
        {data?.projects.map((p) => (
          <Link key={p.id} href={`/projects/${p.id}/tasks`} onClick={onClose} className="flex items-center gap-2 rounded-md px-2.5 py-2 hover:bg-surface-3">
            <Star className="size-4 fill-amber-400 text-amber-400" />
            <span className="truncate">{p.title}</span>
          </Link>
        ))}
        {data && !data.projects.length && <div className="p-6 text-center text-[13px] text-subtle">Star a project to pin it here.</div>}
      </div>
    </>
  );
}

function CalendarPanel({ onClose }: { onClose: () => void }) {
  const { openTask } = useUI();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(todayISO());
  const { data } = useApi<{ tasks: Task[] }>("/tasks?assignee_id=me&status=open&limit=500");
  const byDate: Record<string, Task[]> = {};
  for (const t of data?.tasks || []) if (t.due_date) (byDate[t.due_date] ||= []).push(t);
  const first = new Date(cursor);
  const startPad = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const iso = (d: number) => `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return (
    <>
      <PanelHeader title="Calendar" onClose={onClose} />
      <div className="p-3">
        <div className="mb-2 flex items-center">
          <span className="font-medium">{cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
          <button className="ml-auto rounded p-1 hover:bg-surface-3" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft className="size-4" /></button>
          <button className="rounded p-1 hover:bg-surface-3" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight className="size-4" /></button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center text-[11px]">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <div key={i} className="py-1 text-subtle">{d}</div>)}
          {Array.from({ length: startPad }).map((_, i) => <div key={`p${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const d = iso(i + 1);
            const has = byDate[d]?.length;
            return (
              <button key={d} onClick={() => setSelected(d)}
                className={clsx("relative flex h-8 items-center justify-center rounded-md", d === selected ? "bg-primary text-white" : d === todayISO() ? "font-bold text-primary" : "hover:bg-surface-3")}>
                {i + 1}
                {has ? <span className={clsx("absolute bottom-1 size-1 rounded-full", d === selected ? "bg-white" : d < todayISO() ? "bg-red-500" : "bg-primary")} /> : null}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto border-t border-border p-2">
        <div className="px-1.5 pb-1 text-xs font-medium text-muted">Due {selected === todayISO() ? "today" : selected}</div>
        {(byDate[selected] || []).map((t) => (
          <button key={t.id} onClick={() => openTask(t.id)} className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-surface-3">
            <div className="truncate">{t.title}</div>
            <div className="truncate text-xs text-subtle">{t.project_title}</div>
          </button>
        ))}
        {!byDate[selected]?.length && <div className="px-2 py-4 text-center text-xs text-subtle">Nothing due</div>}
      </div>
    </>
  );
}
