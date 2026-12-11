"use client";
/* eslint-disable @next/next/no-img-element -- uploads are permission-checked via the session cookie, so they bypass the Next image optimizer */
import { useAuth } from "@/components/providers/AuthProvider";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Download, Eye, Folder, FolderOpen, History, MoreHorizontal, Pencil, RotateCcw, Stamp, Trash2, Upload, X } from "lucide-react";
import { api, fileUrl } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { formatBytes, relTime } from "@/lib/format";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { EmptyState, Field, Spinner } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import { RequestApprovalModal } from "@/components/approvals/RequestApprovalModal";
import type { FileItem, FileVersion, UserLite } from "@/lib/types";
import { PREVIEWABLE, fileIcon, proofKindOf } from "@/components/files/fileIcon";
import { useUndoDelete } from "@/components/trash/undo";

const PROOF_BADGE: Record<string, [string, string]> = {
  in_review: ["In review", "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"],
  approved: ["Approved", "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"],
  changes_requested: ["Changes requested", "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300"],
  closed: ["Review closed", "bg-surface-3 text-muted"],
};
const APPROVAL_BADGE: Record<string, [string, string]> = {
  pending: ["Awaiting approval", "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"],
  approved: ["Approved", "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"],
  rejected: ["Rejected", "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300"],
};

export default function FilesPage() {
  const { project } = useProject();
  const { can } = useAuth();
  const toast = useToast();
  const undo = useUndoDelete();
  const router = useRouter();
  const [versions, setVersions] = useState<FileItem | null>(null);
  const [review, setReview] = useState<FileItem | null>(null);
  const [approve, setApprove] = useState<FileItem | null>(null);
  const q = useApi<{ files: FileItem[] }>(`/projects/${project.id}/files`);
  useSocketEvent<{ projectId: string; kind: string }>("module:changed", (e) => e.projectId === project.id && e.kind === "files" && q.reload());
  const [folder, setFolder] = useState<string | null | "__all">("__all");
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<FileItem | null>(null);
  const [edit, setEdit] = useState<FileItem | null>(null);
  const [del, setDel] = useState<FileItem | null>(null);
  const [newFolder, setNewFolder] = useState(false);
  const [extraFolders, setExtraFolders] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const files = q.data?.files || [];
  const folders = Array.from(new Set([...files.map((f) => f.folder).filter((f): f is string => !!f), ...extraFolders])).sort();
  const shown = folder === "__all" ? files : files.filter((f) => (f.folder || null) === folder);

  const upload = async (list: FileList | File[]) => {
    const arr = Array.from(list);
    if (!arr.length) return;
    const fd = new FormData();
    arr.forEach((f) => fd.append("files", f));
    if (folder && folder !== "__all") fd.append("folder", folder);
    setProgress(0);
    try {
      await api.upload(`/projects/${project.id}/files`, fd, setProgress);
      toast.success(`Uploaded ${arr.length} file${arr.length > 1 ? "s" : ""}`);
      q.reload();
    } catch (e) { toast.error(e); } finally { setProgress(null); if (input.current) input.current.value = ""; }
  };
  const remove = async () => {
    if (!del) return;
    try { const r = await api.del<{ trash_id?: string }>(`/files/${del.id}`); undo(`"${del.original_name}"`, r.trash_id, q.reload); setDel(null); q.reload(); } catch (e) { toast.error(e); }
  };

  return (
    <div className="relative flex h-full max-md:flex-col"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={(e) => { e.preventDefault(); setDragging(false); void upload(e.dataTransfer.files); }}>
      <aside className="w-56 shrink-0 border-r border-border bg-surface-2 p-2 max-md:no-scrollbar max-md:flex max-md:w-auto max-md:gap-1 max-md:overflow-x-auto max-md:border-b max-md:border-r-0 max-md:order-2">
        <div className="mb-1 flex items-center px-2 pt-1 max-md:hidden text-[11px] font-semibold uppercase tracking-wide text-subtle">Folders
          <button className="ml-auto text-primary hover:underline normal-case tracking-normal" onClick={() => setNewFolder(true)}>+ New</button>
        </div>
        {([["__all", `All files`, files.length], [null, "Unfiled", files.filter((f) => !f.folder).length], ...folders.map((f) => [f, f, files.filter((x) => x.folder === f).length])] as [string | null, string, number][]).map(([v, label, n]) => (
          <button key={String(v)} onClick={() => setFolder(v)} className={clsx("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-surface-3 max-md:w-auto max-md:shrink-0 max-md:ring-1 max-md:ring-border", folder === v && "bg-primary-soft text-primary hover:bg-primary-soft")}>
            {folder === v ? <FolderOpen className="size-4" /> : <Folder className="size-4 text-muted" />}<span className="truncate">{label}</span><span className="ml-auto text-xs text-subtle">{n}</span>
          </button>
        ))}
        <button className="shrink-0 rounded-md px-2.5 text-[13px] text-primary md:hidden" onClick={() => setNewFolder(true)}>+ Folder</button>
      </aside>

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col max-md:contents">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4 max-md:order-1 max-md:px-3">
          <h1 className="truncate font-semibold">{folder === "__all" ? "All files" : folder || "Unfiled"}</h1>
          <span className="shrink-0 text-xs text-subtle max-sm:hidden">{shown.length} file{shown.length === 1 ? "" : "s"} · {formatBytes(shown.reduce((s, f) => s + Number(f.size_bytes), 0))}</span>
          <div className="ml-auto flex items-center gap-2">
            {progress !== null && <div className="flex items-center gap-2 text-xs text-muted"><div className="h-1.5 w-28 overflow-hidden max-sm:w-14 rounded-full bg-surface-3"><div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>{progress}%</div>}
            <input ref={input} type="file" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
            {can("files.upload") && <Button size="sm" onClick={() => input.current?.click()} disabled={progress !== null}><Upload className="size-3.5" />Upload</Button>}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto max-md:order-3">
          {q.loading && !q.data ? <div className="flex justify-center p-10"><Spinner /></div>
            : !shown.length ? <EmptyState icon={<Upload />} title="No files here" body="Drag files anywhere on this page, or use Upload. Up to 10 files at a time." />
            : (
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                  <tr className="border-b border-border"><th className="px-4 py-2 font-medium">Name</th><th className="px-3 py-2 font-medium max-md:hidden">Size</th><th className="px-3 py-2 font-medium max-md:hidden">Uploaded by</th><th className="px-3 py-2 font-medium max-md:hidden">Date</th><th className="w-20" /></tr>
                </thead>
                <tbody>
                  {shown.map((f) => {
                    const Icon = fileIcon(f.mime_type, f.original_name);
                    const canPreview = PREVIEWABLE.includes(f.mime_type);
                    return (
                      <tr key={f.id} className="group border-b border-border hover:bg-surface-2">
                        <td className="px-4 py-2 max-md:w-full max-md:max-w-0 max-md:px-3">
                          <button className="flex w-full min-w-0 items-center gap-2.5 text-left" onClick={() => (canPreview ? setPreview(f) : window.open(fileUrl(f.id, true)))}>
                            {canPreview ? <img src={fileUrl(f.id)} alt="" className="size-8 shrink-0 rounded border border-border object-cover" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded bg-surface-3"><Icon className="size-4 text-muted" /></span>}
                            <span className="min-w-0"><span className="block truncate font-medium hover:underline">{f.original_name}</span>
                              <span className="block text-[11px] text-subtle md:hidden">{formatBytes(Number(f.size_bytes))} · {f.full_name || "Removed user"} · {relTime(f.created_at)}</span></span>
                            {folder === "__all" && f.folder && <span className="rounded bg-surface-3 px-1.5 text-[11px] text-muted">{f.folder}</span>}
                          </button>
                          <FileBadges f={f} base={`/projects/${project.id}`} onVersions={() => setVersions(f)} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted max-md:hidden">{formatBytes(Number(f.size_bytes))}</td>
                        <td className="px-3 py-2 max-md:hidden"><span className="flex items-center gap-2"><Avatar user={f.full_name ? { full_name: f.full_name, avatar_color: f.avatar_color } : null} size="xs" />{f.full_name || "Removed user"}</span></td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted max-md:hidden">{relTime(f.created_at)}</td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-0.5">
                            <a href={fileUrl(f.id, true)} className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-text" aria-label={`Download ${f.original_name}`}><Download className="size-4" /></a>
                            <Popover align="right" trigger={({ toggle }) => <IconButton label="More" onClick={toggle}><MoreHorizontal className="size-4" /></IconButton>}>
                              {(close) => <>
                                <MenuItem icon={<History />} onClick={() => { close(); setVersions(f); }}>Versions{Number(f.version_count) > 1 ? ` (${f.version_count})` : ""}…</MenuItem>
                                {f.proof_id
                                  ? <MenuItem icon={<Eye />} onClick={() => { close(); router.push(`/projects/${project.id}/proofs/${f.proof_id}`); }}>Open proof</MenuItem>
                                  : proofKindOf(f.mime_type) && <MenuItem icon={<Eye />} onClick={() => { close(); setReview(f); }}>Send for review…</MenuItem>}
                                {can("approvals.request") && <MenuItem icon={<Stamp />} onClick={() => { close(); setApprove(f); }}>Request approval…</MenuItem>}
                                {f.can_delete && <>
                                  <MenuItem icon={<Pencil />} onClick={() => { close(); setEdit(f); }}>Rename or move</MenuItem>
                                  <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDel(f); }}>Delete</MenuItem>
                                </>}
                              </>}
                            </Popover>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
        </div>

        {dragging && <div className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary-soft/80 text-sm font-medium text-primary">Drop to upload{folder && folder !== "__all" ? ` to "${folder}"` : ""}</div>}
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/85" onClick={() => setPreview(null)}>
          <div className="flex items-center gap-3 p-3 text-white" onClick={(e) => e.stopPropagation()}>
            <span className="truncate font-medium">{preview.original_name}</span><span className="text-xs text-white/60">{formatBytes(Number(preview.size_bytes))}</span>
            <a href={fileUrl(preview.id, true)} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-white/10"><Download className="size-4" />Download</a>
            <button onClick={() => setPreview(null)} className="rounded-md p-1 hover:bg-white/10" aria-label="Close preview"><X className="size-5" /></button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-6"><img src={fileUrl(preview.id)} alt={preview.original_name} className="max-h-full max-w-full rounded object-contain" onClick={(e) => e.stopPropagation()} /></div>
        </div>
      )}
      {edit && <EditFileModal file={edit} folders={folders} onClose={() => setEdit(null)} onSaved={q.reload} />}
      {newFolder && <NewFolderModal onClose={() => setNewFolder(false)} onCreate={(n) => { setExtraFolders((x) => [...x, n]); setFolder(n); }} />}
      {del && <ConfirmDialog title="Delete file?" body={`"${del.original_name}"${Number(del.version_count) > 1 ? ` and all ${del.version_count} versions` : ""} will move to the trash${del.proof_id ? ", along with its proof and markup" : ""}. You can restore ${Number(del.version_count) > 1 ? "them" : "it"} for 30 days.`} onConfirm={remove} onClose={() => setDel(null)} />}
      {versions && <VersionsModal file={versions} onClose={() => setVersions(null)} onChanged={q.reload} />}
      {review && <SendForReviewModal file={review} people={project.members} onClose={() => setReview(null)} onCreated={(id) => router.push(`/projects/${project.id}/proofs/${id}`)} />}
      {approve && <RequestApprovalModal projectId={project.id} people={project.members} fileId={approve.id} subject={approve.original_name} onClose={() => setApprove(null)} onDone={() => q.reload()} />}
    </div>
  );
}

function EditFileModal({ file, folders, onClose, onSaved }: { file: FileItem; folders: string[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(file.original_name);
  const [folder, setFolder] = useState(file.folder || "");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try { await api.patch(`/files/${file.id}`, { original_name: name.trim(), folder: folder.trim() || null }); onSaved(); onClose(); }
    catch (err) { toast.error(err); } finally { setSaving(false); }
  };
  return (
    <Modal title="Rename or move" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="file-form" loading={saving}>Save</Button></>}>
      <form id="file-form" onSubmit={submit} className="space-y-3">
        <Field label="Name"><input className="input" required maxLength={255} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Folder" hint="Leave empty for Unfiled. Type a new name to create a folder.">
          <input className="input" list="folder-list" maxLength={120} value={folder} onChange={(e) => setFolder(e.target.value)} />
          <datalist id="folder-list">{folders.map((f) => <option key={f} value={f} />)}</datalist>
        </Field>
      </form>
    </Modal>
  );
}

function NewFolderModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <Modal title="New folder" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="folder-form">Create</Button></>}>
      <form id="folder-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onCreate(name.trim()); onClose(); } }}>
        <Field label="Folder name" hint="The folder is saved when you upload or move a file into it."><input className="input" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      </form>
    </Modal>
  );
}

function Badge({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={clsx("inline-flex h-5 items-center rounded px-1.5 text-[11px] font-medium", cls)}>{children}</span>;
}

function FileBadges({ f, base, onVersions }: { f: FileItem; base: string; onVersions: () => void }) {
  const proof = f.proof_status ? PROOF_BADGE[f.proof_status] : null;
  const approval = f.approval_status ? APPROVAL_BADGE[f.approval_status] : null;
  if (Number(f.version_count) < 2 && !proof && !approval) return null;
  return (
    <div className="ml-[42px] mt-1 flex flex-wrap gap-1">
      {Number(f.version_count) > 1 && <button onClick={onVersions} className="inline-flex h-5 items-center gap-1 rounded bg-surface-3 px-1.5 text-[11px] font-medium text-muted hover:text-text"><History className="size-3" />v{f.version} of {f.version_count}</button>}
      {proof && <Link href={`${base}/proofs/${f.proof_id}`}><Badge cls={proof[1]}>Proof: {proof[0]}</Badge></Link>}
      {approval && <Link href="/approvals?scope=all"><Badge cls={approval[1]}>{approval[0]}</Badge></Link>}
    </div>
  );
}

/** Version history: download any version, restore an older one, or upload a new one. */
function VersionsModal({ file, onClose, onChanged }: { file: FileItem; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const q = useApi<{ versions: FileVersion[] }>(`/files/${file.id}/versions`);
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const upload = async () => {
    if (!picked) return;
    const fd = new FormData();
    fd.append("file", picked);
    if (note.trim()) fd.append("note", note.trim());
    setProgress(0);
    try {
      const r = await api.upload<{ version: number }>(`/files/${file.id}/versions`, fd, setProgress);
      toast.success(`Uploaded version ${r.version}${file.proof_id ? ". Reviewers were asked to look again" : ""}`);
      setPicked(null); setNote(""); q.reload(); onChanged();
    } catch (e) { toast.error(e); } finally { setProgress(null); }
  };
  const restore = async (v: FileVersion) => {
    try {
      const r = await api.post<{ version: number }>(`/files/${v.id}/restore`);
      toast.success(`Version ${v.version} restored as version ${r.version}`);
      q.reload(); onChanged();
    } catch (e) { toast.error(e); }
  };
  return (
    <Modal title={`Versions of ${file.original_name}`} onClose={onClose} width="max-w-xl">
      <div className="space-y-4">
        <div className="rounded-lg border border-dashed border-border p-3">
          <input ref={input} type="file" hidden onChange={(e) => setPicked(e.target.files?.[0] || null)} />
          {!picked ? (
            <button className="flex w-full items-center justify-center gap-2 py-2 text-[13px] font-medium text-primary" onClick={() => input.current?.click()}>
              <Upload className="size-4" />Upload a new version
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[13px]"><Upload className="size-4 text-muted" /><span className="truncate font-medium">{picked.name}</span><span className="text-subtle">{formatBytes(picked.size)}</span>
                <button className="ml-auto text-xs text-muted hover:underline" onClick={() => setPicked(null)}>Change</button></div>
              <input className="input" placeholder="What changed? (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex items-center justify-end gap-2">
                {progress !== null && <span className="text-xs text-muted">{progress}%</span>}
                <Button size="sm" onClick={upload} loading={progress !== null}>Upload version</Button>
              </div>
            </div>
          )}
        </div>
        {!q.data ? <div className="flex justify-center p-4"><Spinner /></div> : (
          <ol className="divide-y divide-border rounded-lg border border-border">
            {q.data.versions.map((v) => (
              <li key={v.id} className="flex items-start gap-3 px-3 py-2.5 text-[13px]">
                <span className={clsx("mt-0.5 inline-flex h-5 min-w-8 items-center justify-center rounded px-1 text-[11px] font-semibold", v.is_current ? "bg-primary text-white" : "bg-surface-3 text-muted")}>v{v.version}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{v.original_name}{v.is_current ? <span className="ml-2 text-xs font-normal text-primary">Current</span> : null}</div>
                  <div className="text-xs text-subtle">{v.full_name || "Removed user"} · {relTime(v.created_at)} · {formatBytes(Number(v.size_bytes))}</div>
                  {v.version_note && <div className="mt-0.5 text-xs text-muted">“{v.version_note}”</div>}
                </div>
                <a href={fileUrl(v.id, true)} className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-text" aria-label={`Download version ${v.version}`}><Download className="size-4" /></a>
                {!v.is_current && <IconButton label={`Restore version ${v.version}`} onClick={() => restore(v)}><RotateCcw className="size-4" /></IconButton>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Modal>
  );
}

/** Start an online proof for an existing file. */
function SendForReviewModal({ file, people, onClose, onCreated }: { file: FileItem; people: UserLite[]; onClose: () => void; onCreated: (id: string) => void }) {
  const { project } = useProject();
  const toast = useToast();
  const [title, setTitle] = useState(file.original_name);
  const [reviewers, setReviewers] = useState<string[]>([]);
  const [due, setDue] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewers.length) return toast.error(new Error("Choose at least one reviewer"));
    setSaving(true);
    try {
      const { proof } = await api.post<{ proof: { id: string } }>(`/projects/${project.id}/proofs`, { file_id: file.id, title: title.trim(), reviewer_ids: reviewers, due_date: due || null });
      onCreated(proof.id);
    } catch (err) { toast.error(err); setSaving(false); }
  };
  return (
    <Modal title="Send for review" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="review-form" loading={saving}>Start review</Button></>}>
      <form id="review-form" onSubmit={submit} className="space-y-3">
        <Field label="Title"><input className="input" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Review by (optional)"><input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <div><span className="label">Reviewers</span><UserPicker users={people} value={reviewers} onChange={setReviewers} max={200} /></div>
      </form>
    </Modal>
  );
}
