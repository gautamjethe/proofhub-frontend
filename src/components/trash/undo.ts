"use client";
import { useCallback } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/providers/ToastProvider";
import type { TrashItem, TrashType } from "@/lib/types";

/** After a delete: "X moved to the trash · Undo". */
export function useUndoDelete() {
  const toast = useToast();
  return useCallback((what: string, trashId: string | undefined, onRestored?: () => void) => {
    if (!trashId) { toast.success(`${what} deleted`); return; }
    toast.success(`${what} moved to the trash`, {
      label: "Undo",
      onClick: () => {
        api.post(`/trash/${trashId}/restore`).then(() => { toast.success("Restored"); onRestored?.(); }).catch(toast.error);
      },
    });
  }, [toast]);
}

export const TRASH_LABEL: Record<TrashType, string> = {
  project: "Project", tasklist: "Tasklist", task: "Task", discussion: "Discussion", note: "Note", file: "File",
  proof: "Proof", form: "Request form", milestone: "Milestone", event: "Event",
};

/** Where a restored item lives. */
export function trashLink(item: Pick<TrashItem, "entity_type" | "entity_id" | "project_id">): string | null {
  const p = item.entity_type === "project" ? item.entity_id : item.project_id;
  if (!p) return null;
  switch (item.entity_type) {
    case "project": case "tasklist": return `/projects/${p}/tasks`;
    case "task": return `/projects/${p}/tasks?task=${item.entity_id}`;
    case "discussion": return `/projects/${p}/discussions?d=${item.entity_id}`;
    case "note": return `/projects/${p}/notes?n=${item.entity_id}`;
    case "file": return `/projects/${p}/files`;
    case "proof": return `/projects/${p}/proofs/${item.entity_id}`;
    case "form": return `/projects/${p}/forms`;
    case "milestone": case "event": return `/projects/${p}/calendar`;
    default: return null;
  }
}
