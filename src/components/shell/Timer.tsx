"use client";
import { useCallback, useEffect, useState } from "react";
import { Pause, Play, Square } from "lucide-react";
import { useApi } from "@/lib/useApi";
import { useUI } from "@/components/providers/UIProvider";
import { Button } from "@/components/ui/Button";
import type { Task } from "@/lib/types";
import { PanelHeader } from "./PanelHeader";

interface TimerState { startedAt: number | null; accumulated: number; projectId: string; taskId: string; note: string }
const KEY = "wh-timer";
const EMPTY: TimerState = { startedAt: null, accumulated: 0, projectId: "", taskId: "", note: "" };

export function formatElapsed(ms: number, compact = false) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (compact) return h ? `${h}:${String(m).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/** Global stopwatch persisted in localStorage so it survives navigation and reloads. */
export function useTimer() {
  const [state, setState] = useState<TimerState>(EMPTY);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    try { setState({ ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || "{}") }); } catch { /* ignore */ }
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setState({ ...EMPTY, ...JSON.parse(e.newValue || "{}") }); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!state.startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state.startedAt]);

  const update = useCallback((patch: Partial<TimerState>) => {
    setState((s) => {
      const next = { ...s, ...patch };
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const elapsed = state.accumulated + (state.startedAt ? now - state.startedAt : 0);
  return {
    ...state,
    running: !!state.startedAt,
    elapsed,
    update,
    start: () => { setNow(Date.now()); update({ startedAt: Date.now() }); },
    pause: () => update({ accumulated: elapsed, startedAt: null }),
    reset: () => update({ ...EMPTY }),
  };
}

export type TimerApi = ReturnType<typeof useTimer>;

export function TimerPanel({ timer, onClose }: { timer: TimerApi; onClose: () => void }) {
  const { openAddTime } = useUI();
  const sheets = useApi<{ timesheets: { id: string; title: string }[] }>("/time/timesheets");
  const tasks = useApi<{ tasks: Task[] }>(timer.projectId ? `/projects/${timer.projectId}/tasks?hide_completed=1` : null);

  const stop = () => {
    const minutes = Math.max(1, Math.round(timer.elapsed / 60000));
    openAddTime({ projectId: timer.projectId || undefined, taskId: timer.taskId || undefined, minutes, description: timer.note });
    timer.reset();
    onClose();
  };

  return (
    <>
      <PanelHeader title="Timer" onClose={onClose} />
      <div className="space-y-3 p-4">
        <div className="text-center font-mono text-4xl font-light tabular-nums">{formatElapsed(timer.elapsed)}</div>
        <div className="flex justify-center gap-2">
          {timer.running
            ? <Button variant="secondary" onClick={timer.pause}><Pause className="size-4" />Pause</Button>
            : <Button onClick={timer.start}><Play className="size-4" />{timer.elapsed ? "Resume" : "Start"}</Button>}
          <Button variant="outline" disabled={timer.elapsed < 1000} onClick={stop}><Square className="size-3.5" />Stop & log</Button>
        </div>
        <div>
          <label className="label" htmlFor="timer-project">Project</label>
          <select id="timer-project" className="input" value={timer.projectId} onChange={(e) => timer.update({ projectId: e.target.value, taskId: "" })}>
            <option value="">Select a project…</option>
            {sheets.data?.timesheets.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="timer-task">Task</label>
          <select id="timer-task" className="input" value={timer.taskId} disabled={!timer.projectId} onChange={(e) => timer.update({ taskId: e.target.value })}>
            <option value="">No task</option>
            {tasks.data?.tasks.filter((t) => !t.parent_id).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="timer-note">What are you working on?</label>
          <textarea id="timer-note" className="input" rows={3} value={timer.note} onChange={(e) => timer.update({ note: e.target.value })} />
        </div>
        {timer.elapsed > 0 && !timer.running && <button className="w-full text-center text-xs text-muted hover:text-danger" onClick={timer.reset}>Discard timer</button>}
      </div>
    </>
  );
}
