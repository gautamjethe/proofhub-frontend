"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import { useToast } from "@/components/providers/ToastProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { addDaysISO, formatMinutes, todayISO } from "@/lib/format";
import type { CustomField, ProjectDetail, Recurrence, Stage, Task, Tasklist, TaskTemplateData, TemplateDetail, TemplateItem } from "@/lib/types";
import { CustomFieldInput, RecurrenceEditor } from "./TaskPlanning";

type ProjectResp = { project: ProjectDetail; stages: Stage[]; tasklists: Tasklist[]; custom_fields: CustomField[] };

/** Create a task (or subtask). Without projectId the user picks a project first (Quick add). */
export default function TaskFormModal({
  projectId: fixedProject, tasklistId, parentId, stageId, onClose, onSaved,
}: { projectId?: string; tasklistId?: string; parentId?: string; stageId?: string; onClose: () => void; onSaved?: (t: Task) => void }) {
  const toast = useToast();
  const projects = useApi<{ projects: { id: string; title: string }[] }>(fixedProject ? null : "/projects?view=all");
  const [projectId, setProjectId] = useState(fixedProject || "");
  const detail = useApi<ProjectResp>(projectId ? `/projects/${projectId}` : null);
  const [form, setForm] = useState({ title: "", description: "", tasklist_id: tasklistId || "", stage_id: stageId || "", start_date: "", due_date: "", assignee_ids: [] as string[] });
  const [recurrence, setRecurrence] = useState<Recurrence | null>(null);
  const [custom, setCustom] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { isExternal } = useAuth();
  const [templateId, setTemplateId] = useState("");
  const companyId = detail.data?.project.company_id;
  const templates = useApi<{ templates: TemplateItem[] }>(!parentId && !isExternal && companyId ? `/templates?kind=task&company_id=${companyId}` : null);
  const chosen = useApi<{ template: TemplateDetail }>(templateId ? `/templates/${templateId}` : null);
  const tdata: TaskTemplateData | undefined = templateId && chosen.data?.template.id === templateId ? chosen.data.template.data : undefined;

  // A template fills in the title, description and repeat rule; the server adds its subtasks, labels and estimate.
  useEffect(() => {
    if (!tdata) return;
    setForm((f) => {
      // A repeating template needs a due date: use the rule's next day (e.g. the coming Friday).
      let due = f.due_date;
      if (!due && tdata.recurrence) {
        due = todayISO();
        const days = tdata.recurrence.freq === "weekly" ? tdata.recurrence.weekdays || [] : [];
        if (days.length) while (!days.includes(new Date(`${due}T00:00:00`).getDay())) due = addDaysISO(due, 1);
      }
      return {
        ...f,
        title: f.title || tdata.title,
        description: f.description || tdata.description || "",
        due_date: due,
        start_date: !f.start_date && due && tdata.duration_days ? addDaysISO(due, -tdata.duration_days) : f.start_date,
      };
    });
    if (tdata.recurrence) setRecurrence((r) => r || tdata.recurrence || null);
  }, [tdata]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!detail.data) return;
    setForm((f) => ({
      ...f,
      tasklist_id: f.tasklist_id && detail.data!.tasklists.some((l) => l.id === f.tasklist_id) ? f.tasklist_id : detail.data!.tasklists[0]?.id || "",
      stage_id: f.stage_id && detail.data!.stages.some((s) => s.id === f.stage_id) ? f.stage_id : detail.data!.stages[0]?.id || "",
    }));
  }, [detail.data]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setError("Give the task a title");
    if (!projectId) return setError("Choose a project");
    if (form.start_date && form.due_date && form.start_date > form.due_date) return setError("Due date must be after the start date");
    if (recurrence && !form.due_date) return setError("A repeating task needs a due date");
    setSaving(true);
    try {
      const { task } = await api.post<{ task: Task }>(`/projects/${projectId}/tasks`, {
        title: form.title.trim(),
        description: form.description || null,
        tasklist_id: form.tasklist_id || undefined,
        parent_id: parentId || null,
        stage_id: form.stage_id || null,
        start_date: form.start_date || null,
        due_date: form.due_date || null,
        assignee_ids: form.assignee_ids,
        ...(recurrence && !parentId ? { recurrence } : {}),
        ...(Object.keys(custom).length ? { custom_fields: custom } : {}),
        ...(templateId && !parentId ? { template_id: templateId } : {}),
      });
      toast.success(parentId ? "Subtask added" : "Task created");
      onSaved?.(task);
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal
      title={parentId ? "Add subtask" : "Add task"}
      onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="task-form" loading={saving}>Create</Button></>}
    >
      <form id="task-form" onSubmit={submit} className="space-y-3.5">
        {!fixedProject && (
          <Field label="Project">
            <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)} autoFocus>
              <option value="">Select a project…</option>
              {projects.data?.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </Field>
        )}
        {!!templates.data?.templates.length && (
          <Field label="Template" hint={tdata ? [
            tdata.subtasks.length ? `Adds ${tdata.subtasks.length} subtask${tdata.subtasks.length === 1 ? "" : "s"}` : "",
            tdata.labels.length ? `labels ${tdata.labels.map((l) => l.name).join(", ")}` : "",
            tdata.estimated_minutes ? `an estimate of ${formatMinutes(tdata.estimated_minutes)}` : "",
          ].filter(Boolean).join(", ") || undefined : undefined}>
            <select className="input" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              <option value="">No template</option>
              {templates.data.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Title" error={error}>
          <input className="input" value={form.title} onChange={(e) => { set("title", e.target.value); setError(""); }} autoFocus={!!fixedProject} placeholder="What needs to be done?" />
        </Field>
        <Field label="Description">
          <textarea className="input" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        {detail.data && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {!parentId && (
                <Field label="Tasklist">
                  <select className="input" value={form.tasklist_id} onChange={(e) => set("tasklist_id", e.target.value)}>
                    {detail.data.tasklists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </Field>
              )}
              <Field label="Stage">
                <select className="input" value={form.stage_id} onChange={(e) => set("stage_id", e.target.value)}>
                  {detail.data.stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Start date"><input type="date" className="input" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
              <Field label="Due date"><input type="date" className="input" value={form.due_date} onChange={(e) => set("due_date", e.target.value)} /></Field>
            </div>
            {!parentId && (
              <div className="flex items-center gap-2 text-[13px]">
                <span className="label mb-0">Repeat</span>
                <RecurrenceEditor value={recurrence} onChange={setRecurrence} hasDueDate={!!form.due_date} />
                {recurrence && !form.due_date && <span className="text-xs text-danger">Needs a due date</span>}
              </div>
            )}
            {detail.data.custom_fields.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {detail.data.custom_fields.map((f) => (
                  <Field key={f.id} label={f.name}>
                    <CustomFieldInput compact field={f} value={custom[f.id] ?? undefined} onSave={(v) => setCustom((c) => ({ ...c, [f.id]: v }))} />
                  </Field>
                ))}
              </div>
            )}
            <div>
              <span className="label">Assignees</span>
              <UserPicker users={detail.data.project.members} value={form.assignee_ids} onChange={(ids) => set("assignee_ids", ids)} max={160} />
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
