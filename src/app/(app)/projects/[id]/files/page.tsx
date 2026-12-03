"use client";
/* eslint-disable @next/next/no-img-element -- uploads are permission-checked via the session cookie, so they bypass the Next image optimizer */
import clsx from "clsx";
import { useRef, useState } from "react";
import { Download, Folder, FolderOpen, MoreHorizontal, Pencil, Trash2, Upload, X } from "lucide-react";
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
import type { FileItem } from "@/lib/types";
import { PREVIEWABLE, fileIcon } from "@/components/files/fileIcon";

export default function FilesPage() {
  const { project } = useProject();
  const toast = useToast();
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
    try { await api.del(`/files/${del.id}`); setDel(null); q.reload(); } catch (e) { toast.error(e); }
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
            <Button size="sm" onClick={() => input.current?.click()} disabled={progress !== null}><Upload className="size-3.5" />Upload</Button>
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
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted max-md:hidden">{formatBytes(Number(f.size_bytes))}</td>
                        <td className="px-3 py-2 max-md:hidden"><span className="flex items-center gap-2"><Avatar user={f.full_name ? { full_name: f.full_name, avatar_color: f.avatar_color } : null} size="xs" />{f.full_name || "Removed user"}</span></td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted max-md:hidden">{relTime(f.created_at)}</td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-0.5">
                            <a href={fileUrl(f.id, true)} className="inline-flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-text" aria-label={`Download ${f.original_name}`}><Download className="size-4" /></a>
                            {f.can_delete && (
                              <Popover align="right" trigger={({ toggle }) => <IconButton label="More" onClick={toggle}><MoreHorizontal className="size-4" /></IconButton>}>
                                {(close) => <>
                                  <MenuItem icon={<Pencil />} onClick={() => { close(); setEdit(f); }}>Rename or move</MenuItem>
                                  <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDel(f); }}>Delete</MenuItem>
                                </>}
                              </Popover>
                            )}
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
      {del && <ConfirmDialog title="Delete file?" body={`"${del.original_name}" will be permanently deleted.`} onConfirm={remove} onClose={() => setDel(null)} />}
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
