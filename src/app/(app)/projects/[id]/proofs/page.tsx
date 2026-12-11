"use client";
/* eslint-disable @next/next/no-img-element -- uploads are permission-checked via the session cookie, so they bypass the Next image optimizer */
import { useAuth } from "@/components/providers/AuthProvider";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Eye, FileText, Film, MessageSquare, Plus, Upload } from "lucide-react";
import { api, fileUrl } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { longDate, relTime } from "@/lib/format";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Field, PageLoader, Tabs } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import { ProofStatusPill, decisionRing } from "@/components/proofs/status";
import type { ProofSummary } from "@/lib/types";

const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,application/pdf,video/mp4,video/webm,video/ogg,video/quicktime";

export default function ProofsPage() {
  const { project } = useProject();
  const { can } = useAuth();
  const q = useApi<{ proofs: ProofSummary[] }>(`/projects/${project.id}/proofs`);
  useSocketEvent<{ projectId: string; kind: string }>("module:changed", (e) => e.projectId === project.id && e.kind === "proofs" && q.reload());
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [creating, setCreating] = useState(false);

  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageLoader />;
  const proofs = q.data.proofs.filter((p) => filter === "all" || (p.status !== "closed" && p.status !== "approved"));

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4">
        <Eye className="size-4 text-muted" /><h1 className="font-semibold">Proofing</h1>
        <Tabs value={filter} onChange={setFilter} className="max-sm:hidden" tabs={[{ value: "open", label: "Open" }, { value: "all", label: `All (${q.data.proofs.length})` }]} />
        {can("proofs.create") && <Button size="sm" className="ml-auto" onClick={() => setCreating(true)} disabled={!!project.archived_at}><Plus className="size-3.5" />New proof</Button>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {!proofs.length ? (
          <EmptyState icon={<Eye />} title={q.data.proofs.length ? "No open proofs" : "Review designs, documents and videos"}
            body="Upload an image, PDF or video and invite reviewers. They pin comments, draw boxes and sketch right on the file, then approve it or ask for changes. Each new version goes back into review."
            action={can("proofs.create") ? <Button onClick={() => setCreating(true)}><Upload className="size-3.5" />Upload a file to review</Button> : undefined} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {proofs.map((p) => (
              <Link key={p.id} href={`/projects/${project.id}/proofs/${p.id}`} className="card group flex flex-col overflow-hidden transition hover:shadow-md">
                <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-surface-3">
                  {p.kind === "image" ? <img src={fileUrl(p.current_file_id)} alt="" className="size-full object-cover transition group-hover:scale-[1.02]" />
                    : p.kind === "pdf" ? <FileText className="size-10 text-subtle" /> : <Film className="size-10 text-subtle" />}
                  <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">v{p.current_version}</span>
                  {p.kind !== "image" && <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] uppercase text-white">{p.kind}</span>}
                </div>
                <div className="flex flex-1 flex-col p-3">
                  <div className="flex items-start gap-2"><span className="min-w-0 flex-1 truncate font-medium">{p.title}</span><ProofStatusPill status={p.status} /></div>
                  <div className="mt-1 text-xs text-muted">{p.created_by_name || "Someone"} · updated {relTime(p.updated_at)}{p.due_date ? <> · <span className={clsx(p.status === "in_review" && p.due_date < new Date().toISOString().slice(0, 10) && "font-medium text-danger")}>due {longDate(p.due_date)}</span></> : null}</div>
                  <div className="mt-auto flex items-center gap-1 pt-3">
                    {p.reviewers.map((r) => <span key={r.id} title={`${r.full_name}: ${r.decision.replace("_", " ")}`} className={clsx("rounded-full ring-2", decisionRing(r.decision))}><Avatar user={r} size="xs" /></span>)}
                    {!p.reviewers.length && <span className="text-xs text-subtle">No reviewers</span>}
                    <span className="ml-auto flex items-center gap-1 text-xs text-muted" title={`${p.open_markups} open markups`}><MessageSquare className="size-3.5" />{p.comment_count}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
      {creating && <NewProofModal onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewProofModal({ onClose }: { onClose: () => void }) {
  const { project } = useProject();
  const toast = useToast();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [reviewers, setReviewers] = useState<string[]>([]);
  const [due, setDue] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return toast.error(new Error("Choose a file to review"));
    if (!reviewers.length) return toast.error(new Error("Choose at least one reviewer"));
    const fd = new FormData();
    fd.append("file", file);
    fd.append("title", title.trim() || file.name);
    fd.append("reviewer_ids", JSON.stringify(reviewers));
    if (due) fd.append("due_date", due);
    setProgress(0);
    try {
      const { proof } = await api.upload<{ proof: { id: string } }>(`/projects/${project.id}/proofs/upload`, fd, setProgress);
      router.push(`/projects/${project.id}/proofs/${proof.id}`);
    } catch (err) { toast.error(err); setProgress(null); }
  };
  return (
    <Modal title="New proof" onClose={onClose} width="max-w-xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="proof-form" loading={progress !== null}>{progress !== null ? `Uploading ${progress}%` : "Start review"}</Button></>}>
      <form id="proof-form" onSubmit={submit} className="space-y-3">
        <input ref={input} type="file" hidden accept={ACCEPT} onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "")); }} />
        <button type="button" onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { setFile(f); if (!title) setTitle(f.name.replace(/\.[^.]+$/, "")); } }}
          className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border py-6 text-[13px] hover:border-primary hover:bg-primary-soft/40">
          <Upload className="size-5 text-muted" />
          {file ? <span className="font-medium">{file.name}</span> : <span className="font-medium">Choose or drop a file</span>}
          <span className="text-xs text-subtle">Images (PNG, JPG, GIF, WebP), PDF or video (MP4, WebM, MOV)</span>
        </button>
        <Field label="Title"><input className="input" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Homepage hero, round 1" /></Field>
        <Field label="Review by (optional)"><input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <div><span className="label">Reviewers</span><UserPicker users={project.members} value={reviewers} onChange={setReviewers} max={180} /></div>
      </form>
    </Modal>
  );
}
