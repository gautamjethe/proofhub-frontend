"use client";
import { useAuth } from "@/components/providers/AuthProvider";
import clsx from "clsx";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowLeft, Check, CircleSlash, Clock, Download, Eye, FileText, ListChecks, Plus, Stamp, X } from "lucide-react";
import { api, fileUrl } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { longDate, relTime } from "@/lib/format";
import { renderMarkdown } from "@/lib/markdown";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Field, PageLoader, Spinner, Tabs } from "@/components/ui/misc";
import { RequestApprovalModal } from "@/components/approvals/RequestApprovalModal";
import type { Approval, ApprovalStatus, ProjectDetail, ProofSummary } from "@/lib/types";

type Scope = "mine" | "requested" | "all";

const APPROVAL_STATUS: Record<ApprovalStatus, { label: string; cls: string; icon: React.ReactNode }> = {
  pending: { label: "Pending", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", icon: <Clock className="size-3" /> },
  approved: { label: "Approved", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", icon: <Check className="size-3" /> },
  rejected: { label: "Rejected", cls: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300", icon: <X className="size-3" /> },
  cancelled: { label: "Cancelled", cls: "bg-surface-3 text-muted", icon: <CircleSlash className="size-3" /> },
};

function StatusPill({ status }: { status: ApprovalStatus }) {
  const s = APPROVAL_STATUS[status];
  return <span className={clsx("inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium", s.cls)}>{s.icon}{s.label}</span>;
}

const KIND_LABEL: Record<Approval["kind"], string> = { request: "Request", file: "File", task: "Task", form: "Form request" };

function ApprovalsInner() {
  const { can } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const scope = (["mine", "requested", "all"].includes(params.get("scope") || "") ? params.get("scope") : "mine") as Scope;
  const selected = params.get("a");
  const list = useApi<{ approvals: Approval[]; waiting_count: number }>(`/approvals?scope=${scope}`);
  const proofs = useApi<{ proofs: ProofSummary[] }>(scope === "mine" ? "/proofs/to-review" : null);
  const [creating, setCreating] = useState(false);
  // Project rooms aren't joined here; a new notification is the signal that something changed for me.
  useSocketEvent("notification:new", () => { list.reload(); proofs.reload(); });

  const go = (next: { scope?: Scope; a?: string | null }) => {
    const q = new URLSearchParams();
    q.set("scope", next.scope ?? scope);
    const a = next.a === undefined ? selected : next.a;
    if (a) q.set("a", a);
    router.replace(`/approvals?${q}`);
  };

  return (
    <div className="flex h-full bg-surface">
      <section className={clsx("flex w-[420px] shrink-0 flex-col border-r border-border max-lg:w-80 max-md:w-full max-md:border-r-0", selected && "max-md:hidden")}>
        <div className="flex h-12 shrink-0 items-center gap-2 px-4">
          <Stamp className="size-4 text-muted" /><h1 className="text-[15px] font-semibold">Approvals</h1>
          {can("approvals.request") && <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}><Plus className="size-3.5" />New request</Button>}
        </div>
        <div className="border-b border-border px-4">
          <Tabs value={scope} onChange={(v) => go({ scope: v, a: null })} tabs={[
            { value: "mine", label: <>Waiting for me{list.data && scope === "mine" && list.data.waiting_count + (proofs.data?.proofs.length || 0) > 0 ? ` (${list.data.waiting_count + (proofs.data?.proofs.length || 0)})` : ""}</> },
            { value: "requested", label: "Requested by me" },
            { value: "all", label: "All" },
          ]} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <PageLoader /> : (
            <>
              {scope === "mine" && !!proofs.data?.proofs.length && (
                <div className="border-b border-border pb-1">
                  <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-subtle">Proofs to review</div>
                  {proofs.data.proofs.map((p) => (
                    <Link key={p.id} href={`/projects/${p.project_id}/proofs/${p.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-surface-2">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded bg-primary-soft text-primary"><Eye className="size-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">{p.title} <span className="font-normal text-subtle">v{p.current_version}</span></span>
                        <span className="block truncate text-xs text-muted">{p.project_title} · from {p.created_by_name || "someone"}{p.due_date ? ` · due ${longDate(p.due_date)}` : ""}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
              {!list.data.approvals.length ? (
                scope === "mine" && proofs.data?.proofs.length ? null
                  : <EmptyState icon={<Stamp />} title={scope === "mine" ? "Nothing is waiting for you" : "No approval requests"}
                    body={scope === "mine" ? "Requests you need to approve or reject show up here." : "Ask people to approve a request, a file or a task."} />
              ) : (
                <ul>
                  {list.data.approvals.map((a) => (
                    <li key={a.id}>
                      <button onClick={() => go({ a: a.id })} className={clsx("block w-full border-b border-border px-4 py-3 text-left", selected === a.id ? "bg-primary-soft" : "hover:bg-surface-2")}>
                        <div className="flex items-start gap-2">
                          <span className="min-w-0 flex-1 font-medium leading-snug">{a.title}</span>
                          <StatusPill status={a.status} />
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                          <span className="rounded bg-surface-3 px-1.5 text-[11px]">{KIND_LABEL[a.kind]}</span>
                          <span className="truncate">{a.project_title}</span><span>·</span>
                          <span className="shrink-0">{a.requested_by_name || "Outside requester"}</span>
                          <span className="ml-auto shrink-0 text-subtle">{relTime(a.created_at)}</span>
                        </div>
                        <StepDots approval={a} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </section>
      <section className={clsx("min-w-0 flex-1", !selected && "max-md:hidden")}>
        {selected ? <ApprovalDetail key={selected} id={selected} onBack={() => go({ a: null })} onChanged={() => { list.reload(); }} />
          : <EmptyState icon={<Stamp />} title="Select a request" body="See who has decided, and approve or reject requests waiting for you." />}
      </section>
      {creating && <NewRequest onClose={() => setCreating(false)} onDone={(a) => { list.reload(); go({ scope: "requested", a: a.id }); }} />}
    </div>
  );
}

/** Small progress row: one dot per approver, coloured by their decision. */
function StepDots({ approval }: { approval: Approval }) {
  return (
    <div className="mt-2 flex items-center gap-1" aria-label="Approver progress">
      {approval.steps.map((s) => (
        <span key={s.position} title={`${s.full_name}: ${s.decision}`} className={clsx("relative rounded-full ring-2",
          s.decision === "approved" ? "ring-emerald-500" : s.decision === "rejected" ? "ring-rose-500" : approval.waiting_on.includes(s.user_id) ? "ring-amber-400" : "ring-transparent opacity-60")}>
          <Avatar user={s} size="xs" />
        </span>
      ))}
      <span className="ml-1 text-[11px] text-subtle">{approval.mode === "sequential" ? "in order" : "in parallel"}</span>
    </div>
  );
}

function ApprovalDetail({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { openTask } = useUI();
  const q = useApi<{ approval: Approval }>(`/approvals/${id}`);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<"approved" | "rejected" | "cancel" | null>(null);
  useSocketEvent("notification:new", () => q.reload());

  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <PageLoader />;
  const a = q.data.approval;

  const decide = async (decision: "approved" | "rejected") => {
    if (decision === "rejected" && !comment.trim()) return toast.error(new Error("Add a comment explaining the rejection"));
    setBusy(decision);
    try {
      await api.post(`/approvals/${a.id}/decide`, { decision, comment: comment.trim() || undefined });
      toast.success(decision === "approved" ? "Approved" : "Rejected");
      setComment(""); q.reload(); onChanged();
    } catch (e) { toast.error(e); } finally { setBusy(null); }
  };
  const cancel = async () => {
    if (!window.confirm("Cancel this approval request?")) return;
    setBusy("cancel");
    try { await api.post(`/approvals/${a.id}/cancel`); q.reload(); onChanged(); } catch (e) { toast.error(e); } finally { setBusy(null); }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-6 max-md:px-2">
        <button onClick={onBack} className="flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-3 md:hidden" aria-label="Back to approvals"><ArrowLeft className="size-5" /></button>
        <StatusPill status={a.status} />
        <span className="truncate text-xs text-muted">{KIND_LABEL[a.kind]} · <Link className="hover:underline" href={`/projects/${a.project_id}/tasks`}>{a.project_title}</Link></span>
        {a.can_cancel && <Button size="sm" variant="ghost" className="ml-auto" loading={busy === "cancel"} onClick={cancel}>Cancel request</Button>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl space-y-6 px-6 py-6 max-md:px-4">
          <div>
            <h2 className="text-xl font-semibold leading-snug">{a.title}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <Avatar user={a.requested_by_name ? { full_name: a.requested_by_name, avatar_color: a.requested_by_color } : null} size="xs" />
              <span>Requested by {a.requested_by_name || a.submission?.submitter_name || "an outside requester"} {relTime(a.created_at)}</span>
              {a.due_date && <span className={clsx(a.status === "pending" && a.due_date < new Date().toISOString().slice(0, 10) && "font-medium text-danger")}>· Decide by {longDate(a.due_date)}</span>}
            </div>
          </div>

          {a.file && (
            <div className="flex items-center gap-3 rounded-lg border border-border p-3">
              <FileText className="size-5 text-muted" />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.file.original_name}</span><span className="text-xs text-subtle">Version {a.file.version} (latest)</span></span>
              <a href={fileUrl(a.file.id, true)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] text-primary hover:bg-primary-soft"><Download className="size-4" />Download</a>
              <Link href={`/projects/${a.project_id}/files`} className="text-[13px] text-muted hover:underline">Files</Link>
            </div>
          )}
          {a.task_id && (
            <button onClick={() => openTask(a.task_id!)} className="flex w-full items-center gap-3 rounded-lg border border-border p-3 text-left hover:bg-surface-2">
              <ListChecks className="size-5 text-muted" /><span className="min-w-0 flex-1 truncate font-medium">{a.task_title}</span><span className="text-[13px] text-primary">Open task</span>
            </button>
          )}
          {a.description && !a.submission && <div className="text-[13px]">{renderMarkdown(a.description)}</div>}
          {a.submission && (
            <div className="rounded-lg border border-border">
              <div className="border-b border-border px-4 py-2 text-xs text-muted">
                Submitted through <b className="text-text">{a.submission.form_title}</b>
                {a.submission.submitter_email && <> by {a.submission.submitter_name} ({a.submission.submitter_email})</>}
              </div>
              <dl className="divide-y divide-border">
                {a.submission.answers.map((x, i) => (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3 px-4 py-2 text-[13px]">
                    <dt className="text-muted">{x.label}</dt>
                    <dd className="whitespace-pre-wrap break-words">{x.value === null || x.value === "" ? <span className="text-subtle">—</span> : typeof x.value === "boolean" ? (x.value ? "Yes" : "No") : String(x.value)}</dd>
                  </div>
                ))}
              </dl>
              {a.submission.task_id && <div className="border-t border-border px-4 py-2"><button className="text-[13px] font-medium text-primary hover:underline" onClick={() => openTask(a.submission!.task_id!)}>Open the task created from this request</button></div>}
            </div>
          )}

          <div>
            <h3 className="mb-2 text-[13px] font-semibold">Approvers <span className="font-normal text-subtle">({a.mode === "sequential" ? "one after another" : "all at once"})</span></h3>
            <ol className="space-y-0">
              {a.steps.map((s, i) => {
                const waiting = a.waiting_on.includes(s.user_id);
                return (
                  <li key={s.position} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < a.steps.length - 1 && <span className="absolute left-[11px] top-7 h-[calc(100%-1.5rem)] w-px bg-border" aria-hidden />}
                    <span className={clsx("relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full text-white",
                      s.decision === "approved" ? "bg-emerald-500" : s.decision === "rejected" ? "bg-rose-500" : waiting ? "bg-amber-400" : "bg-surface-3 text-muted")}>
                      {s.decision === "approved" ? <Check className="size-3.5" /> : s.decision === "rejected" ? <X className="size-3.5" /> : waiting ? <Clock className="size-3.5" /> : <span className="text-[11px]">{i + 1}</span>}
                    </span>
                    <div className="min-w-0 flex-1 text-[13px]">
                      <div><b>{s.full_name}</b>{" "}
                        <span className="text-muted">{s.decision === "approved" ? "approved" : s.decision === "rejected" ? "rejected" : s.decision === "skipped" ? "was not asked" : waiting ? "needs to decide" : "waits for their turn"}</span>
                        {s.decided_at && <span className="text-xs text-subtle"> · {relTime(s.decided_at)}</span>}</div>
                      {s.comment && <p className="mt-1 whitespace-pre-wrap rounded-md bg-surface-2 px-3 py-2">{s.comment}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {a.can_decide && (
            <div className="rounded-lg border border-primary/40 bg-primary-soft/40 p-4">
              <div className="mb-2 text-[13px] font-semibold">Your decision</div>
              <textarea className="input min-h-20" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} placeholder="Comment (required to reject)" />
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="danger" onClick={() => decide("rejected")} loading={busy === "rejected"}><X className="size-4" />Reject</Button>
                <Button onClick={() => decide("approved")} loading={busy === "approved"}><Check className="size-4" />Approve</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Choose a project first, then the request details. */
function NewRequest({ onClose, onDone }: { onClose: () => void; onDone: (a: Approval) => void }) {
  const projects = useApi<{ projects: { id: string; title: string; archived_at?: string | null }[] }>("/projects?view=all");
  const [projectId, setProjectId] = useState("");
  const project = useApi<{ project: ProjectDetail }>(projectId ? `/projects/${projectId}` : null);
  if (projectId && project.data) {
    return <RequestApprovalModal projectId={projectId} people={project.data.project.members} onClose={onClose} onDone={onDone} />;
  }
  return (
    <Modal title="New approval request" onClose={onClose} width="max-w-md">
      <Field label="Project" hint="Approvers are chosen from the project’s team.">
        {!projects.data ? <Spinner /> : (
          <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)} autoFocus>
            <option value="">Choose a project…</option>
            {projects.data.projects.filter((p) => !p.archived_at).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        )}
      </Field>
      {projectId && !project.data && <div className="mt-3 flex justify-center"><Spinner /></div>}
    </Modal>
  );
}

export default function ApprovalsPage() { return <Suspense fallback={<PageLoader />}><ApprovalsInner /></Suspense>; }
