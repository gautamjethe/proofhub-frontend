"use client";
import clsx from "clsx";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, EllipsisVertical, LayoutTemplate, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { api, ApiError, qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { agoText } from "@/lib/format";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { EmptyState, ErrorState, Field, PageLoader } from "@/components/ui/misc";
import ProjectFormModal from "@/components/projects/ProjectFormModal";
import { ProjectTemplatePreview, TaskTemplateEditor, TemplateIcon } from "@/components/templates/Templates";
import type { Company, ProjectTemplateSummary, TaskTemplateData, TemplateDetail, TemplateItem, TemplateKind } from "@/lib/types";

function TemplatesInner() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { isOwner, isExternal, can } = useAuth();
  const tab: TemplateKind = params.get("tab") === "task" ? "task" : "project";
  const [companyId, setCompanyId] = useState("");
  const companies = useApi<{ companies: Company[] }>(isOwner ? "/companies" : null);
  const ready = !isExternal && (!isOwner || !!companyId);
  const { data, error, loading, reload } = useApi<{ templates: TemplateItem[] }>(ready ? `/templates${qs({ kind: tab, company_id: isOwner ? companyId : undefined })}` : null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [using, setUsing] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<TemplateItem | null>(null);
  const [deleting, setDeleting] = useState<TemplateItem | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string; description: string | null; data: TaskTemplateData } | "new" | null>(null);

  const canCreateProjects = can("projects.create");
  const items = (data?.templates || []).filter((t) => `${t.name} ${t.description || ""}`.toLowerCase().includes(q.toLowerCase()));

  const editTask = async (t: TemplateItem) => {
    try {
      const { template } = await api.get<{ template: TemplateDetail }>(`/templates/${t.id}`);
      setEditing({ id: t.id, name: t.name, description: t.description, data: template.data! });
    } catch (e) { toast.error(e); }
  };
  const remove = async () => {
    if (!deleting) return;
    try { await api.del(`/templates/${deleting.id}`); toast.success(`Deleted the template "${deleting.name}"`); setDeleting(null); reload(); } catch (e) { toast.error(e); }
  };

  if (isExternal) return <EmptyState icon={<LayoutTemplate />} title="Templates aren't available" body="Templates are shared by your team. Ask your contact if you need one." />;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4 max-md:px-2">
        <LayoutTemplate className="size-4 text-muted" /><h1 className="font-semibold">Templates</h1>
        <nav className="ml-2 flex gap-1" aria-label="Template kind">
          {(["project", "task"] as const).map((k) => (
            <button key={k} onClick={() => router.replace(`/templates?tab=${k}`)} aria-pressed={tab === k}
              className={clsx("h-8 border-b-2 px-2 text-[13px]", tab === k ? "border-primary font-medium text-primary" : "border-transparent text-muted hover:text-text")}>
              {k === "project" ? "Project templates" : "Task templates"}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {isOwner && (
            <select className="input h-8 w-44" value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company">
              <option value="">Choose a company…</option>
              {companies.data?.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <div className="relative max-md:hidden">
            <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
            <input className="input h-8 w-52 pl-7" placeholder="Search templates…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {tab === "task" && can("tasks.create") && ready && <Button size="sm" onClick={() => setEditing("new")}><Plus className="size-3.5" />New task template</Button>}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl p-4 max-md:p-2">
          <p className="mb-3 text-[13px] text-muted">
            {tab === "project"
              ? <>Save a project as a template from its menu (<b>Save as template…</b>), then pick it under <b>Start from</b> when you create a project. To update a template, save the project again with the same name.</>
              : <>Save a task as a template from the task panel&apos;s <b>⋯</b> menu, or write one here. Pick it under <b>Template</b> when adding a task: its subtasks, labels and estimate come with it.</>}
          </p>
          {isOwner && !companyId ? <EmptyState icon={<LayoutTemplate />} title="Choose a company" body="Templates belong to a company." />
            : error ? <ErrorState error={error} onRetry={reload} />
            : loading && !data ? <PageLoader />
            : !items.length ? (
              <EmptyState icon={<LayoutTemplate />} title={q ? "No templates match" : tab === "project" ? "No project templates yet" : "No task templates yet"}
                body={q ? undefined : tab === "project" ? "Open a project you'd like to reuse and choose Save as template… from its menu." : "Open a task you repeat often and choose Save as template… from its ⋯ menu."}
                action={!q && tab === "task" && can("tasks.create") ? <Button onClick={() => setEditing("new")}><Plus className="size-4" />New task template</Button> : undefined} />
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
                {items.map((t) => (
                  <li key={t.id}>
                    <div className="flex items-center gap-3 px-4 py-3 max-md:px-3">
                      <TemplateIcon kind={t.kind} />
                      <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={open === t.id}>
                        <div className="flex items-center gap-1.5 font-medium">
                          {open === t.id ? <ChevronDown className="size-3.5 text-subtle" /> : <ChevronRight className="size-3.5 text-subtle" />}
                          <span className="truncate">{t.name}</span>
                        </div>
                        <div className="truncate text-xs text-muted">
                          {t.description ? `${t.description} · ` : ""}
                          {t.kind === "project" ? `${t.item_count} task${t.item_count === 1 ? "" : "s"}` : `${t.item_count} subtask${t.item_count === 1 ? "" : "s"}`}
                          {t.created_by ? ` · by ${t.created_by.full_name}` : ""} · updated {agoText(t.updated_at)}
                        </div>
                      </button>
                      {t.kind === "project" && canCreateProjects && <Button size="sm" variant="outline" onClick={() => setUsing(t.id)}>Use template</Button>}
                      {t.can_edit && (
                        <Popover align="right" trigger={({ toggle }) => <button onClick={toggle} className="rounded p-1 text-muted hover:bg-surface-3" aria-label={`${t.name} options`}><EllipsisVertical className="size-4" /></button>}>
                          {(close) => (<>
                            {t.kind === "task" && <MenuItem icon={<Pencil />} onClick={() => { close(); void editTask(t); }}>Edit</MenuItem>}
                            <MenuItem icon={<Pencil />} onClick={() => { close(); setRenaming(t); }}>Rename</MenuItem>
                            <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDeleting(t); }}>Delete</MenuItem>
                          </>)}
                        </Popover>
                      )}
                    </div>
                    {open === t.id && <TemplatePreview id={t.id} />}
                  </li>
                ))}
              </ul>
            )}
        </div>
      </div>

      {using && <ProjectFormModal templateId={using} onClose={() => setUsing(null)} onSaved={(p) => { setUsing(null); router.push(`/projects/${p.id}/tasks`); }} />}
      {renaming && <RenameTemplate template={renaming} onClose={() => setRenaming(null)} onSaved={() => { setRenaming(null); reload(); }} />}
      {editing && <TaskTemplateEditor template={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {deleting && <ConfirmDialog title={`Delete "${deleting.name}"?`} body="The template is deleted permanently. Projects and tasks made from it are not affected." onClose={() => setDeleting(null)} onConfirm={remove} />}
    </div>
  );
}

function TemplatePreview({ id }: { id: string }) {
  const { data, error } = useApi<{ template: TemplateDetail }>(`/templates/${id}`);
  if (error) return <div className="px-4 pb-3 text-xs text-danger">{error.message}</div>;
  if (!data) return <div className="px-4 pb-3 text-xs text-subtle">Loading…</div>;
  const t = data.template;
  return (
    <div className="ml-12 border-t border-dashed border-border px-4 py-3 max-md:ml-0">
      {t.kind === "project" ? <ProjectTemplatePreview summary={t.summary as ProjectTemplateSummary} /> : (
        <div className="space-y-1 text-[13px]">
          <div className="font-medium">{t.data?.title}</div>
          {t.data?.description && <p className="whitespace-pre-wrap text-muted">{t.data.description}</p>}
          {!!t.data?.labels.length && <div className="flex gap-1">{t.data.labels.map((l) => <span key={l.name} className="rounded px-1.5 py-0.5 text-[11px] text-white" style={{ background: l.color }}>{l.name}</span>)}</div>}
          {!!t.data?.subtasks.length && <ul className="list-disc pl-5 text-muted">{t.data.subtasks.map((s, i) => <li key={i}>{s.title}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}

function RenameTemplate({ template, onClose, onSaved }: { template: TemplateItem; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return setError("Give the template a name");
    setSaving(true);
    try { await api.patch(`/templates/${template.id}`, { name: name.trim(), description: description.trim() || null }); toast.success("Template saved"); onSaved(); } catch (err) {
      if (err instanceof ApiError && err.status === 409) setError(err.message); else toast.error(err);
    } finally { setSaving(false); }
  };
  return (
    <Modal title="Rename template" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => save()} loading={saving}>Save</Button></>}>
      <form onSubmit={save} className="space-y-3.5">
        <Field label="Name" error={error}><input className="input" autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(""); }} maxLength={120} /></Field>
        <Field label="Description (optional)"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} /></Field>
      </form>
    </Modal>
  );
}

export default function TemplatesPage() {
  return <Suspense fallback={<PageLoader />}><TemplatesInner /></Suspense>;
}
