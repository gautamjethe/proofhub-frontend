"use client";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CircleCheck, GripVertical, Link2, Plus, Repeat, Search, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { shortDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Popover } from "@/components/ui/Popover";
import { Field } from "@/components/ui/misc";
import { useToast } from "@/components/providers/ToastProvider";
import type { CustomField, CustomFieldType, DependencyLink, Recurrence, Task, TaskDetail, Tasklist } from "@/lib/types";

/* ---------------- recurrence ---------------- */

const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6], ["Sun", 0]] as const;

export function describeRecurrence(r: Recurrence | null | undefined) {
  if (!r) return "Does not repeat";
  const n = r.interval || 1;
  let s = r.freq === "daily" ? (n === 1 ? "Daily" : `Every ${n} days`) : r.freq === "weekly" ? (n === 1 ? "Weekly" : `Every ${n} weeks`) : n === 1 ? "Monthly" : `Every ${n} months`;
  if (r.freq === "weekly" && r.weekdays?.length) s += ` on ${DAYS.filter(([, d]) => r.weekdays!.includes(d)).map(([l]) => l).join(", ")}`;
  if (r.end_date) s += ` until ${shortDate(r.end_date)}`;
  return s;
}

/** Edit a repeat rule. Calls onChange(null) to stop repeating. */
export function RecurrenceEditor({ value, onChange, disabled, hasDueDate }: { value: Recurrence | null; onChange: (r: Recurrence | null) => void; disabled?: boolean; hasDueDate: boolean }) {
  const [draft, setDraft] = useState<Recurrence>(value || { freq: "weekly", interval: 1, weekdays: [] });
  useEffect(() => { if (value) setDraft(value); }, [value]);
  const unit = draft.freq === "daily" ? "day" : draft.freq === "weekly" ? "week" : "month";
  return (
    <Popover className="w-80 p-3" trigger={({ toggle }) => (
      <button type="button" disabled={disabled} onClick={toggle}
        className={clsx("inline-flex h-6 max-w-full items-center gap-1.5 rounded-full px-2 text-xs disabled:cursor-default", value ? "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300" : "border border-dashed border-border-strong text-muted hover:text-text")}>
        <Repeat className="size-3 shrink-0" /><span className="truncate">{value ? describeRecurrence(value) : "Repeat"}</span>
      </button>
    )}>
      {(close) => (
        <div className="space-y-3 text-[13px]">
          <div className="flex rounded-md bg-surface-3 p-0.5">
            {(["daily", "weekly", "monthly"] as const).map((f) => (
              <button key={f} type="button" onClick={() => setDraft({ ...draft, freq: f })} className={clsx("h-7 flex-1 rounded capitalize", draft.freq === f ? "bg-surface font-medium shadow-sm" : "text-muted")}>{f}</button>
            ))}
          </div>
          <label className="flex items-center gap-2">Every
            <input type="number" min={1} max={99} className="input h-7 w-16" value={draft.interval} onChange={(e) => setDraft({ ...draft, interval: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })} />
            {unit}{draft.interval > 1 ? "s" : ""}
          </label>
          {draft.freq === "weekly" && (
            <div className="flex flex-wrap gap-1">
              {DAYS.map(([label, d]) => {
                const on = draft.weekdays?.includes(d);
                return <button key={d} type="button" onClick={() => setDraft({ ...draft, weekdays: on ? draft.weekdays!.filter((x) => x !== d) : [...(draft.weekdays || []), d] })}
                  className={clsx("h-7 w-10 rounded-md border text-xs", on ? "border-primary bg-primary text-white" : "border-border hover:bg-surface-3")}>{label}</button>;
              })}
            </div>
          )}
          <label className="flex items-center gap-2">Until
            <input type="date" className="input h-7 flex-1" value={draft.end_date || ""} onChange={(e) => setDraft({ ...draft, end_date: e.target.value || null })} />
          </label>
          <p className="text-xs text-subtle">
            {hasDueDate ? "When this task is completed, the next one is created with the same people, subtasks and fields." : "Set a due date first: the next task's dates are counted from it."}
          </p>
          <div className="flex justify-between gap-2">
            {value ? <Button type="button" size="sm" variant="ghost" className="text-danger" onClick={() => { onChange(null); close(); }}>Stop repeating</Button> : <span />}
            <Button type="button" size="sm" disabled={!hasDueDate} onClick={() => { onChange({ ...draft, weekdays: draft.freq === "weekly" ? draft.weekdays : undefined }); close(); }}>Save</Button>
          </div>
        </div>
      )}
    </Popover>
  );
}

/* ---------------- dependencies ---------------- */

function TaskSearch({ projectId, exclude, onPick }: { projectId: string; exclude: string[]; onPick: (t: Task) => void }) {
  const { data } = useApi<{ tasks: Task[] }>(`/projects/${projectId}/tasks`);
  const [q, setQ] = useState("");
  const list = useMemo(() => (data?.tasks || [])
    .filter((t) => !exclude.includes(t.id) && t.title.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 40), [data, q, exclude]);
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center gap-2 border-b border-border px-2">
        <Search className="size-3.5 text-subtle" />
        <input autoFocus className="h-8 flex-1 bg-transparent text-[13px] outline-none" placeholder="Search tasks in this project…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="max-h-60 overflow-y-auto p-1">
        {!data && <div className="px-2 py-3 text-center text-xs text-subtle">Loading…</div>}
        {list.map((t) => (
          <button key={t.id} type="button" onClick={() => onPick(t)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-surface-3">
            <span className={clsx("flex-1 truncate", t.completed && "text-muted line-through")}>{t.parent_id && <span className="text-subtle">↳ </span>}{t.title}</span>
            <span className="shrink-0 text-[11px] text-subtle">{t.due_date ? shortDate(t.due_date) : ""}</span>
          </button>
        ))}
        {data && !list.length && <div className="px-2 py-3 text-center text-xs text-subtle">No matching tasks</div>}
      </div>
    </div>
  );
}

function LinkChip({ link, onRemove, onOpen }: { link: DependencyLink; onRemove?: () => void; onOpen: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface-3 py-0.5 pl-2 pr-1.5 text-xs">
      {link.completed ? <CircleCheck className="size-3 shrink-0 text-success" /> : <span className="size-2 shrink-0 rounded-full bg-amber-500" />}
      <button type="button" onClick={onOpen} className={clsx("truncate hover:underline", link.completed && "text-muted line-through")}>{link.title}</button>
      {link.lag_days ? <span className="text-subtle">+{link.lag_days}d</span> : null}
      {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove link to ${link.title}`} className="text-subtle hover:text-text"><X className="size-3" /></button>}
    </span>
  );
}

/** "Waits for" (predecessors) and "Blocks" (successors), finish-to-start. */
export function TaskDependencies({ task, onChange, onOpenTask }: { task: TaskDetail; onChange: () => void; onOpenTask: (id: string) => void }) {
  const toast = useToast();
  const exclude = [task.id, ...task.predecessors.map((p) => p.id), ...task.successors.map((s) => s.id)];
  const add = async (body: { predecessor_id?: string; successor_id?: string }, close: () => void) => {
    try {
      const r = await api.post<{ shifted: { title: string; shift: number }[] }>(`/tasks/${task.id}/dependencies`, body);
      close();
      if (r.shifted.length) toast.success(`Linked. ${r.shifted.length} task${r.shifted.length > 1 ? "s were" : " was"} moved later to keep the order.`);
      onChange();
    } catch (e) { toast.error(e); }
  };
  const remove = async (successorId: string, predecessorId: string) => {
    try { await api.del(`/tasks/${successorId}/dependencies/${predecessorId}`); onChange(); } catch (e) { toast.error(e); }
  };
  const adder = (label: string, key: "predecessor_id" | "successor_id") => task.can_edit && (
    <Popover className="w-80 p-2" trigger={({ toggle }) => (
      <button type="button" onClick={toggle} className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-border-strong px-2 text-xs text-muted hover:text-text"><Link2 className="size-3" />{label}</button>
    )}>
      {(close) => <TaskSearch projectId={task.project_id} exclude={exclude} onPick={(t) => add({ [key]: t.id }, close)} />}
    </Popover>
  );
  const blocked = task.predecessors.filter((p) => !p.completed).length;
  return (
    <div className="space-y-1.5">
      {blocked > 0 && !task.completed && <p className="text-xs text-amber-700 dark:text-amber-300">Waiting on {blocked} task{blocked > 1 ? "s" : ""} to finish first.</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 shrink-0 text-xs text-subtle">Waits for</span>
        {task.predecessors.map((p) => <LinkChip key={p.id} link={p} onOpen={() => onOpenTask(p.id)} onRemove={task.can_edit ? () => remove(task.id, p.id) : undefined} />)}
        {adder("Add", "predecessor_id")}
        {!task.predecessors.length && !task.can_edit && <span className="text-xs text-subtle">Nothing</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 shrink-0 text-xs text-subtle">Blocks</span>
        {task.successors.map((s) => <LinkChip key={s.id} link={s} onOpen={() => onOpenTask(s.id)} onRemove={task.can_edit ? () => remove(s.id, task.id) : undefined} />)}
        {adder("Add", "successor_id")}
        {!task.successors.length && !task.can_edit && <span className="text-xs text-subtle">Nothing</span>}
      </div>
    </div>
  );
}

/* ---------------- custom fields ---------------- */

/** Edits one custom field value; saves on blur/change via onSave(value | null). */
export function CustomFieldInput({ field, value, onSave, disabled, compact }: { field: CustomField; value: string | undefined; onSave: (v: string | null) => void; disabled?: boolean; compact?: boolean }) {
  const [v, setV] = useState(value ?? "");
  useEffect(() => setV(value ?? ""), [value]);
  const commit = (next: string) => { if (next !== (value ?? "")) onSave(next === "" ? null : next); };
  const cls = clsx("input h-7", compact ? "w-full border-transparent bg-transparent hover:border-border focus:border-primary" : "w-56 max-w-full");
  if (field.type === "dropdown") {
    return (
      <select disabled={disabled} className={cls} value={v} onChange={(e) => { setV(e.target.value); commit(e.target.value); }} aria-label={field.name}>
        <option value="">—</option>
        {field.options.map((o) => <option key={o}>{o}</option>)}
      </select>
    );
  }
  return (
    <input disabled={disabled} aria-label={field.name} className={cls}
      type={field.type === "date" ? "date" : field.type === "number" ? "number" : "text"} step="any"
      value={v} placeholder={disabled ? "—" : field.type === "text" ? "Add text…" : ""}
      onChange={(e) => { setV(e.target.value); if (field.type === "date") commit(e.target.value); }}
      onBlur={() => field.type !== "date" && commit(v.trim())}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
  );
}

export function formatFieldValue(field: CustomField, value: string | undefined) {
  if (!value) return "";
  if (field.type === "date") return shortDate(value);
  if (field.type === "number") return Number(value).toLocaleString();
  return value;
}

const TYPE_LABEL: Record<CustomFieldType, string> = { text: "Text", number: "Number", dropdown: "Dropdown", date: "Date" };

/** Project managers add, rename and remove the project's custom task fields. */
export function CustomFieldsManager({ projectId, fields, onClose, onChanged }: { projectId: string; fields: CustomField[]; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [list, setList] = useState(fields);
  const [form, setForm] = useState({ name: "", type: "text" as CustomFieldType, options: "" });
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<{ fields: CustomField[] }>) => {
    setBusy(true);
    try { setList((await fn()).fields); onChanged(); return true; } catch (e) { toast.error(e); return false; } finally { setBusy(false); }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = form.options.split(/[,\n]/).map((o) => o.trim()).filter(Boolean);
    if (await run(() => api.post(`/projects/${projectId}/custom-fields`, { name: form.name.trim(), type: form.type, ...(form.type === "dropdown" ? { options } : {}) }))) setForm({ name: "", type: "text", options: "" });
  };
  return (
    <Modal title="Custom fields" onClose={onClose} width="max-w-xl">
      <p className="mb-3 text-[13px] text-muted">Fields appear on every task in this project, as table columns and in the task panel. They can also be filled by CSV import.</p>
      <ul className="mb-4 divide-y divide-border rounded-lg border border-border">
        {list.map((f) => (
          <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-[13px]">
            <GripVertical className="size-3.5 text-subtle" />
            <input className="input h-7 flex-1" defaultValue={f.name} aria-label="Field name"
              onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== f.name && run(() => api.patch(`/custom-fields/${f.id}`, { name: e.target.value.trim() }))} />
            {f.type === "dropdown" ? (
              <input className="input h-7 w-48" defaultValue={f.options.join(", ")} aria-label="Options" title="Options, separated by commas"
                onBlur={(e) => { const o = e.target.value.split(",").map((x) => x.trim()).filter(Boolean); if (o.join() !== f.options.join()) run(() => api.patch(`/custom-fields/${f.id}`, { options: o })); }} />
            ) : <span className="w-48 text-xs text-subtle">{TYPE_LABEL[f.type]}</span>}
            <button type="button" aria-label={`Delete ${f.name}`} className="text-subtle hover:text-danger" onClick={() => window.confirm(`Delete "${f.name}" and its values on every task?`) && run(() => api.del(`/custom-fields/${f.id}`))}><Trash2 className="size-4" /></button>
          </li>
        ))}
        {!list.length && <li className="px-3 py-4 text-center text-[13px] text-subtle">No custom fields yet</li>}
      </ul>
      <form onSubmit={create} className="space-y-3 rounded-lg bg-surface-2 p-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted">Add a field</div>
        <div className="flex gap-2 max-sm:flex-col">
          <input className="input flex-1" placeholder="Name, e.g. Priority" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className="input sm:w-36" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as CustomFieldType })}>
            {Object.entries(TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        {form.type === "dropdown" && <input className="input" placeholder="Options, separated by commas: Low, Medium, High" required value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} />}
        <Button type="submit" size="sm" loading={busy}><Plus className="size-3.5" />Add field</Button>
      </form>
    </Modal>
  );
}

/* ---------------- copy / move ---------------- */

type ProjectOption = { id: string; title: string; color: string | null };

export function TransferModal({ mode, taskIds, sourceProjectId, onClose, onDone }: {
  mode: "copy" | "move"; taskIds: string[]; sourceProjectId: string; onClose: () => void; onDone: (projectId: string) => void;
}) {
  const toast = useToast();
  const projects = useApi<{ projects: ProjectOption[] }>("/projects?view=all");
  const [projectId, setProjectId] = useState(sourceProjectId);
  const detail = useApi<{ tasklists: Tasklist[] }>(projectId ? `/projects/${projectId}` : null);
  const [listId, setListId] = useState("");
  const [opts, setOpts] = useState({ include_subtasks: true, keep_assignees: true, keep_dates: true });
  const [busy, setBusy] = useState(false);
  useEffect(() => { setListId(detail.data?.tasklists[0]?.id || ""); }, [detail.data]);
  const n = taskIds.length;
  const submit = async () => {
    setBusy(true);
    try {
      const body = { task_ids: taskIds, project_id: projectId, tasklist_id: listId || undefined, ...(mode === "copy" ? opts : { keep_assignees: true }) };
      await api.post(`/tasks/${mode}`, body);
      const where = projects.data?.projects.find((p) => p.id === projectId)?.title;
      toast.success(`${mode === "copy" ? "Copied" : "Moved"} ${n === 1 ? "the task" : `${n} tasks`} to ${where}`);
      onDone(projectId);
      onClose();
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  return (
    <Modal title={`${mode === "copy" ? "Copy" : "Move"} ${n === 1 ? "task" : `${n} tasks`}`} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={!projectId || !listId}>{mode === "copy" ? "Copy" : "Move"}<ArrowRight className="size-3.5" /></Button></>}>
      <div className="space-y-3.5">
        <Field label="Project">
          <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects.data?.projects.map((p) => <option key={p.id} value={p.id}>{p.title}{p.id === sourceProjectId ? " (this project)" : ""}</option>)}
          </select>
        </Field>
        <Field label="Tasklist">
          <select className="input" value={listId} onChange={(e) => setListId(e.target.value)}>
            {detail.data?.tasklists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </Field>
        {mode === "copy" ? (
          <div className="space-y-1.5 text-[13px]">
            {([["include_subtasks", "Include subtasks"], ["keep_assignees", "Keep assignees (if they are in that project)"], ["keep_dates", "Keep dates and repeat settings"]] as const).map(([k, l]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--primary)]" checked={opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} />{l}</label>
            ))}
          </div>
        ) : projectId !== sourceProjectId && (
          <p className="rounded-md bg-surface-2 p-3 text-xs text-muted">
            Subtasks, comments and logged time move with the task. People who aren&apos;t members of the other project are removed from it,
            custom fields carry over where the other project has a field with the same name and type, and links to tasks that stay here are removed.
          </p>
        )}
      </div>
    </Modal>
  );
}
