"use client";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import type { Company, ProjectDetail, UserRow } from "@/lib/types";

/** Create or edit a project (admins, owner, or the project manager when editing). */
export default function ProjectFormModal({ project, onClose, onSaved }: { project?: ProjectDetail; onClose: () => void; onSaved: (p: { id: string }) => void }) {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [companyId, setCompanyId] = useState(project?.company_id || "");
  const companies = useApi<{ companies: Company[] }>(isOwner && !project ? "/companies" : null);
  const effectiveCompany = project?.company_id || companyId;
  const users = useApi<{ users: UserRow[] }>(isOwner ? (effectiveCompany ? `/users?company_id=${effectiveCompany}` : null) : "/users");
  const cats = useApi<{ categories: string[] }>("/projects/categories");
  const [form, setForm] = useState({
    title: project?.title || "",
    description: project?.description || "",
    category: project?.category || "End to End",
    start_date: project?.start_date || "",
    end_date: project?.end_date || "",
    status: project?.status || "active",
    manager_id: project?.manager_id || "",
    estimated_hours: project ? String(Math.round((project.estimated_minutes || 0) / 60)) : "",
    member_ids: project?.members.map((m) => m.id) || ([] as string[]),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = "Project title is required";
    if (isOwner && !project && !companyId) errs.company_id = "Choose a company";
    if (form.start_date && form.end_date && form.start_date > form.end_date) errs.end_date = "End date must be after start date";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    const body = {
      title: form.title.trim(),
      description: form.description || null,
      category: form.category.trim() || "General",
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      status: form.status,
      manager_id: form.manager_id || null,
      estimated_hours: Number(form.estimated_hours) || 0,
      member_ids: form.member_ids,
      ...(isOwner && !project ? { company_id: companyId } : {}),
    };
    try {
      const res = project
        ? await api.patch<{ project: { id: string } }>(`/projects/${project.id}`, body)
        : await api.post<{ project: { id: string } }>("/projects", body);
      toast.success(project ? "Project updated" : "Project created");
      onSaved(res.project);
    } catch (err) {
      if (err instanceof ApiError && err.details) setErrors(err.details);
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const people = (users.data?.users || []).filter((u) => u.is_active);
  return (
    <Modal
      title={project ? "Edit project" : "New project"}
      onClose={onClose}
      width="max-w-2xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="project-form" loading={saving}>{project ? "Save changes" : "Create project"}</Button></>}
    >
      <form id="project-form" onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3.5">
          {isOwner && !project && (
            <Field label="Company" error={errors.company_id}>
              <select className="input" value={companyId} onChange={(e) => { setCompanyId(e.target.value); set("member_ids", []); set("manager_id", ""); }}>
                <option value="">Select company…</option>
                {companies.data?.companies.filter((c) => c.status === "active").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Title" error={errors.title}>
            <input className="input" value={form.title} onChange={(e) => set("title", e.target.value)} autoFocus />
          </Field>
          <Field label="Category">
            <input className="input" list="project-categories" value={form.category} onChange={(e) => set("category", e.target.value)} />
            <datalist id="project-categories">{cats.data?.categories.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date"><input type="date" className="input" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
            <Field label="End date" error={errors.end_date}><input type="date" className="input" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} /></Field>
            <Field label="Status">
              <select className="input" value={form.status} onChange={(e) => set("status", e.target.value as typeof form.status)}>
                <option value="active">Active</option><option value="on_hold">On Hold</option><option value="under_review">Under Review</option><option value="closed">Closed</option>
              </select>
            </Field>
            <Field label="Estimated hours"><input className="input" inputMode="numeric" value={form.estimated_hours} onChange={(e) => set("estimated_hours", e.target.value.replace(/[^\d]/g, ""))} /></Field>
          </div>
          <Field label="Project manager">
            <select className="input" value={form.manager_id} onChange={(e) => set("manager_id", e.target.value)} disabled={isOwner && !effectiveCompany}>
              <option value="">No manager</option>
              {people.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          </Field>
          <Field label="Description">
            <textarea className="input" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
        </div>
        <div>
          <span className="label">Assign people</span>
          {isOwner && !effectiveCompany
            ? <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-subtle">Choose a company first</div>
            : <UserPicker users={people} value={form.member_ids} onChange={(ids) => set("member_ids", ids)} max={380} />}
          <p className="mt-1.5 text-xs text-subtle">Members only see projects they are assigned to. The manager is added automatically.</p>
        </div>
      </form>
    </Modal>
  );
}
