import clsx from "clsx";
import { Check, CircleSlash, Clock, PenLine } from "lucide-react";
import type { ProofReviewer, ProofStatus } from "@/lib/types";

const STATUS: Record<ProofStatus, { label: string; cls: string; icon: React.ReactNode }> = {
  in_review: { label: "In review", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", icon: <Clock className="size-3" /> },
  approved: { label: "Approved", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", icon: <Check className="size-3" /> },
  changes_requested: { label: "Changes requested", cls: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300", icon: <PenLine className="size-3" /> },
  closed: { label: "Closed", cls: "bg-surface-3 text-muted", icon: <CircleSlash className="size-3" /> },
};

export function ProofStatusPill({ status }: { status: ProofStatus }) {
  const s = STATUS[status];
  return <span className={clsx("inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11px] font-medium", s.cls)}>{s.icon}{s.label}</span>;
}

export const decisionRing = (d: ProofReviewer["decision"]) =>
  d === "approved" ? "ring-emerald-500" : d === "changes_requested" ? "ring-rose-500" : "ring-surface-3";

export const DECISION_LABEL: Record<ProofReviewer["decision"], string> = { pending: "Hasn’t decided", approved: "Approved", changes_requested: "Requested changes" };
