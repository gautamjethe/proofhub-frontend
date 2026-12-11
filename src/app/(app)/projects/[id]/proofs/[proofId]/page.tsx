"use client";
import clsx from "clsx";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Check, ChevronLeft, ChevronRight, CircleCheck, Download, Eye, EyeOff, MapPin, MessageSquare, Minus, MoreHorizontal,
  MousePointer2, Pencil, PenLine, Plus, RotateCcw, Square, Trash2, Upload, Users, X,
} from "lucide-react";
import { api, fileUrl } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { longDate, relTime } from "@/lib/format";
import { renderMessage } from "@/lib/markdown";
import { useProject } from "@/components/projects/ProjectContext";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUser } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { ErrorState, Field, PageLoader } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import { MentionTextarea, encodeMentions } from "@/components/ui/MentionTextarea";
import { MarkupStage, formatTime, type Draft, type StageHandle, type Tool } from "@/components/proofs/MarkupStage";
import { DECISION_LABEL, ProofStatusPill, decisionRing } from "@/components/proofs/status";
import type { ProofComment, ProofDetail } from "@/lib/types";
import { useUndoDelete } from "@/components/trash/undo";

const COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#a855f7"];
const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3];

export default function ProofViewerPage() {
  const { project } = useProject();
  const me = useUser();
  const toast = useToast();
  const undo = useUndoDelete();
  const router = useRouter();
  const params = useSearchParams();
  const { proofId } = useParams<{ proofId: string }>();
  const q = useApi<{ proof: ProofDetail; comments: ProofComment[] }>(`/proofs/${proofId}`);
  const listUrl = `/projects/${project.id}/proofs`;
  useSocketEvent<{ proofId: string; deleted?: boolean }>("proof:changed", (e) => {
    if (e.proofId !== proofId) return;
    if (e.deleted) router.push(listUrl); else q.reload();
  });

  const [versionId, setVersionId] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("pin");
  const [color, setColor] = useState(COLORS[0]);
  const [zoom, setZoom] = useState(1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState<string | null>(params.get("c"));
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [time, setTime] = useState(0);
  const [showResolved, setShowResolved] = useState(false);
  const [showMarkup, setShowMarkup] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false); // phones
  const [deciding, setDeciding] = useState<"approved" | "changes_requested" | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const stage = useRef<StageHandle>(null);
  const uploadInput = useRef<HTMLInputElement>(null);

  const proof = q.data?.proof;
  const comments = useMemo(() => q.data?.comments ?? [], [q.data]);
  const version = proof ? proof.versions.find((v) => v.id === versionId) || proof.versions[0] : null;
  const latest = proof?.versions[0];
  const forVersion = useMemo(() => comments.filter((c) => c.file_id === version?.id), [comments, version]);
  const roots = forVersion.filter((c) => !c.parent_id);
  const numbers = useMemo(() => {
    const m = new Map<string, number>();
    roots.filter((c) => c.shape !== "none").forEach((c, i) => m.set(c.id, i + 1));
    return m;
  }, [roots]);
  const visibleMarkups = roots.filter((c) => c.shape !== "none" && (showMarkup || active === c.id)
    && (!c.resolved || showResolved || active === c.id)
    && (version?.kind !== "pdf" || c.page === page)
    && (version?.kind !== "video" || active === c.id || Math.abs((c.time_sec ?? 0) - time) < 1));

  // Focus a comment: switch to its version, page or video time.
  const focus = (id: string) => {
    const c = comments.find((x) => x.id === id);
    if (!c) return;
    const root = c.parent_id ? comments.find((x) => x.id === c.parent_id) || c : c;
    setActive(root.id);
    if (root.file_id !== version?.id) setVersionId(root.file_id === latest?.id ? null : root.file_id);
    if (root.page) setPage(root.page);
    if (root.time_sec !== null) setTimeout(() => stage.current?.seek(root.time_sec!), 50);
    setTimeout(() => document.getElementById(`pc-${root.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 80);
  };
  useEffect(() => { const c = params.get("c"); if (c && q.data) focus(c); }, [q.data?.proof.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(1); setDraft(null); }, [version?.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select")) return;
      if (e.key === "Escape") setDraft(null);
      if (e.key === "v") setTool("select"); if (e.key === "p") setTool("pin"); if (e.key === "b") setTool("box"); if (e.key === "d") setTool("draw");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!proof || !version || !latest) return <PageLoader />;
  const viewingOld = version.id !== latest.id;
  const mine = proof.reviewers.find((r) => r.id === me.id);

  const saveDraft = async (body: string) => {
    if (!draft) return;
    try {
      const { comment } = await api.post<{ comment: ProofComment }>(`/proofs/${proof.id}/comments`, {
        file_id: version.id, body: encodeMentions(body, project.members), shape: draft.shape, x: draft.x, y: draft.y, w: draft.w, h: draft.h,
        path: draft.path, page: draft.page, time_sec: draft.time_sec, color: draft.color,
      });
      setDraft(null);
      await q.reload();
      setActive(comment.id);
    } catch (e) { toast.error(e); }
  };
  const uploadVersion = async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    setUploading(0);
    try {
      const r = await api.upload<{ version: number }>(`/files/${latest.id}/versions`, fd, setUploading);
      toast.success(`Version ${r.version} uploaded. Reviewers were asked to review again`);
      setVersionId(null); q.reload();
    } catch (e) { toast.error(e); } finally { setUploading(null); if (uploadInput.current) uploadInput.current.value = ""; }
  };
  const toggleClosed = async () => {
    try { await api.patch(`/proofs/${proof.id}`, { closed: proof.status !== "closed" }); q.reload(); } catch (e) { toast.error(e); }
  };
  const remove = async () => {
    try { const r = await api.del<{ trash_id?: string }>(`/proofs/${proof.id}`); undo("Proof", r.trash_id); router.push(listUrl); } catch (e) { toast.error(e); }
  };

  const panel = (
    <CommentsPanel proof={proof} versionLabel={`v${version.version}`} roots={roots} all={forVersion} numbers={numbers} active={active} onFocus={focus}
      showResolved={showResolved} setShowResolved={setShowResolved} fileId={version.id} onChanged={q.reload} kind={version.kind}
      onClose={() => setPanelOpen(false)} />
  );

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
        <Link href={listUrl} className="flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-3" aria-label="Back to proofs"><ArrowLeft className="size-4" /></Link>
        <div className="min-w-0">
          <div className="flex items-center gap-2"><h1 className="truncate font-semibold">{proof.title}</h1><ProofStatusPill status={proof.status} /></div>
          <div className="truncate text-[11px] text-subtle">{proof.creator?.full_name || "Someone"} · {relTime(proof.created_at)}{proof.due_date ? ` · due ${longDate(proof.due_date)}` : ""}</div>
        </div>
        <select className="input ml-1 h-8 w-auto py-0 text-[13px]" value={version.id} onChange={(e) => setVersionId(e.target.value === latest.id ? null : e.target.value)} aria-label="Version">
          {proof.versions.map((v) => <option key={v.id} value={v.id}>v{v.version}{v.id === latest.id ? " (latest)" : ""} · {relTime(v.created_at)}</option>)}
        </select>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 pr-1">
            {proof.reviewers.map((r) => (
              <span key={r.id} title={`${r.full_name}: ${DECISION_LABEL[r.decision]}${r.decided_version ? ` (v${r.decided_version})` : ""}`} className={clsx("rounded-full ring-2", decisionRing(r.decision))}>
                <Avatar user={r} size="sm" />
              </span>
            ))}
          </div>
          {proof.can_decide && (
            <>
              <Button size="sm" variant={mine?.decision === "changes_requested" ? "danger" : "outline"} onClick={() => setDeciding("changes_requested")}><PenLine className="size-3.5" /><span className="max-sm:hidden">Request changes</span></Button>
              <Button size="sm" variant={mine?.decision === "approved" ? "primary" : "outline"} onClick={() => setDeciding("approved")}><Check className="size-3.5" />{mine?.decision === "approved" ? "Approved" : "Approve"}</Button>
            </>
          )}
          <input ref={uploadInput} type="file" hidden onChange={(e) => e.target.files?.[0] && uploadVersion(e.target.files[0])} />
          {proof.can_upload && <Button size="sm" variant="secondary" loading={uploading !== null} onClick={() => uploadInput.current?.click()}><Upload className="size-3.5" /><span className="max-sm:hidden">{uploading !== null ? `${uploading}%` : "New version"}</span></Button>}
          <a href={fileUrl(version.id, true)} className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-text" aria-label="Download this version"><Download className="size-4" /></a>
          <IconButton label="Comments" className="lg:hidden" onClick={() => setPanelOpen(true)}><MessageSquare className="size-4" /></IconButton>
          {proof.can_edit && (
            <Popover align="right" trigger={({ toggle }) => <IconButton label="Proof options" onClick={toggle}><MoreHorizontal className="size-4" /></IconButton>}>
              {(close) => <>
                <MenuItem icon={<Users />} onClick={() => { close(); setEditing(true); }}>Reviewers & due date</MenuItem>
                <MenuItem icon={proof.status === "closed" ? <RotateCcw /> : <CircleCheck />} onClick={() => { close(); toggleClosed(); }}>{proof.status === "closed" ? "Reopen review" : "Close review"}</MenuItem>
                <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDeleting(true); }}>Delete proof</MenuItem>
              </>}
            </Popover>
          )}
        </div>
      </div>
      {viewingOld && (
        <div className="flex items-center gap-2 border-b border-amber-300/60 bg-amber-50 px-4 py-1.5 text-[13px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          You’re viewing version {version.version}. Decisions apply to the latest version (v{latest.version}).
          <button className="ml-auto font-medium underline" onClick={() => setVersionId(null)}>Go to latest</button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Stage */}
        <div className="relative flex min-w-0 flex-1 flex-col bg-surface-3/60">
          <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border bg-surface px-2 py-1">
            {([["select", <MousePointer2 key="s" />, "Select (V)"], ["pin", <MapPin key="p" />, "Pin comment (P)"], ["box", <Square key="b" />, "Box (B)"], ["draw", <Pencil key="d" />, "Draw (D)"]] as [Tool, React.ReactNode, string][]).map(([t, icon, label]) => (
              <IconButton key={t} label={label} active={tool === t} onClick={() => { setTool(t); setDraft(null); }}>{icon}</IconButton>
            ))}
            <span className="mx-1 h-5 w-px bg-border" />
            {COLORS.map((c) => (
              <button key={c} onClick={() => setColor(c)} aria-label={`Colour ${c}`} className={clsx("size-5 rounded-full border-2", color === c ? "border-text" : "border-transparent")} style={{ background: c }} />
            ))}
            <span className="mx-1 h-5 w-px bg-border" />
            <IconButton label={showMarkup ? "Hide markup" : "Show markup"} onClick={() => setShowMarkup(!showMarkup)}>{showMarkup ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</IconButton>
            <div className="ml-auto flex items-center gap-1">
              {version.kind === "pdf" && (
                <div className="mr-2 flex items-center gap-1 text-[13px]">
                  <IconButton label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="size-4" /></IconButton>
                  <span className="tabular-nums">Page {page} / {pages}</span>
                  <IconButton label="Next page" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight className="size-4" /></IconButton>
                </div>
              )}
              <IconButton label="Zoom out" disabled={zoom <= ZOOMS[0]} onClick={() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)])}><Minus className="size-4" /></IconButton>
              <button className="w-12 text-center text-xs tabular-nums text-muted hover:text-text" onClick={() => setZoom(1)} title="Fit to width">{Math.round(zoom * 100)}%</button>
              <IconButton label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)])}><Plus className="size-4" /></IconButton>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-6 max-md:p-3">
            {!version.kind ? <ErrorState error={new Error("This version can’t be shown in the viewer. Download it instead.")} /> : (
              <MarkupStage ref={stage} key={version.id} kind={version.kind} fileId={version.id} zoom={zoom} page={page} onPageCount={setPages}
                tool={proof.status === "closed" ? "select" : tool} color={color} markups={visibleMarkups} numbers={numbers} activeId={active} onSelect={focus}
                draft={draft} onDraft={setDraft} onTime={setTime}>
                {draft && <DraftBox draft={draft} onSave={saveDraft} onCancel={() => setDraft(null)} />}
              </MarkupStage>
            )}
            {proof.status !== "closed" && tool !== "select" && !draft && (
              <p className="mt-3 text-center text-xs text-subtle">
                {tool === "pin" ? "Click anywhere to pin a comment." : tool === "box" ? "Drag to draw a box." : "Draw freehand."}
                {version.kind === "video" && " The video pauses and the comment is tied to that moment."}
              </p>
            )}
          </div>
        </div>
        <div className="hidden w-80 shrink-0 border-l border-border lg:flex">{panel}</div>
        {panelOpen && <div className="fixed inset-0 z-40 flex bg-surface lg:hidden">{panel}</div>}
      </div>

      {deciding && <DecisionModal proof={proof} decision={deciding} version={latest.version} onClose={() => setDeciding(null)} onDone={() => { setDeciding(null); q.reload(); }} />}
      {editing && <EditProofModal proof={proof} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); q.reload(); }} />}
      {deleting && <ConfirmDialog title="Delete proof?" body="The proof, its markup and comments move to the trash for 30 days. The file and its versions stay in Files." onConfirm={remove} onClose={() => setDeleting(false)} />}
    </div>
  );
}

/** Comment box anchored next to the markup being added. */
function DraftBox({ draft, onSave, onCancel }: { draft: Draft; onSave: (body: string) => Promise<void>; onCancel: () => void }) {
  const { project } = useProject();
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const right = draft.x > 0.6;
  const below = draft.y < 0.7;
  const anchorY = draft.shape === "box" ? (below ? draft.y + (draft.h || 0) : draft.y) : draft.y;
  const save = async () => { if (!body.trim()) return; setSaving(true); await onSave(body.trim()); setSaving(false); };
  return (
    <div onPointerDown={(e) => e.stopPropagation()} className="absolute z-20 w-72 rounded-lg border border-border bg-surface p-2 shadow-xl max-sm:w-60"
      style={{ left: right ? undefined : `calc(${draft.x * 100}% + 14px)`, right: right ? `calc(${(1 - draft.x) * 100}% + 14px)` : undefined,
        top: below ? `calc(${anchorY * 100}% + 6px)` : undefined, bottom: below ? undefined : `calc(${(1 - anchorY) * 100}% + 6px)` }}>
      <MentionTextarea users={project.members} value={body} onChange={setBody} rows={3} autoFocus className="input" placeholder="Add a comment… (@ to mention)"
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save(); if (e.key === "Escape") onCancel(); }} />
      <div className="mt-1.5 flex items-center gap-2">
        {draft.time_sec !== null && <span className="text-[11px] text-subtle">at {formatTime(draft.time_sec)}</span>}
        {draft.page !== null && <span className="text-[11px] text-subtle">page {draft.page}</span>}
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onCancel}>Cancel</Button>
        <Button size="sm" onClick={save} loading={saving} disabled={!body.trim()}>Comment</Button>
      </div>
    </div>
  );
}

function CommentsPanel({ proof, versionLabel, roots, all, numbers, active, onFocus, showResolved, setShowResolved, fileId, onChanged, kind, onClose }: {
  proof: ProofDetail; versionLabel: string; roots: ProofComment[]; all: ProofComment[]; numbers: Map<string, number>; active: string | null;
  onFocus: (id: string) => void; showResolved: boolean; setShowResolved: (v: boolean) => void; fileId: string; onChanged: () => Promise<void>;
  kind: ProofDetail["versions"][number]["kind"]; onClose: () => void;
}) {
  const { project } = useProject();
  const me = useUser();
  const toast = useToast();
  const [general, setGeneral] = useState("");
  const [reply, setReply] = useState<{ id: string; body: string } | null>(null);
  const resolvedCount = roots.filter((c) => c.resolved).length;
  const shown = roots.filter((c) => showResolved || !c.resolved || c.id === active);

  const post = async (body: string, parentId?: string) => {
    try {
      await api.post(`/proofs/${proof.id}/comments`, { file_id: fileId, body: encodeMentions(body, project.members), parent_id: parentId || null, shape: "none" });
      await onChanged();
      return true;
    } catch (e) { toast.error(e); return false; }
  };
  const resolve = async (c: ProofComment) => { try { await api.patch(`/proof-comments/${c.id}`, { resolved: !c.resolved }); onChanged(); } catch (e) { toast.error(e); } };
  const del = async (c: ProofComment) => {
    if (!window.confirm(c.parent_id ? "Delete this reply?" : "Delete this comment and its replies?")) return;
    try { await api.del(`/proof-comments/${c.id}`); onChanged(); } catch (e) { toast.error(e); }
  };

  const item = (c: ProofComment) => (
    <div className="flex gap-2">
      <Avatar user={c} size="xs" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 text-xs"><span className="font-semibold">{c.full_name}</span><span className="text-subtle">{relTime(c.created_at)}</span>
          {(c.user_id === me.id || proof.can_edit) && <button onClick={(e) => { e.stopPropagation(); del(c); }} className="ml-auto rounded p-0.5 text-subtle opacity-0 hover:text-danger group-hover:opacity-100" aria-label="Delete comment"><Trash2 className="size-3" /></button>}
        </div>
        <div className="break-words text-[13px]">{renderMessage(c.body)}</div>
      </div>
    </div>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-surface">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
        <span className="text-[13px] font-semibold">Comments</span><span className="text-xs text-subtle">{versionLabel} · {roots.length - resolvedCount} open</span>
        {resolvedCount > 0 && <button className="ml-auto text-xs text-primary hover:underline" onClick={() => setShowResolved(!showResolved)}>{showResolved ? "Hide" : "Show"} {resolvedCount} resolved</button>}
        <button onClick={onClose} className="rounded p-1 text-muted hover:bg-surface-3 lg:hidden" aria-label="Close comments"><X className="size-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!shown.length && <p className="px-4 py-6 text-center text-xs text-subtle">No comments on this version yet. Pick a tool and click on the {kind === "video" ? "video" : kind === "pdf" ? "page" : "image"} to mark it up.</p>}
        {shown.map((c) => {
          const replies = all.filter((r) => r.parent_id === c.id);
          const n = numbers.get(c.id);
          return (
            <div key={c.id} id={`pc-${c.id}`} onClick={() => onFocus(c.id)}
              className={clsx("group cursor-pointer border-b border-border px-3 py-2.5", active === c.id ? "bg-primary-soft/60" : "hover:bg-surface-2", c.resolved && "opacity-70")}>
              <div className="mb-1 flex items-center gap-1.5 text-[11px]">
                {n ? <span className="flex size-5 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: c.color || "#ef4444" }}>{n}</span>
                  : <span className="rounded bg-surface-3 px-1.5 text-muted">General</span>}
                {c.page && <span className="text-subtle">Page {c.page}</span>}
                {c.time_sec !== null && <span className="font-mono text-subtle">{formatTime(c.time_sec)}</span>}
                {c.resolved && <span className="text-emerald-600">Resolved{c.resolved_by_name ? ` by ${c.resolved_by_name}` : ""}</span>}
                <button onClick={(e) => { e.stopPropagation(); resolve(c); }} className={clsx("ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-surface-3", c.resolved ? "text-muted" : "text-emerald-700 dark:text-emerald-400")}>
                  {c.resolved ? <><RotateCcw className="size-3" />Reopen</> : <><Check className="size-3" />Resolve</>}
                </button>
              </div>
              {item(c)}
              {replies.length > 0 && <div className="ml-6 mt-2 space-y-2 border-l border-border pl-2.5">{replies.map((r) => <div key={r.id} className="group">{item(r)}</div>)}</div>}
              {reply?.id === c.id ? (
                <div className="ml-6 mt-2" onClick={(e) => e.stopPropagation()}>
                  <MentionTextarea users={project.members} value={reply.body} onChange={(body) => setReply({ id: c.id, body })} rows={2} autoFocus className="input" placeholder="Reply…"
                    onKeyDown={async (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && reply.body.trim()) { if (await post(reply.body.trim(), c.id)) setReply(null); } if (e.key === "Escape") setReply(null); }} />
                  <div className="mt-1 flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setReply(null)}>Cancel</Button>
                    <Button size="sm" disabled={!reply.body.trim()} onClick={async () => { if (await post(reply.body.trim(), c.id)) setReply(null); }}>Reply</Button>
                  </div>
                </div>
              ) : (
                <button onClick={(e) => { e.stopPropagation(); setReply({ id: c.id, body: "" }); onFocus(c.id); }} className="ml-6 mt-1 text-xs text-muted hover:text-primary">Reply</button>
              )}
            </div>
          );
        })}
      </div>
      <div className="shrink-0 border-t border-border p-2.5">
        <MentionTextarea users={project.members} value={general} onChange={setGeneral} rows={2} className="input" placeholder={`General comment on ${versionLabel}…`}
          onKeyDown={async (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && general.trim()) { if (await post(general.trim())) setGeneral(""); } }} />
        <div className="mt-1.5 flex justify-end"><Button size="sm" disabled={!general.trim()} onClick={async () => { if (await post(general.trim())) setGeneral(""); }}>Comment</Button></div>
      </div>
    </div>
  );
}

function DecisionModal({ proof, decision, version, onClose, onDone }: { proof: ProofDetail; decision: "approved" | "changes_requested"; version: number; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const me = useUser();
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const mine = proof.reviewers.find((r) => r.id === me.id);
  const submit = async (value: "approved" | "changes_requested" | "pending") => {
    setSaving(true);
    try {
      const r = await api.post<{ status: string }>(`/proofs/${proof.id}/decision`, { decision: value, comment: comment.trim() || undefined });
      toast.success(value === "pending" ? "Decision withdrawn" : r.status === "approved" ? "Approved. Every reviewer has approved this proof" : value === "approved" ? "Approved" : "Changes requested");
      onDone();
    } catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  return (
    <Modal title={decision === "approved" ? `Approve version ${version}` : `Request changes on version ${version}`} onClose={onClose}
      footer={<>
        {mine && mine.decision !== "pending" && <Button variant="ghost" className="mr-auto" onClick={() => submit("pending")} disabled={saving}>Withdraw my decision</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant={decision === "approved" ? "primary" : "danger"} loading={saving} onClick={() => submit(decision)}>{decision === "approved" ? "Approve" : "Request changes"}</Button>
      </>}>
      <Field label={decision === "approved" ? "Comment (optional)" : "What needs to change?"} hint={decision === "changes_requested" ? "Optional if you already marked up the file." : undefined}>
        <textarea className="input min-h-24" autoFocus value={comment} onChange={(e) => setComment(e.target.value)} maxLength={5000} />
      </Field>
    </Modal>
  );
}

function EditProofModal({ proof, onClose, onSaved }: { proof: ProofDetail; onClose: () => void; onSaved: () => void }) {
  const { project } = useProject();
  const toast = useToast();
  const [title, setTitle] = useState(proof.title);
  const [due, setDue] = useState(proof.due_date?.slice(0, 10) || "");
  const [reviewers, setReviewers] = useState(proof.reviewers.map((r) => r.id));
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try { await api.patch(`/proofs/${proof.id}`, { title: title.trim(), due_date: due || null, reviewer_ids: reviewers }); onSaved(); }
    catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  return (
    <Modal title="Proof settings" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={save} disabled={!title.trim()}>Save</Button></>}>
      <div className="space-y-3">
        <Field label="Title"><input className="input" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Review by"><input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <div><span className="label">Reviewers</span><UserPicker users={project.members} value={reviewers} onChange={setReviewers} max={200} />
          <p className="mt-1 text-xs text-subtle">New reviewers are notified. Removing someone removes their decision.</p></div>
      </div>
    </Modal>
  );
}
