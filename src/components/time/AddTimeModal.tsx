"use client";
import { useEffect, useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { formatMinutes, todayISO } from "@/lib/format";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/misc";
import { useToast } from "@/components/providers/ToastProvider";
import type { AddTimePrefill } from "@/components/providers/UIProvider";
import type { BillingStatus, Task } from "@/lib/types";

type Sheet = { id: string; title: string; logged_minutes: number };

export default function AddTimeModal({ prefill, onClose, onSaved }: { prefill: AddTimePrefill; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const edit = prefill.edit;
  const sheets = useApi<{ timesheets: Sheet[] }>("/time/timesheets");
  const [projectId, setProjectId] = useState(edit?.project_id || prefill.projectId || "");
  const tasks = useApi<{ tasks: Task[] }>(projectId ? `/projects/${projectId}/tasks` : null);
  const initialMinutes = edit?.duration_minutes ?? prefill.minutes ?? 0;
  const [form, setForm] = useState({
    log_date: edit?.log_date || todayISO(),
    hours: initialMinutes ? String(Math.floor(initialMinutes / 60)) : "",
    minutes: initialMinutes ? String(initialMinutes % 60) : "",
    description: edit?.description ?? prefill.description ?? "",
    billing_status: (edit?.billing_status || "none") as BillingStatus,
    task_id: edit?.task_id || prefill.taskId || "",
    sync_to_task: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Default to the first timesheet when none was given.
  useEffect(() => {
    if (!projectId && sheets.data?.timesheets.length) setProjectId(sheets.data.timesheets[0].id);
  }, [sheets.data, projectId]);

  const sheet = sheets.data?.timesheets.find((s) => s.id === projectId);
  const openTasks = useMemo(() => (tasks.data?.tasks || []).filter((t) => !t.completed || t.id === form.task_id), [tasks.data, form.task_id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = Number(form.hours || 0);
    const m = Number(form.minutes || 0);
    const errs: Record<string, string> = {};
    if (!projectId) errs.project = "Choose a timesheet";
    if (!Number.isInteger(h) || h < 0 || h > 24) errs.hours = "Hours must be 0–24";
    if (!Number.isInteger(m) || m < 0 || m > 59) errs.minutes = "Minutes must be 0–59";
    if (!errs.hours && !errs.minutes && h * 60 + m <= 0) errs.hours = "Enter hours or minutes";
    if (form.log_date > todayISO()) errs.log_date = "Date can't be in the future";
    if (form.sync_to_task && !form.task_id) errs.task_id = "Pick a task to add details to";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const body = {
        task_id: form.task_id || null, log_date: form.log_date, hours: h, minutes: m,
        description: form.description.trim() || null, billing_status: form.billing_status,
      };
      if (edit) await api.patch(`/time/${edit.id}`, body);
      else await api.post("/time", { ...body, project_id: projectId, sync_to_task: form.sync_to_task });
      toast.success(edit ? "Time entry updated" : `Logged ${formatMinutes(h * 60 + m)}`);
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.details) setErrors(err.details);
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={edit ? "Edit time" : "Add time"}
      onClose={onClose}
      width="max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-time-form" loading={saving}>{edit ? "Save" : "Add"}</Button>
        </>
      }
    >
      <form id="add-time-form" onSubmit={submit} className="space-y-3.5">
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <Field label="Timesheet" error={errors.project}>
              <select className="input" value={projectId} disabled={!!edit} onChange={(e) => { setProjectId(e.target.value); set("task_id", ""); }}>
                {!sheets.data && <option>Loading…</option>}
                {sheets.data?.timesheets.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
            </Field>
          </div>
          {sheet && (
            <div className="mb-px flex h-8 items-center gap-1.5 rounded-md bg-surface-3 px-2.5 text-xs" title="Total time logged in this timesheet">
              <Clock className="size-3.5 text-muted" />
              <span className="text-muted">Time logged</span>
              <span className="font-semibold">{formatMinutes(sheet.logged_minutes)}</span>
            </div>
          )}
        </div>
        {sheets.data && !sheets.data.timesheets.length && (
          <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">You aren&apos;t assigned to any open project yet.</p>
        )}
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Field label="Date" error={errors.log_date}>
            <input type="date" className="input" max={todayISO()} value={form.log_date} onChange={(e) => set("log_date", e.target.value)} required />
          </Field>
          <div>
            <span className="label">Time</span>
            <div className="flex items-center gap-1.5">
              <input aria-label="Hours" className="input w-16 text-center" inputMode="numeric" placeholder="0" value={form.hours}
                onChange={(e) => set("hours", e.target.value.replace(/\D/g, "").slice(0, 2))} autoFocus />
              <span className="text-xs text-muted">h</span>
              <input aria-label="Minutes" className="input w-16 text-center" inputMode="numeric" placeholder="0" value={form.minutes}
                onChange={(e) => set("minutes", e.target.value.replace(/\D/g, "").slice(0, 2))} />
              <span className="text-xs text-muted">m</span>
            </div>
          </div>
        </div>
        {(errors.hours || errors.minutes) && <p className="-mt-2 text-xs text-danger">{errors.hours || errors.minutes}</p>}
        <Field label="Description">
          <textarea className="input" rows={4} placeholder="What did you work on?" value={form.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Task" error={errors.task_id}>
            <select className="input" value={form.task_id} onChange={(e) => set("task_id", e.target.value)} disabled={!projectId}>
              <option value="">No task</option>
              {openTasks.map((t) => <option key={t.id} value={t.id}>{t.parent_id ? "↳ " : ""}{t.title}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select className="input" value={form.billing_status} onChange={(e) => set("billing_status", e.target.value as BillingStatus)}>
              <option value="none">None</option>
              <option value="billable">Billable</option>
              <option value="non_billable">Non-billable</option>
              <option value="billed">Billed</option>
            </select>
          </Field>
        </div>
        {!edit && (
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={form.sync_to_task} onChange={(e) => set("sync_to_task", e.target.checked)} disabled={!form.task_id} />
            Add time details to the task
          </label>
        )}
      </form>
    </Modal>
  );
}
