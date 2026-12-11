"use client";
import { useAuth } from "@/components/providers/AuthProvider";
import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, MessageSquareText, Pencil, Pin, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsMobile } from "@/lib/useIsMobile";
import { relTime } from "@/lib/format";
import { mentionPlain, renderMarkdown } from "@/lib/markdown";
import { MentionTextarea, decodeMentions, encodeMentions } from "@/components/ui/MentionTextarea";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUser } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Field, PageLoader } from "@/components/ui/misc";
import { AttachmentList, attachmentForm, useAttachPicker } from "@/components/files/Attachments";
import type { Attachment, Comment, Discussion } from "@/lib/types";
import { useUndoDelete } from "@/components/trash/undo";

type Detail = { discussion: Discussion & { author: { id: string; full_name: string; avatar_color: string | null } | null; can_edit: boolean; can_pin: boolean; attachments: Attachment[] }; comments: Comment[] };

export default function DiscussionsPage() {
  const { project } = useProject();
  const { can } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const active = params.get("d");
  const mobile = useIsMobile();
  const list = useApi<{ discussions: Discussion[] }>(`/projects/${project.id}/discussions`);
  const [composer, setComposer] = useState<{ id?: string; title: string; body: string } | null>(null);
  useSocketEvent<{ projectId: string; kind: string }>("module:changed", (e) => e.projectId === project.id && e.kind === "discussions" && list.reload());

  const open = (id: string | null) => router.replace(`/projects/${project.id}/discussions${id ? `?d=${id}` : ""}`);
  useEffect(() => {
    // Phones open on the list; wider screens preselect the first thread.
    if (!active && !mobile && list.data?.discussions.length) open(list.data.discussions[0].id);
  }, [list.data, mobile]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex h-full">
      <aside className={clsx("flex w-80 shrink-0 flex-col border-r border-border max-md:w-full max-md:border-r-0", active && "max-md:hidden")}>
        <div className="flex h-12 items-center gap-2 border-b border-border px-4">
          <MessageSquareText className="size-4 text-muted" /><h1 className="font-semibold">Discussions</h1>
          {can("discussions.create") && <Button size="sm" className="ml-auto" onClick={() => setComposer({ title: "", body: "" })}><Plus className="size-3.5" />New</Button>}
        </div>
        <div className="flex-1 overflow-y-auto">
          {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <PageLoader /> : !list.data.discussions.length ? (
            <EmptyState icon={<MessageSquareText />} title="No discussions yet" body="Start a thread for decisions, feedback or questions." />
          ) : list.data.discussions.map((d) => (
            <button key={d.id} onClick={() => open(d.id)} className={clsx("block w-full border-b border-border px-4 py-3 text-left", active === d.id ? "bg-primary-soft" : "hover:bg-surface-2")}>
              <div className="flex items-center gap-1.5 font-medium">{d.pinned && <Pin className="size-3 shrink-0 text-amber-600" />}<span className="truncate">{d.title}</span></div>
              {d.body && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{mentionPlain(d.body)}</p>}
              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-subtle">
                <Avatar user={{ full_name: d.full_name || "?", avatar_color: d.avatar_color }} size="xs" />{d.full_name}<span>·</span>{d.reply_count} {d.reply_count === 1 ? "reply" : "replies"}<span className="ml-auto">{relTime(d.last_reply_at || d.created_at)}</span>
              </div>
            </button>
          ))}
        </div>
      </aside>
      <section className={clsx("min-w-0 flex-1", !active && "max-md:hidden")}>
        {active ? <Thread key={active} id={active} onBack={() => open(null)} onEdit={(d) => setComposer({ id: d.id, title: d.title, body: decodeMentions(d.body || "") })} onDeleted={() => { open(null); list.reload(); }} onChanged={list.reload} />
          : <EmptyState icon={<MessageSquareText />} title="Select a discussion" />}
      </section>
      {composer && <Composer projectId={project.id} initial={composer} onClose={() => setComposer(null)} onSaved={(id) => { setComposer(null); list.reload(); open(id); }} />}
    </div>
  );
}

function Thread({ id, onBack, onEdit, onDeleted, onChanged }: { id: string; onBack: () => void; onEdit: (d: Discussion) => void; onDeleted: () => void; onChanged: () => void }) {
  const me = useUser();
  const toast = useToast();
  const undo = useUndoDelete();
  const { project } = useProject();
  const { data, error, reload, setData } = useApi<Detail>(`/discussions/${id}`);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const attach = useAttachPicker();
  const { can } = useAuth();
  useSocketEvent<{ projectId: string; discussionId: string }>("discussion:comment", (e) => e.discussionId === id && reload());

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoader />;
  const d = data.discussion;

  const send = async () => {
    if (!reply.trim() && !attach.files.length) return;
    setSending(true);
    try {
      const body = encodeMentions(reply.trim(), project.members);
      const { comment } = attach.files.length
        ? await api.upload<{ comment: Comment }>(`/discussions/${id}/comments`, attachmentForm({ body }, attach.files))
        : await api.post<{ comment: Comment }>(`/discussions/${id}/comments`, { body });
      setData({ ...data, comments: [...data.comments, comment] });
      setReply("");
      attach.clear();
      onChanged();
    } catch (e) { toast.error(e); } finally { setSending(false); }
  };
  const pin = async () => { try { await api.patch(`/discussions/${id}`, { pinned: !d.pinned }); reload(); onChanged(); } catch (e) { toast.error(e); } };
  const del = async () => { try { const r = await api.del<{ trash_id?: string }>(`/discussions/${id}`); undo("Discussion", r.trash_id, onChanged); onDeleted(); } catch (e) { toast.error(e); } };
  const delComment = async (cid: string) => {
    try { await api.del(`/discussion-comments/${cid}`); setData({ ...data, comments: data.comments.filter((c) => c.id !== cid) }); } catch (e) { toast.error(e); }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-6 max-md:px-2">
        <IconButton label="Back to discussions" className="size-9 md:hidden" onClick={onBack}><ArrowLeft className="size-5" /></IconButton>
        <h2 className="truncate text-[15px] font-semibold">{d.title}</h2>
        <div className="ml-auto flex items-center gap-1">
          {d.can_pin && <IconButton label={d.pinned ? "Unpin" : "Pin"} active={d.pinned} onClick={pin}><Pin className="size-4" /></IconButton>}
          {d.can_edit && <IconButton label="Edit" onClick={() => onEdit(d)}><Pencil className="size-4" /></IconButton>}
          {d.can_edit && <IconButton label="Delete" onClick={() => setConfirm(true)}><Trash2 className="size-4" /></IconButton>}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 max-md:px-4 max-md:py-4">
        <article className="flex gap-3">
          <Avatar user={d.author} size="md" />
          <div className="min-w-0 flex-1">
            <div className="text-[13px]"><b>{d.author?.full_name || "Unknown"}</b> <span className="text-xs text-subtle">· {relTime(d.created_at)}</span></div>
            <div className="text-[13px]">{d.body ? renderMarkdown(d.body) : !d.attachments.length && <span className="text-subtle">No description</span>}</div>
            <AttachmentList items={d.attachments} />
          </div>
        </article>
        <div className="my-5 flex items-center gap-3 text-xs text-subtle"><div className="h-px flex-1 bg-border" />{data.comments.length} {data.comments.length === 1 ? "reply" : "replies"}<div className="h-px flex-1 bg-border" /></div>
        <ul className="space-y-4">
          {data.comments.map((c) => (
            <li key={c.id} className="group flex gap-3">
              <Avatar user={c} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center text-[13px]"><b>{c.full_name}</b><span className="ml-1.5 text-xs text-subtle">· {relTime(c.created_at)}</span>
                  {(c.user_id === me.id || project.can_manage) && <button onClick={() => delComment(c.id)} className="ml-auto text-subtle opacity-0 hover:text-danger group-hover:opacity-100" aria-label="Delete reply"><Trash2 className="size-3.5" /></button>}
                </div>
                {c.body && <div className="text-[13px]">{renderMarkdown(c.body)}</div>}
                <AttachmentList items={c.attachments} />
              </div>
            </li>
          ))}
        </ul>
      </div>
      {can("comments.post") && <div className="space-y-2 border-t border-border p-4 max-md:p-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
        onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); attach.add(e.dataTransfer.files); } }}>
        <div className="flex gap-2">
          <MentionTextarea className="input" rows={3} placeholder="Write a reply… Type @ to mention someone. Markdown supported (⌘+Enter to send)" value={reply} onChange={setReply} users={project.members}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }} />
          <div className="flex flex-col items-center justify-end gap-1">
            {attach.button}
            <Button onClick={send} loading={sending} disabled={!reply.trim() && !attach.files.length}>Reply</Button>
          </div>
        </div>
        {attach.chips}
      </div>}
      {confirm && <ConfirmDialog title="Delete discussion?" body="The discussion and all replies move to the trash for 30 days." onClose={() => setConfirm(false)} onConfirm={del} />}
    </div>
  );
}

function Composer({ projectId, initial, onClose, onSaved }: { projectId: string; initial: { id?: string; title: string; body: string }; onClose: () => void; onSaved: (id: string) => void }) {
  const toast = useToast();
  const { project } = useProject();
  const [f, setF] = useState(initial);
  const [saving, setSaving] = useState(false);
  const attach = useAttachPicker();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    setSaving(true);
    try {
      const body = encodeMentions(f.body, project.members);
      if (f.id) { await api.patch(`/discussions/${f.id}`, { title: f.title.trim(), body }); onSaved(f.id); }
      else {
        const r = attach.files.length
          ? await api.upload<{ discussion: { id: string } }>(`/projects/${projectId}/discussions`, attachmentForm({ title: f.title.trim(), body }, attach.files))
          : await api.post<{ discussion: { id: string } }>(`/projects/${projectId}/discussions`, { title: f.title.trim(), body });
        onSaved(r.discussion.id);
      }
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };
  return (
    <Modal title={f.id ? "Edit discussion" : "Start a discussion"} onClose={onClose} width="max-w-2xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="disc-form" loading={saving}>{f.id ? "Save" : "Post"}</Button></>}>
      <form id="disc-form" onSubmit={submit} className="space-y-3">
        <Field label="Title"><input className="input" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></Field>
        <Field label="Message" hint="Markdown: # headings, **bold**, - lists, > quotes, ```code```. Type @ to mention someone."><MentionTextarea placement="below" className="input font-mono text-[12.5px]" rows={10} value={f.body} users={project.members} onChange={(body) => setF({ ...f, body })} /></Field>
        {!f.id && <div className="flex flex-wrap items-center gap-2">{attach.button}<span className="text-xs text-subtle">{attach.files.length ? "" : "Attach files"}</span>{attach.chips}</div>}
      </form>
    </Modal>
  );
}
