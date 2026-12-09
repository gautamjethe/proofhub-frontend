"use client";
import { useState } from "react";
import { Bell, BellOff, BellPlus, Eye, EyeOff, UserPlus, X } from "lucide-react";
import { api } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Popover } from "@/components/ui/Popover";
import { UserPicker } from "@/components/ui/UserPicker";
import { useToast } from "@/components/providers/ToastProvider";
import { useUser } from "@/components/providers/AuthProvider";
import type { TaskDetail, TaskReminder, UserLite } from "@/lib/types";

/** Followers get comment and status notifications without being assignees. */
export function TaskFollowers({ task, members, onChange }: { task: TaskDetail; members: UserLite[]; onChange: (f: { followers: UserLite[]; following: boolean }) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<{ followers: UserLite[]; following: boolean }>) => {
    setBusy(true);
    try { onChange(await fn()); } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const toggleSelf = () => run(() => (task.following ? api.del(`/tasks/${task.id}/follow`) : api.post(`/tasks/${task.id}/follow`)));
  const setFollowers = (ids: string[]) => run(() => api.put(`/tasks/${task.id}/followers`, { user_ids: ids }));

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {task.followers.map((f) => (
        <span key={f.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface-3 py-0.5 pl-0.5 pr-2 text-xs">
          <Avatar user={f} size="xs" />{f.full_name}
          {task.can_edit && (
            <button onClick={() => setFollowers(task.followers.filter((x) => x.id !== f.id).map((x) => x.id))} aria-label={`Remove ${f.full_name}`} className="text-subtle hover:text-text"><X className="size-3" /></button>
          )}
        </span>
      ))}
      {task.can_edit && (
        <Popover className="w-72 p-2" trigger={({ toggle }) => (
          <button onClick={toggle} className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-border-strong px-2 text-xs text-muted hover:text-text"><UserPlus className="size-3" />Add</button>
        )}>
          <UserPicker users={members} value={task.followers.map((f) => f.id)} onChange={setFollowers} max={220} />
        </Popover>
      )}
      <button onClick={toggleSelf} disabled={busy} className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs text-primary hover:bg-primary-soft disabled:opacity-60">
        {task.following ? <><EyeOff className="size-3" />Unfollow</> : <><Eye className="size-3" />Follow</>}
      </button>
    </div>
  );
}

const PRESETS: { label: string; offset_days: number }[] = [
  { label: "On the due date", offset_days: 0 },
  { label: "1 day before", offset_days: 1 },
  { label: "2 days before", offset_days: 2 },
  { label: "1 week before", offset_days: 7 },
];

function describe(r: TaskReminder) {
  const when = r.remind_at
    ? new Date(r.remind_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : "waiting for a due date";
  if (r.offset_days === null) return when;
  const rel = r.offset_days === 0 ? "On the due date" : r.offset_days === 7 ? "1 week before" : `${r.offset_days} day${r.offset_days === 1 ? "" : "s"} before`;
  return `${rel} at ${r.remind_time} · ${when}`;
}

/** Personal "remind me" alerts: only the current user sees and receives these. */
export function TaskReminders({ task, onChange }: { task: TaskDetail; onChange: (r: TaskReminder[]) => void }) {
  const toast = useToast();
  const user = useUser();
  const [time, setTime] = useState("09:00");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async (body: Record<string, unknown>, close: () => void) => {
    setBusy(true);
    try {
      const r = await api.post<{ reminders: TaskReminder[] }>(`/tasks/${task.id}/reminders`, body);
      onChange(r.reminders); close(); setCustom("");
      toast.success("Reminder set");
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    try { onChange((await api.del<{ reminders: TaskReminder[] }>(`/reminders/${id}`)).reminders); } catch (e) { toast.error(e); }
  };
  const pending = task.reminders.filter((r) => !r.sent_at);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {pending.map((r) => (
        <span key={r.id} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          <Bell className="size-3 shrink-0" /><span className="truncate">{describe(r)}</span>
          <button onClick={() => remove(r.id)} aria-label="Delete reminder" className="opacity-70 hover:opacity-100"><X className="size-3" /></button>
        </span>
      ))}
      <Popover className="w-72 p-3" trigger={({ toggle }) => (
        <button onClick={toggle} className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-border-strong px-2 text-xs text-muted hover:text-text">
          <BellPlus className="size-3" />Remind me
        </button>
      )}>
        {(close) => (
          <div className="space-y-3 text-[13px]">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">Before the due date</span>
                <label className="flex items-center gap-1 text-xs text-muted">at <input type="time" className="input h-7 w-[5.5rem] px-1.5" value={time} onChange={(e) => setTime(e.target.value)} /></label>
              </div>
              {task.due_date ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {PRESETS.map((p) => (
                    <Button key={p.offset_days} size="sm" variant="outline" disabled={busy} onClick={() => add({ offset_days: p.offset_days, time }, close)}>{p.label}</Button>
                  ))}
                </div>
              ) : <p className="flex items-center gap-1.5 text-xs text-subtle"><BellOff className="size-3.5" />Set a due date to use these.</p>}
              <p className="mt-1.5 text-[11px] text-subtle">Times use your timezone ({user.timezone}). These move if the due date changes.</p>
            </div>
            <div className="border-t border-border pt-3">
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">At a specific time</div>
              <div className="flex gap-1.5">
                <input type="datetime-local" className="input h-7 min-w-0 flex-1" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Reminder date and time" />
                <Button size="sm" disabled={!custom || busy} onClick={() => add({ remind_at: new Date(custom).toISOString() }, close)}>Add</Button>
              </div>
            </div>
          </div>
        )}
      </Popover>
    </div>
  );
}
