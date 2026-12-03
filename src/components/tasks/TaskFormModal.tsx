"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import { useToast } from "@/components/providers/ToastProvider";
import type { ProjectDetail, Stage, Task, Tasklist } from "@/lib/types";

type ProjectResp = { project: ProjectDetail; stages: Stage[]; tasklists: Tasklist[] };

/** Create a task (or subtask). Without projectId the user picks a project first (Quick add). */
export default function TaskFormModal({
  projectId: fixedProject, tasklistId, parentId, stageId, onClose, onSaved,
}: { projectId?: string; tasklistId?: string; parentId?: string; stageId?: string; onClose: () => void; onSaved?: (t: Task) => void }) {
  const toast = useToast();
  const projects = useApi<{ projects: { id: string; title: string }[] }>(fixedProject ? null : "/projects?view=all");
  const [projectId, setProjectId] = useState(fixedProject || "");
  const detail = useApi<ProjectResp>(projectId ? `/projects/${projectId}` : null);
  const [form, setForm] = useState({ title: "", description: "", tasklist_id: tasklistId || "", stage_id: stageId || "", start_date: "", due_date: "", assignee_ids: [] as string[] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
