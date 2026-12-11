"use client";
import { SaveTemplateModal } from "@/components/templates/Templates";
import { useAuth } from "@/components/providers/AuthProvider";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { Circle, CircleCheck, Clock, Copy, EllipsisVertical, FolderInput, LayoutTemplate, Plus, Stamp, Tag, Trash2, UserPlus, X } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { formatMinutes, isOverdue, relTime, shortDate } from "@/lib/format";
import { Drawer, ConfirmDialog } from "@/components/ui/Modal";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { PageLoader, ErrorState, Tabs } from "@/components/ui/misc";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { MentionTextarea, encodeMentions } from "@/components/ui/MentionTextarea";
import { renderMessage } from "@/lib/markdown";
import { CustomFieldInput, RecurrenceEditor, TaskDependencies, TransferModal } from "./TaskPlanning";
import { AttachmentList, attachmentForm, useAttachPicker } from "@/components/files/Attachments";
import { RequestApprovalModal } from "@/components/approvals/RequestApprovalModal";
import { UserPicker } from "@/components/ui/UserPicker";
import { TaskFollowers, TaskReminders } from "./TaskWatchers";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { useUser } from "@/components/providers/AuthProvider";
import type { Comment, Label, ProjectDetail, Stage, Task, TaskDetail } from "@/lib/types";
import { useUndoDelete } from "@/components/trash/undo";

type Resp = { task: TaskDetail; subtasks: Task[]; comments: Comment[]; activity: { id: string; summary: string; created_at: string; full_name: string; avatar_color: string | null }[] };
const LABEL_COLORS = ["#ef4444", "#f59e0b", "#10b981", "#0ea5e9", "#6366f1", "#ec4899", "#64748b"];

export default function TaskDrawer({ taskId, onClose, onChange, onOpenTask }: { taskId: string; onClose: () => void; onChange: () => void; onOpenTask: (id: string) => void }) {
  const toast = useToast();
  const undo = useUndoDelete();
  const me = useUser();
  const { openAddTime } = useUI();
  const { data, error, loading, reload, setData } = useApi<Resp>(`/tasks/${taskId}`);
  const projectId = data?.task.project_id;
  const project = useApi<{ project: ProjectDetail; stages: Stage[] }>(projectId ? `/projects/${projectId}` : null);
  const [tab, setTab] = useState<"comments" | "activity">("comments");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [progress, setProgress] = useState(0);
  const [comment, setComment] = useState("");
  const [subtask, setSubtask] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [transfer, setTransfer] = useState<"copy" | "move" | null>(null);
  const [approval, setApproval] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [sending, setSending] = useState(false);
  const attach = useAttachPicker();
  const { can, isExternal } = useAuth();

  useEffect(() => {
    if (!data) return;
    setTitle(data.task.title);
    setDesc(data.task.description || "");
    setProgress(data.task.progress);
  }, [data]);

  if (loading && !data) return <Drawer onClose={onClose}><PageLoader /></Drawer>;
  if (error || !data) return <Drawer onClose={onClose}><ErrorState error={error || new Error("Task not found")} /></Drawer>;

  const t = data.task;
  const canEdit = t.can_edit;
  const stages = project.data?.stages || [];
  const members = project.data?.project.members || [];

  const patch = async (body: Record<string, unknown>) => {
    try {
      const r = await api.patch<{ shifted?: { title: string }[]; next_occurrence?: { due_date: string } | null }>(`/tasks/${t.id}`, body);
      if (r.shifted?.length) toast.success(`${r.shifted.length} dependent task${r.shifted.length > 1 ? "s were" : " was"} moved later to keep the order`);
      if (r.next_occurrence) toast.success(`Next one created, due ${shortDate(r.next_occurrence.due_date)}`);
      await reload();
      onChange();
    } catch (e) {
      toast.error(e);
      reload();
    }
  };

  const addSubtask = async () => {
    if (!subtask.trim()) return;
    try {
      await api.post(`/projects/${t.project_id}/tasks`, { title: subtask.trim(), parent_id: t.id });
      setSubtask("");
      reload();
      onChange();
    } catch (e) { toast.error(e); }
  };

  const toggleSub = async (s: Task) => {
    setData((d) => d && { ...d, subtasks: d.subtasks.map((x) => (x.id === s.id ? { ...x, completed: !s.completed } : x)) });
    try { await api.patch(`/tasks/${s.id}`, { completed: !s.completed }); reload(); onChange(); } catch (e) { toast.error(e); reload(); }
  };

  const postComment = async () => {
    if ((!comment.trim() && !attach.files.length) || sending) return;
    setSending(true);
    try {
      const body = encodeMentions(comment.trim(), members);
      const { comment: c } = attach.files.length
        ? await api.upload<{ comment: Comment }>(`/tasks/${t.id}/comments`, attachmentForm({ body }, attach.files))
        : await api.post<{ comment: Comment }>(`/tasks/${t.id}/comments`, { body });
      setData((d) => d && { ...d, comments: [...d.comments, c] });
      setComment("");
      attach.clear();
      reload();
    } catch (e) { toast.error(e); } finally { setSending(false); }
  };
  const deleteComment = async (c: Comment) => {
    if (!window.confirm("Delete this comment and its attachments?")) return;
    try { await api.del(`/task-comments/${c.id}`); setData((d) => d && { ...d, comments: d.comments.filter((x) => x.id !== c.id) }); }
    catch (e) { toast.error(e); }
  };

  const remove = async () => {
    try {
      const r = await api.del<{ trash_id?: string }>(`/tasks/${t.id}`);
      undo("Task", r.trash_id, onChange);
      onChange();
      onClose();
    } catch (e) { toast.error(e); }
  };

  const setLabels = (labels: Label[]) => patch({ labels });

  return (
    <Drawer onClose={onClose}>
      {/* Header */}
      <div className="flex min-w-0 items-center gap-2 border-b border-border px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] text-xs text-muted max-md:px-3">
        <span className="size-2.5 rounded-sm" style={{ background: t.project_color || "#6366f1" }} />
        <span className="truncate max-sm:hidden">{t.project_title}</span>
        <span className="max-sm:hidden">/</span>
        <span className="truncate">{t.tasklist_name}</span>
        {t.parent_id && (<><span>/</span><button className="text-primary hover:underline" onClick={() => onOpenTask(t.parent_id!)}>Parent task</button></>)}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {can("time.log") && (<Button size="sm" variant="outline" onClick={() => openAddTime({ projectId: t.project_id, taskId: t.id, onSaved: reload })}>
            <Clock className="size-3.5" /><span className="max-sm:hidden">Log time</span>
          </Button>)}
          {(t.can_manage || canEdit) && <IconButton label="Delete task" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" /></IconButton>}
          <Popover align="right" trigger={({ toggle }) => <IconButton label="More actions" onClick={toggle}><EllipsisVertical className="size-4" /></IconButton>}>
            {(close) => (<>
              <MenuItem icon={<Copy />} onClick={() => { close(); setTransfer("copy"); }}>Copy to…</MenuItem>
              {!t.parent_id && (t.can_manage || t.created_by === me.id) && <MenuItem icon={<FolderInput />} onClick={() => { close(); setTransfer("move"); }}>Move to…</MenuItem>}
              {!t.parent_id && !isExternal && can("tasks.create") && <MenuItem icon={<LayoutTemplate />} onClick={() => { close(); setSavingTemplate(true); }}>Save as template…</MenuItem>}
              {can("approvals.request") && <MenuItem icon={<Stamp />} onClick={() => { close(); setApproval(true); }}>Request approval…</MenuItem>}
            </>)}
          </Popover>
          <IconButton label="Close" onClick={onClose}><X className="size-4" /></IconButton>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="px-6 pt-5 max-md:px-4 max-md:pt-4">
          <div className="flex items-start gap-3">
            <button disabled={!canEdit} onClick={() => patch({ completed: !t.completed })} className="mt-1 text-muted hover:text-green-600 disabled:cursor-not-allowed" aria-label={t.completed ? "Mark incomplete" : "Mark complete"}>
              {t.completed ? <CircleCheck className="size-6 text-green-600" /> : <Circle className="size-6" />}
            </button>
            <textarea
              value={title}
              disabled={!canEdit}
              rows={1}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => title.trim() && title !== t.title && patch({ title: title.trim() })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
              className={clsx("field-sizing-content w-full resize-none bg-transparent text-xl font-semibold outline-none", t.completed && "text-muted line-through")}
            />
          </div>

          {/* Properties */}
          <dl className="mt-5 grid grid-cols-[110px_minmax(0,1fr)] items-center gap-x-4 max-sm:grid-cols-[88px_minmax(0,1fr)] max-sm:gap-x-3 gap-y-3 text-[13px]">
            <dt className="text-muted">Stage</dt>
            <dd>
              <select disabled={!canEdit} value={t.stage_id || ""} onChange={(e) => patch({ stage_id: e.target.value || null })}
                className="h-7 rounded-md px-2 text-xs font-semibold text-white outline-none disabled:opacity-80" style={{ background: t.stage_color || "#475569" }}>
                {stages.map((s) => <option key={s.id} value={s.id} className="bg-surface text-text">{s.name}</option>)}
              </select>
            </dd>

            <dt className="text-muted">Progress</dt>
            <dd className="flex items-center gap-3">
              <input type="range" min={0} max={100} step={5} value={progress} disabled={!canEdit}
                onChange={(e) => setProgress(Number(e.target.value))}
                onPointerUp={() => progress !== t.progress && patch({ progress })}
                onKeyUp={() => progress !== t.progress && patch({ progress })}
                className="w-56 max-w-full accent-[var(--success)]" aria-label="Progress" />
              <span className="w-10 text-right font-semibold tabular-nums">{progress}%</span>
            </dd>

            <dt className="text-muted">Assignees</dt>
            <dd className="flex flex-wrap items-center gap-1.5">
              {t.assignees.map((a) => (
                <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface-3 py-0.5 pl-0.5 pr-2 text-xs">
                  <Avatar user={a} size="xs" />{a.full_name}
                </span>
              ))}
              {t.can_manage && (
                <Popover className="w-72 p-2" trigger={({ toggle }) => (
                  <button onClick={toggle} className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-border-strong px-2 text-xs text-muted hover:text-text"><UserPlus className="size-3" />Assign</button>
                )}>
                  <UserPicker users={members} value={t.assignees.map((a) => a.id)} onChange={(ids) => patch({ assignee_ids: ids })} max={220} />
                </Popover>
              )}
              {!t.assignees.length && !t.can_manage && <span className="text-subtle">Unassigned</span>}
            </dd>

            <dt className="text-muted">Followers</dt>
            <dd><TaskFollowers task={t} members={members} onChange={(f) => setData((d) => d && { ...d, task: { ...d.task, ...f } })} /></dd>

            <dt className="text-muted">Dates</dt>
            <dd className="flex items-center gap-2 max-sm:flex-col max-sm:items-stretch max-sm:gap-1">
              <input type="date" disabled={!canEdit} className="input h-7 w-36 max-sm:w-full" value={t.start_date || ""} onChange={(e) => patch({ start_date: e.target.value || null })} aria-label="Start date" />
              <span className="text-subtle max-sm:hidden">→</span>
              <input type="date" disabled={!canEdit} className={clsx("input h-7 w-36 max-sm:w-full", isOverdue(t.due_date, t.completed) && "border-red-400 text-danger")} value={t.due_date || ""} onChange={(e) => patch({ due_date: e.target.value || null })} aria-label="Due date" />
            </dd>

            <dt className="text-muted">Reminders</dt>
            <dd><TaskReminders task={t} onChange={(reminders) => setData((d) => d && { ...d, task: { ...d.task, reminders } })} /></dd>

            {!t.parent_id && (<>
              <dt className="text-muted">Repeat</dt>
              <dd><RecurrenceEditor value={t.recurrence} disabled={!canEdit} hasDueDate={!!t.due_date} onChange={(recurrence) => patch({ recurrence })} /></dd>
            </>)}

            <dt className="self-start pt-1 text-muted">Dependencies</dt>
            <dd><TaskDependencies task={t} onChange={() => { reload(); onChange(); }} onOpenTask={onOpenTask} /></dd>

            <dt className="text-muted">Labels</dt>
            <dd className="flex flex-wrap items-center gap-1.5">
              {t.labels.map((l, i) => (
                <span key={i} className="inline-flex h-5 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-white" style={{ background: l.color }}>
                  {l.name}
                  {canEdit && <button onClick={() => setLabels(t.labels.filter((_, j) => j !== i))} aria-label={`Remove ${l.name}`}><X className="size-3" /></button>}
                </span>
              ))}
              {canEdit && <LabelAdder onAdd={(l) => setLabels([...t.labels, l])} />}
            </dd>

            {t.custom_fields.map((f) => (
              <div key={f.id} className="contents">
                <dt className="truncate text-muted" title={f.name}>{f.name}</dt>
                <dd><CustomFieldInput field={f} value={t.custom[f.id]} disabled={!canEdit} onSave={(v) => patch({ custom_fields: { [f.id]: v } })} /></dd>
              </div>
            ))}

            <dt className="text-muted">Time logged</dt>
            <dd>{formatMinutes(t.logged_minutes)}</dd>

            <dt className="text-muted">Created</dt>
            <dd className="text-muted">{t.creator?.full_name || "—"} · {shortDate(t.created_at)}</dd>
          </dl>

          {/* Description */}
          <div className="mt-6">
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Description</div>
            <textarea value={desc} disabled={!canEdit} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc !== (t.description || "") && patch({ description: desc || null })}
              placeholder={canEdit ? "Add more details…" : "No description"} rows={4} className="input min-h-24" />
          </div>

          {/* Subtasks */}
          {!t.parent_id && (
            <div className="mt-6">
              <div className="mb-1.5 flex items-center text-xs font-semibold uppercase tracking-wide text-muted">
                Subtasks <span className="ml-1.5 font-normal normal-case">{data.subtasks.filter((s) => s.completed).length}/{data.subtasks.length}</span>
              </div>
              <div className="rounded-md border border-border">
                {data.subtasks.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 border-b border-border px-2.5 py-1.5 last:border-0">
                    <button onClick={() => toggleSub(s)} aria-label="Toggle subtask">{s.completed ? <CircleCheck className="size-4 text-green-600" /> : <Circle className="size-4 text-muted" />}</button>
                    <button onClick={() => onOpenTask(s.id)} className={clsx("flex-1 text-left hover:text-primary", s.completed && "text-muted line-through")}>{s.title}</button>
                    {s.assignees.slice(0, 2).map((a) => <Avatar key={a.id} user={a} size="xs" />)}
                  </div>
                ))}
                <div className="flex items-center gap-2 px-2.5 py-1">
                  <Plus className="size-4 text-subtle" />
                  <input value={subtask} onChange={(e) => setSubtask(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addSubtask()}
                    placeholder="Add a subtask and press Enter" className="h-7 flex-1 bg-transparent outline-none" />
                </div>
              </div>
            </div>
          )}

          {/* Comments / activity */}
          <div className="mt-6 border-b border-border">
            <Tabs value={tab} onChange={setTab} tabs={[{ value: "comments", label: `Comments (${data.comments.length})` }, { value: "activity", label: "Activity" }]} />
          </div>
        </div>
        <div className="px-6 py-4 max-md:px-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))]">
          {tab === "comments" ? (
            <div className="space-y-4">
              {data.comments.map((c) => (
                <div key={c.id} className="group flex gap-2.5">
                  <Avatar user={c} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center text-xs"><span className="font-semibold">{c.full_name}</span>&nbsp;<span className="text-subtle">· {relTime(c.created_at)}</span>
                      {(c.user_id === me.id || t.can_manage) && (
                        <button onClick={() => deleteComment(c)} className="ml-auto rounded p-0.5 text-subtle opacity-0 hover:bg-surface-3 hover:text-danger group-hover:opacity-100 focus:opacity-100" aria-label="Delete comment"><Trash2 className="size-3.5" /></button>
                      )}
                    </div>
                    {c.body && <div className="mt-0.5 break-words">{renderMessage(c.body)}</div>}
                    <AttachmentList items={c.attachments} />
                  </div>
                </div>
              ))}
              {can("comments.post") && <div className="space-y-1.5"
                onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
                onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); attach.add(e.dataTransfer.files); } }}>
                <div className="flex gap-2">
                  <MentionTextarea value={comment} onChange={setComment} users={members} rows={2} placeholder="Write a comment… Type @ to mention someone (⌘+Enter to send)"
                    onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) postComment(); }} className="input" />
                  <div className="flex flex-col items-center gap-1">
                    <Button onClick={postComment} disabled={!comment.trim() && !attach.files.length} loading={sending}>Send</Button>
                    {attach.button}
                  </div>
                </div>
                {attach.chips}
              </div>}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {data.activity.map((a) => (
                <li key={a.id} className="flex items-center gap-2 text-[13px]">
                  <Avatar user={a} size="xs" />
                  <span><span className="font-medium">{a.full_name}</span> <span className="text-muted">{a.summary}</span></span>
                  <span className="ml-auto text-xs text-subtle">{relTime(a.created_at)}</span>
                </li>
              ))}
              {!data.activity.length && <li className="text-subtle">No activity yet</li>}
            </ul>
          )}
        </div>
      </div>
      {confirmDelete && (
        <ConfirmDialog title="Delete task?" body={<>“{t.title}” and its subtasks will move to the trash. You can restore them for 30 days.</>} onClose={() => setConfirmDelete(false)} onConfirm={remove} />
      )}
      {approval && (
        <RequestApprovalModal projectId={t.project_id} people={members} taskId={t.id} subject={`"${t.title}"`} onClose={() => setApproval(false)} />
      )}
      {savingTemplate && <SaveTemplateModal kind="task" sourceId={t.id} defaultName={t.title} onClose={() => setSavingTemplate(false)} />}
      {transfer && (
        <TransferModal mode={transfer} taskIds={[t.id]} sourceProjectId={t.project_id} onClose={() => setTransfer(null)}
          onDone={(projectId) => { onChange(); if (transfer === "move" && projectId !== t.project_id) onClose(); else reload(); }} />
      )}
    </Drawer>
  );
}

function LabelAdder({ onAdd }: { onAdd: (l: Label) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(LABEL_COLORS[0]);
  return (
    <Popover className="w-56 p-2.5" trigger={({ toggle }) => (
      <button onClick={toggle} className="inline-flex h-5 items-center gap-1 rounded border border-dashed border-border-strong px-1.5 text-[11px] text-muted hover:text-text"><Tag className="size-3" />Add</button>
    )}>
      {(close) => (
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onAdd({ name: name.trim(), color }); setName(""); close(); } }} className="space-y-2">
          <input className="input" autoFocus placeholder="Label name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          <div className="flex gap-1.5">
            {LABEL_COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} className={clsx("size-5 rounded-full", color === c && "ring-2 ring-offset-2 ring-offset-surface")} style={{ background: c, ["--tw-ring-color" as string]: c }} aria-label={c} />
            ))}
          </div>
          <Button type="submit" size="sm" className="w-full">Add label</Button>
        </form>
      )}
    </Popover>
  );
}
