"use client";
/* eslint-disable @next/next/no-img-element -- uploads are permission-checked via the session cookie, so they bypass the Next image optimizer */
import { useAuth } from "@/components/providers/AuthProvider";
import { useRef, useState } from "react";
import { Download, Paperclip, X } from "lucide-react";
import { fileUrl } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import type { Attachment } from "@/lib/types";
import { PREVIEWABLE, fileIcon } from "./fileIcon";

/** Files attached to a comment or post: image thumbnails open a lightbox, others download. */
export function AttachmentList({ items }: { items: Attachment[] | undefined }) {
  const [open, setOpen] = useState<Attachment | null>(null);
  if (!items?.length) return null;
  return (
    <>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((a) => {
          if (PREVIEWABLE.includes(a.mime_type)) {
            return (
              <button key={a.id} type="button" onClick={() => setOpen(a)} className="overflow-hidden rounded-md border border-border" title={a.original_name}>
                <img src={fileUrl(a.id)} alt={a.original_name} className="h-20 max-w-40 object-cover" />
              </button>
            );
          }
          const Icon = fileIcon(a.mime_type, a.original_name);
          return (
            <a key={a.id} href={fileUrl(a.id, true)} className="flex max-w-64 items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-xs hover:bg-surface-2">
              <Icon className="size-4 shrink-0 text-muted" />
              <span className="min-w-0"><span className="block truncate font-medium">{a.original_name}</span><span className="text-subtle">{formatBytes(Number(a.size_bytes))}</span></span>
              <Download className="ml-1 size-3.5 shrink-0 text-subtle" />
            </a>
          );
        })}
      </div>
      {open && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-black/85" onClick={() => setOpen(null)}>
          <div className="flex items-center gap-3 p-3 text-white" onClick={(e) => e.stopPropagation()}>
            <span className="truncate font-medium">{open.original_name}</span>
            <a href={fileUrl(open.id, true)} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-white/10"><Download className="size-4" />Download</a>
            <button onClick={() => setOpen(null)} className="rounded-md p-1 hover:bg-white/10" aria-label="Close preview"><X className="size-5" /></button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-6"><img src={fileUrl(open.id)} alt={open.original_name} className="max-h-full max-w-full rounded object-contain" /></div>
        </div>
      )}
    </>
  );
}

/** Paperclip button plus the chips of files picked but not yet sent. */
export function useAttachPicker(max = 10) {
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const allowed = useAuth().can("files.upload");
  const add = (list: FileList | File[] | null) => {
    if (!list || !allowed) return;
    setFiles((cur) => [...cur, ...Array.from(list)].slice(0, max));
    if (input.current) input.current.value = "";
  };
  const button = !allowed ? null : (
    <>
      <input ref={input} type="file" multiple hidden onChange={(e) => add(e.target.files)} />
      <button type="button" onClick={() => input.current?.click()} className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-text" aria-label="Attach files" title="Attach files">
        <Paperclip className="size-4" />
      </button>
    </>
  );
  const chips = files.length ? (
    <div className="flex flex-wrap gap-1.5">
      {files.map((f, i) => (
        <span key={`${f.name}${i}`} className="flex max-w-56 items-center gap-1 rounded-md bg-surface-3 py-0.5 pl-2 pr-1 text-xs">
          <Paperclip className="size-3 shrink-0 text-muted" /><span className="truncate">{f.name}</span>
          <button type="button" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} className="rounded p-0.5 hover:bg-surface" aria-label={`Remove ${f.name}`}><X className="size-3" /></button>
        </span>
      ))}
    </div>
  ) : null;
  return { files, add, clear: () => setFiles([]), button, chips };
}

/** Build a multipart body: text fields plus the picked files under "files". */
export function attachmentForm(fields: Record<string, string>, files: File[]) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  files.forEach((f) => fd.append("files", f));
  return fd;
}
