"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/misc";
import { useToast } from "@/components/providers/ToastProvider";
import type { CalEvent, Milestone } from "@/lib/types";
import { useUndoDelete } from "@/components/trash/undo";

export function EventModal({ projectId, event, date, canDelete, onClose, onSaved }: { projectId: string; event?: CalEvent; date?: string; canDelete?: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const undo = useUndoDelete();
  const [f, setF] = useState({ title: event?.title || "", description: event?.description || "", event_date: event?.event_date || date || "", start_time: event?.start_time || "", end_time: event?.end_time || "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.start_time && f.end_time && f.start_time > f.end_time) return setError("End time must be after start time");
    setSaving(true);
    const body = { title: f.title.trim(), description: f.description || null, event_date: f.event_date, start_time: f.start_time || null, end_time: f.end_time || null };
    try {
      if (event) await api.patch(`/events/${event.id}`, body); else await api.post(`/projects/${projectId}/events`, body);
      onSaved(); onClose();
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };
  const del = async () => { if (!event) return; try { const r = await api.del<{ trash_id?: string }>(`/events/${event.id}`); undo("Event", r.trash_id, onSaved); onSaved(); onClose(); } catch (err) { toast.error(err); } };
  return (
    <Modal title={event ? "Edit event" : "New event"} onClose={onClose}
      footer={<>{event && canDelete && <Button variant="ghost" className="mr-auto text-danger" onClick={del}><Trash2 className="size-3.5" />Delete</Button>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="event-form" loading={saving}>{event ? "Save" : "Add event"}</Button></>}>
      <form id="event-form" onSubmit={submit} className="space-y-3">
        <Field label="Title"><input className="input" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></Field>
        <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-2 [&>*:first-child]:max-sm:col-span-2">
          <Field label="Date"><input type="date" className="input" required value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} /></Field>
          <Field label="Start"><input type="time" className="input" value={f.start_time} onChange={(e) => setF({ ...f, start_time: e.target.value })} /></Field>
          <Field label="End" error={error}><input type="time" className="input" value={f.end_time} onChange={(e) => setF({ ...f, end_time: e.target.value })} /></Field>
        </div>
        <Field label="Details"><textarea className="input" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <p className="text-xs text-subtle">Everyone on the project is notified.</p>
      </form>
    </Modal>
  );
}

export function MilestoneModal({ projectId, milestone, date, onClose, onSaved }: { projectId: string; milestone?: Milestone; date?: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const undo = useUndoDelete();
  const [f, setF] = useState({ title: milestone?.title || "", description: milestone?.description || "", due_date: milestone?.due_date || date || "" });
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body = { title: f.title.trim(), description: f.description || null, due_date: f.due_date };
    try {
      if (milestone) await api.patch(`/milestones/${milestone.id}`, body); else await api.post(`/projects/${projectId}/milestones`, body);
      onSaved(); onClose();
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };
  const del = async () => { if (!milestone) return; try { const r = await api.del<{ trash_id?: string }>(`/milestones/${milestone.id}`); undo("Milestone", r.trash_id, onSaved); onSaved(); onClose(); } catch (err) { toast.error(err); } };
  return (
    <Modal title={milestone ? "Edit milestone" : "New milestone"} onClose={onClose}
      footer={<>{milestone && <Button variant="ghost" className="mr-auto text-danger" onClick={del}><Trash2 className="size-3.5" />Delete</Button>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="ms-form" loading={saving}>{milestone ? "Save" : "Add milestone"}</Button></>}>
      <form id="ms-form" onSubmit={submit} className="space-y-3">
        <Field label="Title"><input className="input" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></Field>
        <Field label="Due date"><input type="date" className="input" required value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
        <Field label="Description"><textarea className="input" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </form>
    </Modal>
  );
}
