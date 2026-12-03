"use client";
import clsx from "clsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, NotebookPen, Pencil, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsMobile } from "@/lib/useIsMobile";
import { relTime } from "@/lib/format";
import { renderMarkdown } from "@/lib/markdown";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { EmptyState, Spinner } from "@/components/ui/misc";
import type { Note, NoteSummary } from "@/lib/types";

type SaveState = "idle" | "dirty" | "saving" | "saved" | "conflict";

export default function NotesPage() {
  const { project } = useProject();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const list = useApi<{ notes: NoteSummary[] }>(`/projects/${project.id}/notes`);
  const mobile = useIsMobile();
  const explicit = params.get("n");
  // Phones open on the list; wider screens show the latest note.
  const selected = explicit || (mobile ? null : list.data?.notes[0]?.id || null);
  const select = (id: string | null) => router.replace(`/projects/${project.id}/notes${id ? `?n=${id}` : ""}`);
  useSocketEvent<{ projectId: string; kind: string }>("module:changed", (e) => e.projectId === project.id && e.kind === "notes" && list.reload());

  const create = async () => {
    try {
      const { note } = await api.post<{ note: Note }>(`/projects/${project.id}/notes`, { title: "Untitled note", body: "" });
      await list.reload();
      select(note.id);
    } catch (e) { toast.error(e); }
  };

  return (
    <div className="flex h-full">
      <aside className={clsx("flex w-72 shrink-0 flex-col border-r border-border bg-surface-2 max-md:w-full max-md:border-r-0", selected && "max-md:hidden")}>
        <div className="flex h-12 items-center gap-2 border-b border-border px-4">
          <NotebookPen className="size-4 text-muted" /><h1 className="font-semibold">Notes</h1>
          <Button size="sm" className="ml-auto" onClick={create}><Plus className="size-3.5" />New</Button>
        </div>
        <ul className="flex-1 overflow-y-auto p-2">
          {list.data?.notes.map((n) => (
            <li key={n.id}>
              <button onClick={() => select(n.id)} className={clsx("w-full rounded-md p-2.5 text-left hover:bg-surface-3", selected === n.id && "bg-primary-soft hover:bg-primary-soft")}>
                <div className="truncate text-[13px] font-medium">{n.title}</div>
                <div className="line-clamp-2 text-xs text-muted">{n.excerpt?.replace(/[#>*`_-]/g, "").trim() || "Empty note"}</div>
                <div className="mt-1 text-[11px] text-subtle">{relTime(n.updated_at)}{n.updated_by_name ? ` · ${n.updated_by_name}` : ""}</div>
              </button>
            </li>
          ))}
          {list.loading && !list.data && <li className="flex justify-center p-6"><Spinner /></li>}
        </ul>
      </aside>
      <div className={clsx("min-w-0 flex-1", !selected && "max-md:hidden")}>
        {selected ? <NoteEditor key={selected} id={selected} onBack={() => select(null)} onChanged={list.reload} onDeleted={() => { select(null); list.reload(); }} />
          : list.data && <EmptyState icon={<NotebookPen />} title="No notes yet" body="Keep meeting notes, specs and decisions with the project. Notes support Markdown." action={<Button onClick={create}><Plus className="size-3.5" />Create a note</Button>} />}
      </div>
    </div>
  );
}

function NoteEditor({ id, onBack, onChanged, onDeleted }: { id: string; onBack: () => void; onChanged: () => void; onDeleted: () => void }) {
  const toast = useToast();
  const q = useApi<{ note: Note }>(`/notes/${id}`);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);
  const [state, setState] = useState<SaveState>("idle");
  const [confirm, setConfirm] = useState(false);
  const base = useRef<string | null>(null);
  const pending = useRef<{ title: string; body: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!q.data) return;
    setTitle(q.data.note.title); setBody(q.data.note.body);
    base.current = q.data.note.updated_at;
    setPreview(!!q.data.note.body);
    setState("idle");
  }, [q.data]);

  const flush = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    setState("saving");
    try {
      const { note } = await api.patch<{ note: Note }>(`/notes/${id}`, { title: p.title.trim() || "Untitled note", body: p.body, base_updated_at: base.current });
      base.current = note.updated_at;
      setState(pending.current ? "dirty" : "saved");
      onChanged();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setState("conflict");
      else { setState("dirty"); pending.current = p; }
      toast.error(e);
    }
  }, [id, onChanged, toast]);

  const schedule = (next: { title: string; body: string }) => {
    if (state === "conflict") return;
    pending.current = next;
    setState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1200);
  };
  // Save whatever is pending when switching notes or leaving the page.
  useEffect(() => () => { if (pending.current) void flush(); }, [flush]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pending.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const del = async () => {
    try { await api.del(`/notes/${id}`); pending.current = null; onDeleted(); } catch (e) { toast.error(e); }
  };

  if (!q.data) return <div className="flex h-full items-center justify-center">{q.error ? <span className="text-sm text-muted">{q.error.message}</span> : <Spinner />}</div>;
  const note = q.data.note;
  const status = { idle: `Edited ${relTime(note.updated_at)}${note.updated_by_name ? ` by ${note.updated_by_name}` : ""}`, dirty: "Unsaved changes…", saving: "Saving…", saved: "All changes saved", conflict: "Someone else changed this note" }[state];

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4 max-md:px-2">
        <button onClick={() => { void flush(); onBack(); }} className="flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-3 md:hidden" aria-label="Back to notes"><ArrowLeft className="size-5" /></button>
        <span className={clsx("min-w-0 truncate text-xs", state === "conflict" ? "font-medium text-danger" : "text-subtle")}>{status}</span>
        {state === "conflict" && <Button size="sm" variant="outline" onClick={() => { pending.current = null; q.reload(); }}>Reload latest</Button>}
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant={preview ? "ghost" : "secondary"} onClick={() => setPreview(false)}><Pencil className="size-3.5" /><span className="max-sm:hidden">Edit</span></Button>
          <Button size="sm" variant={preview ? "secondary" : "ghost"} onClick={() => { void flush(); setPreview(true); }}><Eye className="size-3.5" /><span className="max-sm:hidden">Preview</span></Button>
          {note.can_delete && <Button size="sm" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}><Trash2 className="size-3.5" /></Button>}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-8 py-6 max-md:px-4 max-md:py-4">
          <input value={title} maxLength={200} readOnly={state === "conflict"} onChange={(e) => { setTitle(e.target.value); schedule({ title: e.target.value, body }); }} onBlur={() => void flush()}
            className="w-full bg-transparent text-2xl font-semibold outline-none placeholder:text-subtle" placeholder="Note title" aria-label="Note title" />
          {preview ? (
            <div className="prose-note mt-4 cursor-text" onDoubleClick={() => setPreview(false)}>{body.trim() ? renderMarkdown(body) : <p className="text-subtle">Nothing here yet. Double-click to start writing.</p>}</div>
          ) : (
            <textarea value={body} readOnly={state === "conflict"} autoFocus onChange={(e) => { setBody(e.target.value); schedule({ title, body: e.target.value }); }} onBlur={() => void flush()}
              className="mt-4 min-h-[60dvh] w-full resize-none bg-transparent font-mono text-[13px] leading-6 outline-none placeholder:text-subtle"
              placeholder={"Write in Markdown…\n\n# Heading\n- bullet\n- [ ] checklist item\n> quote"} aria-label="Note body" />
          )}
        </div>
      </div>
      {confirm && <ConfirmDialog title="Delete note?" body={`"${note.title}" will be permanently deleted.`} onConfirm={del} onClose={() => setConfirm(false)} />}
    </div>
  );
}
