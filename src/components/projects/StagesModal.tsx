"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { Button, IconButton } from "@/components/ui/Button";
import { useToast } from "@/components/providers/ToastProvider";
import type { Stage } from "@/lib/types";

/** Rename, recolor, reorder, add and remove the project's workflow stages. */
export default function StagesModal({ projectId, stages, onClose, onChanged }: { projectId: string; stages: Stage[]; onClose: () => void; onChanged: () => Promise<void> | void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); await onChanged(); } catch (e) { toast.error(e); } };
  const swap = (i: number, j: number) => run(async () => {
    await api.patch(`/projects/stages/${stages[i].id}`, { position: j });
    await api.patch(`/projects/stages/${stages[j].id}`, { position: i });
  });

  return (
    <Modal title="Workflow stages" onClose={onClose} width="max-w-md">
      <ul className="space-y-1.5">
        {stages.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2">
            <input type="color" value={s.color} aria-label={`${s.name} color`} onChange={(e) => run(() => api.patch(`/projects/stages/${s.id}`, { color: e.target.value }))} className="size-7 cursor-pointer rounded border border-border bg-transparent p-0.5" />
            <input className="input" defaultValue={s.name} onBlur={(e) => e.target.value.trim() && e.target.value !== s.name && run(() => api.patch(`/projects/stages/${s.id}`, { name: e.target.value.trim() }))} />
            <label className="flex shrink-0 items-center gap-1 text-xs text-muted" title="Tasks moved here are marked complete">
              <input type="checkbox" checked={s.is_done} onChange={(e) => run(() => api.patch(`/projects/stages/${s.id}`, { is_done: e.target.checked }))} className="accent-[var(--success)]" />Done
            </label>
            <IconButton label="Move up" disabled={i === 0} onClick={() => swap(i, i - 1)}><ArrowUp className="size-3.5" /></IconButton>
            <IconButton label="Move down" disabled={i === stages.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown className="size-3.5" /></IconButton>
            <IconButton label="Delete stage" disabled={stages.length <= 1} onClick={() => run(() => api.del(`/projects/stages/${s.id}`))}><Trash2 className="size-3.5" /></IconButton>
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(() => api.post(`/projects/${projectId}/stages`, { name: name.trim() })).then(() => setName("")); }}>
        <input className="input" placeholder="New stage name" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline"><Plus className="size-3.5" />Add</Button>
      </form>
      <p className="mt-3 text-xs text-subtle">Deleting a stage moves its tasks to the first stage.</p>
    </Modal>
  );
}
