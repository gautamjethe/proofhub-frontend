"use client";
import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, ChevronDown, Pencil, Save, Trash2, Users } from "lucide-react";
import { api, qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { Field } from "@/components/ui/misc";
import type { SavedView, ViewPage } from "@/lib/types";

/** JSON with sorted keys, so two filter sets compare equal whatever order their keys are in. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

/**
 * "Views" menu: pick a saved filter set, save the current one under a name, update, rename, share or delete.
 * The chosen view is remembered on this device (`storageKey`) and applied again on the next visit.
 */
export function ViewsMenu<F extends Record<string, unknown>>({ page, projectId, current, onApply, defaults, storageKey }: {
  page: ViewPage; projectId?: string; current: F; defaults: F; onApply: (filters: F) => void; storageKey: string;
}) {
  const toast = useToast();
  const { data, reload } = useApi<{ views: SavedView<F>[]; can_share: boolean }>(`/views${qs({ page, project_id: projectId })}`);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [saving, setSaving] = useState<"new" | "rename" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const restored = useRef(false);

  const views = data?.views || [];
  const active = views.find((v) => v.id === activeId) || null;
  const modified = active ? stable({ ...defaults, ...active.filters }) !== stable(current) : false;
  const isDefault = stable(current) === stable(defaults);

  const choose = (v: SavedView<F> | null) => {
    setActiveId(v?.id || null);
    try { if (v) localStorage.setItem(storageKey, v.id); else localStorage.removeItem(storageKey); } catch { /* ignore */ }
    onApply(v ? { ...defaults, ...v.filters } : defaults);
  };

  // Re-apply the view chosen last time, once the list has loaded.
  useEffect(() => {
    if (!data || restored.current) return;
    restored.current = true;
    let id: string | null = null;
    try { id = localStorage.getItem(storageKey); } catch { /* ignore */ }
    const v = id && data.views.find((x) => x.id === id);
    if (v) { setActiveId(v.id); onApply({ ...defaults, ...v.filters }); }
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = async () => {
    if (!active) return;
    try { await api.patch(`/views/${active.id}`, { filters: current }); toast.success(`Updated "${active.name}"`); reload(); } catch (e) { toast.error(e); }
  };
  const toggleShare = async () => {
    if (!active) return;
    try {
      await api.patch(`/views/${active.id}`, { shared: !active.shared });
      toast.success(active.shared ? `"${active.name}" is now only yours` : `"${active.name}" is shared with everyone on the project`);
      reload();
    } catch (e) { toast.error(e); }
  };
  const remove = async () => {
    if (!active) return;
    try { await api.del(`/views/${active.id}`); toast.success(`Deleted "${active.name}"`); setDeleting(false); choose(null); reload(); } catch (e) { toast.error(e); }
  };

  return (
    <>
      <Popover align="right" className="w-64" trigger={({ toggle }) => (
        <button onClick={toggle} aria-label="Saved views"
          className={clsx("flex h-7 max-w-44 shrink-0 items-center gap-1.5 rounded-md border px-2 text-[13px] hover:bg-surface-3", active ? "border-primary/40 text-primary" : "border-border text-muted")}>
          <Bookmark className="size-3.5 shrink-0" />
          <span className="truncate max-sm:hidden">{active ? active.name : "Views"}</span>
          {modified && <span className="size-1.5 shrink-0 rounded-full bg-amber-500" title="Changed since saved" />}
          <ChevronDown className="size-3 shrink-0" />
        </button>
      )}>
        {(close) => (<>
          <MenuItem icon={!active ? <Check /> : <span />} onClick={() => { close(); choose(null); }}>{page === "tasks" ? "All tasks" : "Default"}</MenuItem>
          {views.map((v) => (
            <MenuItem key={v.id} icon={v.id === activeId ? <Check /> : <span />} onClick={() => { close(); choose(v); }}
              hint={v.shared ? `Shared${v.owner.id && !v.can_edit ? ` by ${v.owner.full_name}` : ""}` : undefined}>
              <span className="inline-flex min-w-0 items-center gap-1.5"><span className="truncate">{v.name}</span>{v.shared && <Users className="size-3 shrink-0 text-subtle" />}</span>
            </MenuItem>
          ))}
          <div className="my-1 h-px bg-border" />
          {active && modified && active.can_edit && <MenuItem icon={<Save />} onClick={() => { close(); void update(); }}>Update &ldquo;{active.name}&rdquo;</MenuItem>}
          <MenuItem icon={<Bookmark />} onClick={() => { close(); setSaving("new"); }}>{isDefault && !active ? "Save current filters…" : "Save as new view…"}</MenuItem>
          {active?.can_edit && (<>
            <MenuItem icon={<Pencil />} onClick={() => { close(); setSaving("rename"); }}>Rename view…</MenuItem>
            {data?.can_share && <MenuItem icon={<Users />} onClick={() => { close(); void toggleShare(); }}>{active.shared ? "Stop sharing" : "Share with the project"}</MenuItem>}
            <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDeleting(true); }}>Delete view</MenuItem>
          </>)}
        </>)}
      </Popover>
      {saving && (
        <SaveViewModal mode={saving} initialName={saving === "rename" ? active?.name || "" : ""} canShare={!!data?.can_share && saving === "new"}
          onClose={() => setSaving(null)}
          onSave={async (name, shared) => {
            if (saving === "rename" && active) {
              await api.patch(`/views/${active.id}`, { name });
              toast.success("View renamed");
            } else {
              const { view } = await api.post<{ view: SavedView<F> }>("/views", { page, project_id: projectId, name, filters: current, shared });
              setActiveId(view.id);
              try { localStorage.setItem(storageKey, view.id); } catch { /* ignore */ }
              toast.success(`Saved the view "${name}"`);
            }
            setSaving(null);
            reload();
          }} />
      )}
      {deleting && active && <ConfirmDialog title={`Delete "${active.name}"?`} body={active.shared ? "It is removed for everyone on the project." : "Your filters stay as they are."} onClose={() => setDeleting(false)} onConfirm={remove} />}
    </>
  );
}

function SaveViewModal({ mode, initialName, canShare, onClose, onSave }: {
  mode: "new" | "rename"; initialName: string; canShare: boolean; onClose: () => void; onSave: (name: string, shared: boolean) => Promise<void>;
}) {
  const toast = useToast();
  const [name, setName] = useState(initialName);
  const [shared, setShared] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return setError("Give the view a name");
    setBusy(true);
    try { await onSave(name.trim(), shared); } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  return (
    <Modal title={mode === "rename" ? "Rename view" : "Save view"} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => submit()} loading={busy}>Save</Button></>}>
      <form onSubmit={submit} className="space-y-3.5">
        <Field label="Name" error={error}>
          <input className="input" autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(""); }} maxLength={80} placeholder="e.g. My overdue work" />
        </Field>
        {mode === "new" && <p className="text-xs text-subtle">Saves the current filters, sorting, layout and columns.</p>}
        {canShare && (
          <label className="flex items-start gap-2 text-[13px]">
            <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={shared} onChange={(e) => setShared(e.target.checked)} />
            <span>Share with everyone on the project<span className="block text-xs text-subtle">They can use it but not change it.</span></span>
          </label>
        )}
      </form>
    </Modal>
  );
}
