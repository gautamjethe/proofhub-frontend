"use client";
import { useAuth } from "@/components/providers/AuthProvider";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Diamond, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { shortDate, todayISO } from "@/lib/format";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { useUser } from "@/components/providers/AuthProvider";
import { Button, IconButton } from "@/components/ui/Button";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { MonthGrid, gridRange, type CalItem } from "@/components/calendar/MonthGrid";
import { EventModal, MilestoneModal } from "@/components/calendar/Modals";
import type { CalEvent, CalendarFeed, Milestone } from "@/lib/types";

const monthStart = (d = todayISO()) => `${d.slice(0, 7)}-01`;
const shiftMonth = (m: string, n: number) => { const d = new Date(`${m}T00:00:00`); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };

export default function ProjectCalendarPage() {
  const { project } = useProject();
  const { can } = useAuth();
  const me = useUser();
  const toast = useToast();
  const { openTask, version } = useUI();
  const [month, setMonth] = useState(monthStart());
  const { from, to } = gridRange(month);
  const feed = useApi<CalendarFeed>(`/projects/${project.id}/calendar?from=${from}&to=${to}`);
  const ms = useApi<{ milestones: Milestone[] }>(`/projects/${project.id}/milestones`);
  const [eventModal, setEventModal] = useState<{ event?: CalEvent; date?: string } | null>(null);
  const [msModal, setMsModal] = useState<{ milestone?: Milestone; date?: string } | null>(null);
  const [addOn, setAddOn] = useState<string | null>(null);
  const reloadAll = () => { feed.reload(); ms.reload(); };
  useSocketEvent<{ projectId: string; kind: string }>("module:changed", (e) => e.projectId === project.id && ["events", "milestones"].includes(e.kind) && reloadAll());
  useEffect(() => { if (version) feed.reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const onItem = (it: CalItem) => {
    if (it.kind === "task") openTask(it.item.id, feed.reload);
    else if (it.kind === "event") setEventModal({ event: it.item });
    else if (project.can_manage) setMsModal({ milestone: it.item });
  };
  const onDay = (d: string) => (project.can_manage ? setAddOn(d) : can("events.create") ? setEventModal({ date: d }) : undefined);
  const toggleMs = async (m: Milestone) => {
    ms.setData((x) => x && { milestones: x.milestones.map((y) => (y.id === m.id ? { ...y, completed: !m.completed } : y)) });
    try { await api.patch(`/milestones/${m.id}`, { completed: !m.completed }); feed.reload(); } catch (e) { toast.error(e); ms.reload(); }
  };
  const t0 = todayISO();

  return (
    <div className="flex h-full max-md:flex-col max-md:overflow-y-auto">
      <div className="flex min-w-0 flex-1 flex-col max-md:flex-none">
        <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 max-md:px-2 max-md:py-1.5">
          <CalendarDays className="size-4 text-muted max-md:hidden" /><h1 className="font-semibold max-md:hidden">Calendar</h1>
          <div className="ml-3 flex items-center max-md:ml-0">
            <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></IconButton>
            <span className="w-36 text-center font-medium max-sm:w-28">{new Date(`${month}T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
            <IconButton label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></IconButton>
          </div>
          <Button size="sm" variant="outline" onClick={() => setMonth(monthStart())}>Today</Button>
          <div className="ml-auto flex items-center gap-3 text-xs text-muted max-md:gap-1.5">
            <span className="flex items-center gap-1 max-lg:hidden"><span className="size-2 rotate-45 bg-amber-500" />Milestone</span>
            <span className="flex items-center gap-1 max-lg:hidden"><span className="h-2 w-3 rounded-sm bg-primary-soft ring-1 ring-primary/30" />Event</span>
            <span className="flex items-center gap-1 max-lg:hidden"><span className="size-1.5 rounded-full bg-muted" />Task due</span>
            {can("events.create") && <Button size="sm" onClick={() => setEventModal({ date: t0 })} aria-label="New event"><Plus className="size-3.5" /><span className="max-sm:hidden">Event</span></Button>}
            {project.can_manage && <Button size="sm" variant="outline" onClick={() => setMsModal({ date: t0 })} aria-label="New milestone"><Diamond className="size-3.5" /><span className="max-sm:hidden">Milestone</span></Button>}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3 max-md:flex-none max-md:overflow-visible max-md:p-2">
          <MonthGrid month={month} feed={feed.data} onDayClick={onDay} onItemClick={onItem} />
        </div>
      </div>

      <aside className="flex w-72 shrink-0 flex-col border-l border-border bg-surface-2 max-md:w-full max-md:border-l-0 max-md:border-t">
        <div className="flex h-12 items-center border-b border-border px-4"><h2 className="font-semibold">Milestones</h2></div>
        <ul className="flex-1 space-y-1 overflow-y-auto p-2">
          {ms.data?.milestones.map((m) => (
            <li key={m.id} className="flex items-start gap-2 rounded-md p-2 hover:bg-surface-3">
              <input type="checkbox" aria-label="Complete milestone" disabled={!project.can_manage} checked={m.completed} onChange={() => toggleMs(m)} className="mt-0.5 accent-[var(--success)]" />
              <button className="min-w-0 flex-1 text-left" onClick={() => project.can_manage && setMsModal({ milestone: m })} disabled={!project.can_manage}>
                <div className={clsx("truncate text-[13px] font-medium", m.completed && "text-muted line-through")}>{m.title}</div>
                <div className={clsx("text-xs", !m.completed && m.due_date < t0 ? "text-danger" : "text-subtle")}>{!m.completed && m.due_date < t0 ? "Overdue · " : ""}{shortDate(m.due_date)}</div>
              </button>
            </li>
          ))}
          {ms.data && !ms.data.milestones.length && <li className="p-4 text-center text-xs text-subtle">No milestones yet{project.can_manage ? ". Add key delivery dates to track them on reports and the Gantt." : "."}</li>}
        </ul>
      </aside>

      {addOn && (
        <div className="fixed inset-0 z-40" onClick={() => setAddOn(null)}>
          <div className="absolute left-1/2 top-1/3 -translate-x-1/2" onClick={(e) => e.stopPropagation()}>
            <Popover open trigger={() => <span />} onOpenChange={(o) => !o && setAddOn(null)}>
              <div className="px-2.5 py-1 text-xs text-muted">{shortDate(addOn)}</div>
              <MenuItem icon={<Plus />} onClick={() => { setEventModal({ date: addOn }); setAddOn(null); }}>Add event</MenuItem>
              <MenuItem icon={<Diamond />} onClick={() => { setMsModal({ date: addOn }); setAddOn(null); }}>Add milestone</MenuItem>
            </Popover>
          </div>
        </div>
      )}
      {eventModal && <EventModal projectId={project.id} event={eventModal.event} date={eventModal.date} canDelete={!eventModal.event || eventModal.event.created_by === me.id || project.can_manage}
        onClose={() => setEventModal(null)} onSaved={reloadAll} />}
      {msModal && <MilestoneModal projectId={project.id} milestone={msModal.milestone} date={msModal.date} onClose={() => setMsModal(null)} onSaved={reloadAll} />}
    </div>
  );
}
