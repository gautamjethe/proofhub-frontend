"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import type { Approval, UserLite } from "@/lib/types";

/** Ask people to approve a request, a file or a task. Selection order is the approval order. */
export function RequestApprovalModal({ projectId, people, fileId, taskId, subject, onClose, onDone }: {
  projectId: string; people: UserLite[]; fileId?: string; taskId?: string; subject?: string;
  onClose: () => void; onDone?: (a: Approval) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [approvers, setApprovers] = useState<string[]>([]);
  const [mode, setMode] = useState<"sequential" | "parallel">("sequential");
  const [due, setDue] = useState("");
  const [saving, setSaving] = useState(false);
  const needsTitle = !fileId && !taskId;
  const byId = new Map(people.map((p) => [p.id, p]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvers.length) return toast.error(new Error("Choose at least one approver"));
    setSaving(true);
    try {
      const { approval } = await api.post<{ approval: Approval }>(`/projects/${projectId}/approvals`, {
        title: title.trim() || undefined, description: description.trim() || null, file_id: fileId || null, task_id: taskId || null,
        approver_ids: approvers, mode, due_date: due || null,
      });
      toast.success(`Approval requested from ${approvers.length} ${approvers.length === 1 ? "person" : "people"}`);
      onDone?.(approval);
      onClose();
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };

  return (
    <Modal title={subject ? `Request approval: ${subject}` : "Request approval"} onClose={onClose} width="max-w-xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="approval-form" loading={saving}>Send request</Button></>}>
      <form id="approval-form" onSubmit={submit} className="space-y-3">
        <Field label={needsTitle ? "What needs approval?" : "Title (optional)"}>
          <input className="input" required={needsTitle} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus
            placeholder={needsTitle ? "e.g. Extra budget for the launch campaign" : subject ? `Approve ${subject}` : ""} />
        </Field>
        <Field label="Details (optional)">
          <textarea className="input min-h-20" maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Context the approvers need" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Order">
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="sequential">One after another</option>
              <option value="parallel">Everyone at once</option>
            </select>
          </Field>
          <Field label="Decide by (optional)"><input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        </div>
        <div>
          <span className="label">Approvers</span>
          <UserPicker users={people} value={approvers} onChange={setApprovers} max={180} />
          {approvers.length > 0 && (
            <p className="mt-1.5 text-xs text-muted">
              {mode === "sequential"
                ? <>Order: {approvers.map((id, i) => `${i + 1}. ${byId.get(id)?.full_name || "?"}`).join("  →  ")}</>
                : "Everyone is asked at once. It is approved when all approve."}
              {" "}Any rejection rejects the request.
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}
