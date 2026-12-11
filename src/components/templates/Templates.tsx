"use client";
import { useState } from "react";
import { CalendarDays, Diamond, LayoutTemplate, ListChecks, Plus, Users, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/misc";
import { useToast } from "@/components/providers/ToastProvider";
import type { ProjectTemplateSummary, TaskTemplateData, TemplateKind } from "@/lib/types";

/** Save a project or a task as a template. A name already in use can be replaced. */
export function SaveTemplateModal({ kind, sourceId, defaultName, onClose, onSaved }: {
  kind: TemplateKind; sourceId: string; defaultName: string; onClose: () => void; onSaved?: (id: string) => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(defaultName);
  const [description, setDescription] = useState("");
  const [includeTeam, setIncludeTeam] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [clash, setClash] = useState(false);

  const save = async (replace = false) => {
    if (!name.trim()) return setError("Give the template a name");
    setSaving(true);
    try {
      const url = kind === "project" ? `/projects/${sourceId}/save-as-template` : `/tasks/${sourceId}/save-as-template`;
      const r = await api.post<{ id: string; item_count: number }>(url, {
        name: name.trim(), description: description.trim() || null, replace, ...(kind === "project" ? { include_team: includeTeam } : {}),
      });
      toast.success(replace ? `Template "${name.trim()}" updated` : `Saved as the template "${name.trim()}"`);
      onSaved?.(r.id);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { setClash(true); setError(e.message); } else toast.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={kind === "project" ? "Save project as a template" : "Save task as a template"} onClose={onClose}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        {clash && <Button variant="outline" onClick={() => save(true)} loading={saving}>Replace it</Button>}
        <Button onClick={() => save(false)} loading={saving && !clash} disabled={clash}>Save template</Button>
      </>}>
      <form className="space-y-3.5" onSubmit={(e) => { e.preventDefault(); save(false); }}>
        <Field label="Template name" error={error}>
          <input className="input" autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(""); setClash(false); }} maxLength={120} />
        </Field>
        <Field label="Description (optional)">
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="When to use it" />
        </Field>
        <div className="rounded-md bg-surface-2 p-3 text-[13px] text-muted">
          {kind === "project" ? (<>
            The template keeps the workflow stages, tasklists, tasks and subtasks, dependencies, custom fields and milestones.
            Dates are kept relative to the project&apos;s start, so a new project can start on any day. Every task starts open.
            Comments, files, time and discussions are not included.
          </>) : (<>
            The template keeps the title, description, labels, estimate, custom fields, repeat rule and subtasks.
            Assignees and dates are chosen when you use it.
          </>)}
        </div>
        {kind === "project" && (
          <label className="flex items-start gap-2 text-[13px]">
            <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={includeTeam} onChange={(e) => setIncludeTeam(e.target.checked)} />
            <span>Include the team and task assignees<span className="block text-xs text-subtle">The new project&apos;s team is filled in for you, and you can still change it.</span></span>
          </label>
        )}
      </form>
    </Modal>
  );
}

/** What a project template contains, for pickers and the Templates page. */
export function ProjectTemplatePreview({ summary, compact }: { summary: ProjectTemplateSummary; compact?: boolean }) {
  const shown = compact ? summary.tasklists.slice(0, 4) : summary.tasklists;
  return (
    <div className="space-y-2 text-[13px]">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <span className="inline-flex items-center gap-1"><ListChecks className="size-3.5" />{summary.tasks} task{summary.tasks === 1 ? "" : "s"} in {summary.tasklists.length} list{summary.tasklists.length === 1 ? "" : "s"}</span>
        {summary.milestones > 0 && <span className="inline-flex items-center gap-1"><Diamond className="size-3.5" />{summary.milestones} milestone{summary.milestones === 1 ? "" : "s"}</span>}
        {summary.duration_days !== null && <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{summary.duration_days + 1} days</span>}
        {summary.team && <span className="inline-flex items-center gap-1"><Users className="size-3.5" />{summary.team.member_ids.length} people</span>}
      </div>
      <div className="flex flex-wrap gap-1">
        {summary.stages.map((s) => <span key={s} className="rounded bg-surface-3 px-1.5 py-0.5 text-[11px] text-muted">{s}</span>)}
      </div>
      <ul className="space-y-0.5">
        {shown.map((l) => <li key={l.name} className="flex justify-between gap-2"><span className="truncate">{l.name}</span><span className="text-subtle tabular-nums">{l.tasks}</span></li>)}
        {compact && summary.tasklists.length > shown.length && <li className="text-subtle">+{summary.tasklists.length - shown.length} more lists</li>}
      </ul>
      {summary.custom_fields.length > 0 && <div className="text-xs text-subtle">Custom fields: {summary.custom_fields.join(", ")}</div>}
    </div>
  );
}

const emptyTask: TaskTemplateData = { title: "", description: "", labels: [], estimated_minutes: 0, subtasks: [] };

/** Write or edit a task template by hand. */
export function TaskTemplateEditor({ template, onClose, onSaved }: {
  template?: { id: string; name: string; description: string | null; data: TaskTemplateData }; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(template?.name || "");
  const [description, setDescription] = useState(template?.description || "");
  const [data, setData] = useState<TaskTemplateData>(template?.data || emptyTask);
  const [hours, setHours] = useState(template?.data.estimated_minutes ? String(template.data.estimated_minutes / 60) : "");
  const [newSub, setNewSub] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const addSub = () => {
    if (!newSub.trim()) return;
    setData((d) => ({ ...d, subtasks: [...d.subtasks, { title: newSub.trim() }] }));
    setNewSub("");
  };
  const save = async () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Give the template a name";
    if (!data.title.trim()) errs.title = "Give the task a title";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    const body = {
      name: name.trim(), description: description.trim() || null,
      data: {
        ...data, title: data.title.trim(), description: data.description || null,
        estimated_minutes: Math.round((Number(hours) || 0) * 60),
        subtasks: data.subtasks.map((s) => ({ ...s, estimated_minutes: s.estimated_minutes || 0, labels: s.labels || [] })),
        recurrence: data.recurrence ?? null, duration_days: data.duration_days ?? null,
      },
    };
    try {
      if (template) await api.patch(`/templates/${template.id}`, body);
      else await api.post("/templates", { kind: "task", ...body });
      toast.success(template ? "Template saved" : "Template created");
      onSaved();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setErrors({ name: e.message }); else toast.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={template ? "Edit task template" : "New task template"} onClose={onClose} width="max-w-xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>Save template</Button></>}>
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <Field label="Template name" error={errors.name}><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
          <Field label="Description (optional)"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} /></Field>
        </div>
        <div className="h-px bg-border" />
        <Field label="Task title" error={errors.title}><input className="input" value={data.title} onChange={(e) => setData({ ...data, title: e.target.value })} maxLength={300} /></Field>
        <Field label="Task description"><textarea className="input" rows={3} value={data.description || ""} onChange={(e) => setData({ ...data, description: e.target.value })} /></Field>
        <Field label="Estimated hours"><input className="input w-32" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value.replace(/[^\d.]/g, ""))} /></Field>
        <div>
          <span className="label">Subtasks</span>
          <ul className="space-y-1">
            {data.subtasks.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <input className="input h-8" value={s.title} onChange={(e) => setData({ ...data, subtasks: data.subtasks.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                <button type="button" className="rounded p-1 text-subtle hover:bg-surface-3 hover:text-danger" aria-label="Remove subtask" onClick={() => setData({ ...data, subtasks: data.subtasks.filter((_, j) => j !== i) })}><X className="size-4" /></button>
              </li>
            ))}
            <li className="flex items-center gap-2">
              <input className="input h-8" placeholder="Add a subtask and press Enter" value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSub(); } }} />
              <Button size="sm" variant="outline" onClick={addSub} disabled={!newSub.trim()}><Plus className="size-3.5" />Add</Button>
            </li>
          </ul>
        </div>
      </div>
    </Modal>
  );
}

export function TemplateIcon({ kind }: { kind: TemplateKind }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
      {kind === "project" ? <LayoutTemplate className="size-4" /> : <ListChecks className="size-4" />}
    </span>
  );
}

