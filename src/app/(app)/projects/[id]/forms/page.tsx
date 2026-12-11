"use client";
import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp, ClipboardList, Copy, Globe, Inbox, MoreHorizontal, Pencil, Plus, RefreshCw, Send, Trash2, X } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { relTime } from "@/lib/format";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { EmptyState, ErrorState, Field, PageLoader, Spinner } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import { FormRenderer, type FormValues } from "@/components/forms/FormRenderer";
import type { FormField, FormFieldType, FormSubmission, RequestForm } from "@/lib/types";
import { useUndoDelete } from "@/components/trash/undo";

const TYPE_LABEL: Record<FormFieldType, string> = {
  text: "Short text", textarea: "Paragraph", number: "Number", date: "Date", select: "Choice", email: "Email", checkbox: "Checkbox",
};
const publicUrl = (token: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/f/${token}`;

export default function FormsPage() {
  const { project } = useProject();
  const toast = useToast();
  const undo = useUndoDelete();
  const router = useRouter();
  const params = useSearchParams();
  const q = useApi<{ forms: RequestForm[]; can_manage: boolean }>(`/projects/${project.id}/forms`);
  useSocketEvent<{ projectId: string; kind: string }>("module:changed", (e) => e.projectId === project.id && e.kind === "forms" && q.reload());
  const [editing, setEditing] = useState<RequestForm | "new" | null>(null);
  const [filling, setFilling] = useState<RequestForm | null>(null);
  const [deleting, setDeleting] = useState<RequestForm | null>(null);
  const openSubs = params.get("form");
  const setSubs = (id: string | null) => router.replace(`/projects/${project.id}/forms${id ? `?form=${id}` : ""}`);

  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageLoader />;
  const { forms, can_manage: manage } = q.data;
  const subsForm = forms.find((f) => f.id === openSubs) || null;

  const copyLink = async (f: RequestForm) => {
    if (!f.public_token) return;
    try { await navigator.clipboard.writeText(publicUrl(f.public_token)); toast.success("Public link copied"); } catch { toast.error(new Error("Could not copy. Select and copy the link instead.")); }
  };
  const rotate = async (f: RequestForm) => {
    if (!window.confirm("Make a new public link? The current link stops working.")) return;
    try { await api.post(`/forms/${f.id}/rotate-link`); q.reload(); toast.success("New public link created"); } catch (e) { toast.error(e); }
  };
  const remove = async () => {
    if (!deleting) return;
    try { const r = await api.del<{ trash_id?: string }>(`/forms/${deleting.id}`); undo(`Form "${deleting.title}"`, r.trash_id, q.reload); setDeleting(null); q.reload(); } catch (e) { toast.error(e); }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <ClipboardList className="size-4 text-muted" /><h1 className="font-semibold">Request forms</h1>
        <span className="text-xs text-subtle max-sm:hidden">Each submission becomes a task in {project.title}</span>
        {manage && <Button size="sm" className="ml-auto" onClick={() => setEditing("new")}><Plus className="size-3.5" />New form</Button>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {!forms.length ? (
          <EmptyState icon={<ClipboardList />} title="No request forms yet"
            body={manage ? "Build a form for bug reports, design requests or anything else. Each submission becomes a task, optionally after approval. Share it with your team or publicly." : "Your project manager hasn’t published any forms."}
            action={manage ? <Button onClick={() => setEditing("new")}><Plus className="size-3.5" />Create a form</Button> : undefined} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {forms.map((f) => (
              <div key={f.id} className={clsx("card flex flex-col p-4", !f.is_active && "opacity-70")}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{f.title}</h2>
                    {f.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{f.description}</p>}
                  </div>
                  {manage && (
                    <Popover align="right" trigger={({ toggle }) => <IconButton label="Form options" onClick={toggle}><MoreHorizontal className="size-4" /></IconButton>}>
                      {(close) => <>
                        <MenuItem icon={<Pencil />} onClick={() => { close(); setEditing(f); }}>Edit form</MenuItem>
                        <MenuItem icon={<Inbox />} onClick={() => { close(); setSubs(f.id); }}>Submissions</MenuItem>
                        {f.public_token && <MenuItem icon={<RefreshCw />} onClick={() => { close(); rotate(f); }}>New public link</MenuItem>}
                        <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDeleting(f); }}>Delete</MenuItem>
                      </>}
                    </Popover>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded bg-surface-3 px-1.5 py-0.5 text-muted">{f.fields.length} field{f.fields.length === 1 ? "" : "s"}</span>
                  {f.approver_ids.length > 0 && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Needs approval</span>}
                  {f.is_public && <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300"><Globe className="size-3" />Public</span>}
                  {!f.is_active && <span className="rounded bg-surface-3 px-1.5 py-0.5 text-muted">Closed</span>}
                  {manage && <button onClick={() => setSubs(f.id)} className="rounded bg-surface-3 px-1.5 py-0.5 text-muted hover:text-text">{f.submission_count} submission{f.submission_count === 1 ? "" : "s"}</button>}
                </div>
                {manage && f.public_token && (
                  <div className="mt-3 flex items-center gap-1 rounded-md bg-surface-2 py-1 pl-2 pr-1 text-xs">
                    <span className="min-w-0 flex-1 truncate font-mono text-muted">{publicUrl(f.public_token)}</span>
                    <IconButton label="Copy public link" onClick={() => copyLink(f)}><Copy className="size-3.5" /></IconButton>
                  </div>
                )}
                <div className="mt-auto pt-4">
                  <Button size="sm" variant="outline" disabled={!f.is_active || !!project.archived_at} onClick={() => setFilling(f)}><Send className="size-3.5" />Submit a request</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {editing && <FormBuilder form={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); q.reload(); }} />}
      {filling && <FillForm form={filling} onClose={() => setFilling(null)} onDone={() => { setFilling(null); q.reload(); }} />}
      {subsForm && <Submissions form={subsForm} onClose={() => setSubs(null)} />}
      {deleting && <ConfirmDialog title="Delete form?" body={`"${deleting.title}" and its submission history move to the trash. Tasks already created stay.`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </div>
  );
}

const slug = (label: string, taken: string[]) => {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "field";
  let id = base;
  for (let i = 2; taken.includes(id); i += 1) id = `${base}_${i}`;
  return id;
};

function FormBuilder({ form, onClose, onSaved }: { form: RequestForm | null; onClose: () => void; onSaved: () => void }) {
  const { project, tasklists, custom_fields: customFields } = useProject();
  const toast = useToast();
  const [title, setTitle] = useState(form?.title || "");
  const [description, setDescription] = useState(form?.description || "");
  const [tasklistId, setTasklistId] = useState(form?.tasklist_id || "");
  const [fields, setFields] = useState<FormField[]>(form?.fields || [
    { id: "summary", label: "Summary", type: "text", required: true, maps_to: "title" },
    { id: "details", label: "Details", type: "textarea", required: false, maps_to: "description" },
  ]);
  const [assignees, setAssignees] = useState<string[]>(form?.assignee_ids || []);
  const [approvers, setApprovers] = useState<string[]>(form?.approver_ids || []);
  const [mode, setMode] = useState(form?.approval_mode || "sequential");
  const [dueIn, setDueIn] = useState(form?.due_in_days?.toString() ?? "");
  const [isPublic, setIsPublic] = useState(form?.is_public ?? false);
  const [active, setActive] = useState(form?.is_active ?? true);
  const [saving, setSaving] = useState(false);

  const update = (i: number, patch: Partial<FormField>) => setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const move = (i: number, d: -1 | 1) => setFields((fs) => { const n = [...fs]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const add = () => setFields((fs) => [...fs, { id: slug("Question", fs.map((f) => f.id)), label: "", type: "text", required: false, maps_to: null }]);
  const mappingTaken = (target: string, i: number) => fields.some((f, j) => j !== i && f.maps_to === target);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = fields.map((f) => ({
      ...f, label: f.label.trim(), options: f.type === "select" ? (f.options || []).map((o) => o.trim()).filter(Boolean) : undefined,
      maps_to: f.maps_to || null, help: f.help?.trim() || undefined,
    }));
    if (clean.some((f) => !f.label)) return toast.error(new Error("Every field needs a label"));
    setSaving(true);
    const body = {
      title: title.trim(), description: description.trim() || null, tasklist_id: tasklistId || null, fields: clean,
      assignee_ids: assignees, approver_ids: approvers, approval_mode: mode, due_in_days: dueIn === "" ? null : Number(dueIn),
      is_public: isPublic, is_active: active,
    };
    try {
      if (form) await api.patch(`/forms/${form.id}`, body); else await api.post(`/projects/${project.id}/forms`, body);
      toast.success(form ? "Form saved" : "Form created");
      onSaved();
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };

  return (
    <Modal title={form ? "Edit form" : "New request form"} onClose={onClose} width="max-w-3xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="form-builder" loading={saving}>{form ? "Save" : "Create form"}</Button></>}>
      <form id="form-builder" onSubmit={submit} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Form title"><input className="input" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="e.g. Design request" /></Field>
          <Field label="Create tasks in">
            <select className="input" value={tasklistId} onChange={(e) => setTasklistId(e.target.value)}>
              <option value="">First tasklist</option>
              {tasklists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Description (shown on the form)"><textarea className="input min-h-16" maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>

        <div>
          <div className="mb-2 flex items-center"><span className="text-[13px] font-semibold">Questions</span><span className="ml-2 text-xs text-subtle">Choose which answer fills the task title, description, due date or a custom field.</span></div>
          <ol className="space-y-2">
            {fields.map((f, i) => (
              <li key={i} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-5 text-xs text-subtle">{i + 1}.</span>
                  <input className="input min-w-40 flex-1" placeholder="Question" maxLength={200} value={f.label}
                    onChange={(e) => update(i, { label: e.target.value, ...(form?.fields.some((x) => x.id === f.id) ? {} : { id: slug(e.target.value, fields.filter((_, j) => j !== i).map((x) => x.id)) }) })} />
                  <select className="input w-36" value={f.type} aria-label="Answer type" onChange={(e) => {
                    const type = e.target.value as FormFieldType;
                    const bad = (f.maps_to === "title" && !["text", "select", "email"].includes(type)) || (f.maps_to === "due_date" && type !== "date");
                    update(i, { type, maps_to: bad ? null : f.maps_to, options: type === "select" ? f.options || ["Option 1"] : undefined });
                  }}>
                    {(Object.keys(TYPE_LABEL) as FormFieldType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                  </select>
                  <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={f.required} onChange={(e) => update(i, { required: e.target.checked })} />Required</label>
                  <div className="ml-auto flex">
                    <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-3.5" /></IconButton>
                    <IconButton label="Move down" disabled={i === fields.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-3.5" /></IconButton>
                    <IconButton label="Remove question" disabled={fields.length === 1} onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}><X className="size-3.5" /></IconButton>
                  </div>
                </div>
                <div className="mt-2 grid gap-2 pl-7 sm:grid-cols-2">
                  {f.type === "select" && (
                    <input className="input sm:col-span-2" placeholder="Options, separated by commas" value={(f.options || []).join(", ")}
                      onChange={(e) => update(i, { options: e.target.value.split(",").map((o) => o.trimStart()) })} />
                  )}
                  <input className="input" placeholder="Help text (optional)" maxLength={300} value={f.help || ""} onChange={(e) => update(i, { help: e.target.value })} />
                  <select className="input" value={f.maps_to || ""} aria-label="Fills task property" onChange={(e) => update(i, { maps_to: e.target.value || null })}>
                    <option value="">Only in the task description</option>
                    {["text", "select", "email"].includes(f.type) && <option value="title" disabled={mappingTaken("title", i)}>Fills the task title</option>}
                    <option value="description" disabled={mappingTaken("description", i)}>Starts the task description</option>
                    {f.type === "date" && <option value="due_date" disabled={mappingTaken("due_date", i)}>Sets the due date</option>}
                    {customFields.map((c) => <option key={c.id} value={`cf:${c.id}`} disabled={mappingTaken(`cf:${c.id}`, i)}>Fills “{c.name}”</option>)}
                  </select>
                </div>
              </li>
            ))}
          </ol>
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={add} disabled={fields.length >= 40}><Plus className="size-3.5" />Add question</Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className="label">Assign new tasks to</span><UserPicker users={project.members} value={assignees} onChange={setAssignees} max={160} /></div>
          <div>
            <span className="label">Approvers (optional)</span>
            <UserPicker users={project.members} value={approvers} onChange={setApprovers} max={160} />
            {approvers.length > 0 && (
              <select className="input mt-2" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                <option value="sequential">Approve in the order chosen</option>
                <option value="parallel">Everyone approves at once</option>
              </select>
            )}
            <p className="mt-1 text-xs text-subtle">{approvers.length ? "The task is created only once the request is approved." : "Without approvers, every submission becomes a task straight away."}</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Due date" hint="Used when no answer sets it"><div className="flex items-center gap-2"><input type="number" min={0} max={365} className="input w-20" value={dueIn} onChange={(e) => setDueIn(e.target.value)} placeholder="—" /><span className="text-xs text-muted">days after submission</span></div></Field>
          <label className="flex items-start gap-2 pt-6 text-[13px]"><input type="checkbox" className="mt-0.5" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            <span>Public link<span className="block text-xs text-subtle">Anyone with the link can submit, without an account. They give a name and email.</span></span></label>
          <label className="flex items-start gap-2 pt-6 text-[13px]"><input type="checkbox" className="mt-0.5" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>Accepting requests<span className="block text-xs text-subtle">Untick to close the form.</span></span></label>
        </div>
      </form>
    </Modal>
  );
}

function FillForm({ form, onClose, onDone }: { form: RequestForm; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { openTask } = useUI();
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setErrors({});
    try {
      const { submission } = await api.post<{ submission: { status: string; task_id?: string } }>(`/forms/${form.id}/submit`, { data: values });
      if (submission.status === "pending_approval") toast.success("Request sent for approval. The task is created once it’s approved");
      else { toast.success("Request submitted. A task was created"); if (submission.task_id) openTask(submission.task_id); }
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.details) setErrors(err.details);
      toast.error(err);
    } finally { setSaving(false); }
  };
  return (
    <Modal title={form.title} onClose={onClose} width="max-w-xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="fill-form" loading={saving}><Send className="size-3.5" />Submit</Button></>}>
      <form id="fill-form" onSubmit={submit} noValidate>
        {form.description && <p className="mb-4 whitespace-pre-wrap text-[13px] text-muted">{form.description}</p>}
        <FormRenderer fields={form.fields} values={values} onChange={setValues} errors={errors} />
      </form>
    </Modal>
  );
}

const SUB_STATUS: Record<FormSubmission["status"], [string, string]> = {
  task_created: ["Task created", "text-emerald-700 dark:text-emerald-400"],
  pending_approval: ["Awaiting approval", "text-amber-700 dark:text-amber-400"],
  rejected: ["Rejected", "text-rose-700 dark:text-rose-400"],
};

function Submissions({ form, onClose }: { form: RequestForm; onClose: () => void }) {
  const q = useApi<{ submissions: FormSubmission[] }>(`/forms/${form.id}/submissions`);
  const { openTask } = useUI();
  const router = useRouter();
  const first = form.fields.find((f) => f.maps_to === "title") || form.fields[0];
  return (
    <Modal title={`Submissions · ${form.title}`} onClose={onClose} width="max-w-3xl">
      {!q.data ? <div className="flex justify-center p-6"><Spinner /></div> : !q.data.submissions.length ? (
        <EmptyState icon={<Inbox />} title="No submissions yet" />
      ) : (
        <div className="-mx-5 overflow-x-auto max-md:-mx-4">
          <table className="w-full text-[13px]">
            <thead className="text-left text-xs text-muted"><tr className="border-b border-border"><th className="px-5 py-2 font-medium">{first?.label || "Request"}</th><th className="px-3 py-2 font-medium">From</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">When</th></tr></thead>
            <tbody>
              {q.data.submissions.map((s) => (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="max-w-64 px-5 py-2"><span className="line-clamp-2">{first ? String(s.data[first.id] ?? "—") : "—"}</span></td>
                  <td className="px-3 py-2"><span className="block">{s.submitted_by_name || s.submitter_name || "—"}</span>{!s.submitted_by && s.submitter_email && <span className="text-xs text-subtle">{s.submitter_email} · public</span>}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <span className={SUB_STATUS[s.status][1]}>{SUB_STATUS[s.status][0]}</span>
                    {s.task_id && <button className="ml-2 text-xs text-primary hover:underline" onClick={() => openTask(s.task_id!)}>Open task</button>}
                    {s.approval_id && s.status !== "task_created" && <button className="ml-2 text-xs text-primary hover:underline" onClick={() => router.push(`/approvals?scope=all&a=${s.approval_id}`)}>Approval</button>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted">{relTime(s.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
