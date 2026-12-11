"use client";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { Copy, Lock, Plus, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { ErrorState, Field, PageLoader } from "@/components/ui/misc";
import type { PermissionDef, PermissionKey, RoleBase, RoleDef } from "@/lib/types";

export const BASE_LABEL: Record<RoleBase, string> = { admin: "Admin", user: "Team", client: "Client", guest: "Guest" };
const BASE_HINT: Record<Exclude<RoleBase, "admin">, string> = {
  user: "Your team. Sees the projects they're added to.",
  client: "Outside customers. Only the projects they're added to; never company-wide rights.",
  guest: "Outside collaborators. Only the projects they're added to; never company-wide rights.",
};

type Draft = { id: string | null; name: string; description: string; base: Exclude<RoleBase, "admin">; permissions: PermissionKey[] };

export function useRoles(companyId?: string) {
  return useApi<{ roles: RoleDef[]; permissions: PermissionDef[] }>(`/roles${companyId ? `?company_id=${companyId}` : ""}`);
}

/** People → Roles: built-in and custom roles with their permissions. */
export function RolesPanel({ companyId }: { companyId?: string }) {
  const toast = useToast();
  const { data, error, reload } = useRoles(companyId);
  const [selected, setSelected] = useState<string>("system:member");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const qs = companyId ? `?company_id=${companyId}` : "";

  const role = data?.roles.find((r) => r.id === selected) || null;
  useEffect(() => {
    if (!role || selected === "new") return;
    setDraft({ id: role.id, name: role.name, description: role.description || "", base: (role.base === "admin" ? "user" : role.base), permissions: role.permissions });
  }, [role, selected]);

  const groups = useMemo(() => {
    const out: Record<string, PermissionDef[]> = {};
    for (const p of data?.permissions || []) (out[p.group] ||= []).push(p);
    return Object.entries(out);
  }, [data]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data || !draft) return <PageLoader />;
  const locked = role?.locked && selected !== "new";
  const isNew = selected === "new";
  const builtIn = !isNew && role?.is_system;
  const external = draft.base !== "user";
  const dirty = isNew || (role && (draft.name !== role.name || draft.description !== (role.description || "") || draft.permissions.slice().sort().join() !== role.permissions.slice().sort().join()));

  const startNew = (from?: RoleDef) => {
    setSelected("new");
    setDraft({
      id: null, name: from ? `${from.name} copy` : "", description: from?.description || "",
      base: from && from.base !== "admin" ? from.base : "user", permissions: from ? from.permissions : [],
    });
  };
  const toggle = (key: PermissionKey) => setDraft((d) => d && ({ ...d, permissions: d.permissions.includes(key) ? d.permissions.filter((k) => k !== key) : [...d.permissions, key] }));

  const save = async () => {
    setSaving(true);
    try {
      if (isNew) {
        const r = await api.post<{ id: string }>(`/roles${qs}`, { name: draft.name.trim(), description: draft.description.trim() || null, base: draft.base, permissions: draft.permissions });
        toast.success(`Role "${draft.name.trim()}" created`);
        await reload();
        setSelected(r.id);
      } else if (builtIn) {
        await api.patch(`/roles/${draft.id}${qs}`, { permissions: draft.permissions });
        toast.success(`${draft.name} permissions saved`);
        reload();
      } else {
        await api.patch(`/roles/${draft.id}${qs}`, { name: draft.name.trim(), description: draft.description.trim() || null, permissions: draft.permissions });
        toast.success("Role saved");
        reload();
      }
    } catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  const resetBuiltIn = async () => {
    try { await api.patch(`/roles/${draft.id}${qs}`, { reset: true }); toast.success(`${draft.name} reset to its defaults`); reload(); } catch (e) { toast.error(e); }
  };
  const remove = async () => {
    try {
      await api.del(`/roles/${draft.id}${qs}`);
      toast.success(`Role deleted. Its people now have the built-in ${BASE_LABEL[draft.base]} role.`);
      setConfirmDelete(false);
      setSelected("system:member");
      reload();
    } catch (e) { toast.error(e); }
  };

  return (
    <div className="flex h-full min-h-0 max-md:flex-col">
      <aside className="w-72 shrink-0 overflow-y-auto border-r border-border bg-surface-2 p-2 max-md:max-h-56 max-md:w-auto max-md:border-b max-md:border-r-0">
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-subtle">Roles</span>
          <Button size="sm" variant="outline" onClick={() => startNew()}><Plus className="size-3.5" />New role</Button>
        </div>
        {data.roles.map((r) => (
          <button key={r.id} onClick={() => setSelected(r.id)}
            className={clsx("flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left", selected === r.id ? "bg-primary-soft" : "hover:bg-surface-3")}>
            <span className="min-w-0 flex-1">
              <span className={clsx("flex items-center gap-1.5 text-[13px]", selected === r.id && "font-medium text-primary")}>
                {r.locked ? <ShieldCheck className="size-3.5" /> : null}{r.name}
                {r.is_system && !r.locked && <span className="text-[10px] font-normal text-subtle">built-in{r.customised ? ", edited" : ""}</span>}
              </span>
              <span className="text-xs text-subtle">{BASE_LABEL[r.base]} · {r.user_count} {r.user_count === 1 ? "person" : "people"}</span>
            </span>
          </button>
        ))}
        {isNew && <div className="rounded-md bg-primary-soft px-2.5 py-2 text-[13px] font-medium text-primary">New role</div>}
      </aside>

      <div className="min-w-0 flex-1 overflow-y-auto p-6 max-md:p-4">
        <div className="max-w-2xl space-y-5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold">{isNew ? "New role" : draft.name}{locked && <Lock className="size-3.5 text-subtle" />}</h2>
              <p className="mt-0.5 text-[13px] text-muted">
                {locked ? "Admins manage people, roles and every project, and have every permission. This role can't be changed."
                  : builtIn ? `Everyone of this type without a custom role gets these permissions. ${role?.description || ""}`
                    : isNew ? "Pick who the role is for, then what they can do." : draft.description || "A custom role."}
              </p>
            </div>
            {!isNew && !locked && <Button size="sm" variant="ghost" onClick={() => role && startNew(role)}><Copy className="size-3.5" />Duplicate</Button>}
          </div>

          {!builtIn && !locked && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><input className="input" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Team lead" /></Field>
              <Field label="Who it's for" hint={isNew ? BASE_HINT[draft.base] : "Can't be changed after the role is created."}>
                <select className="input" value={draft.base} disabled={!isNew}
                  onChange={(e) => {
                    const base = e.target.value as Draft["base"];
                    const internal = new Set(data.permissions.filter((p) => p.internal).map((p) => p.key));
                    setDraft({ ...draft, base, permissions: base === "user" ? draft.permissions : draft.permissions.filter((k) => !internal.has(k)) });
                  }}>
                  <option value="user">Team members</option>
                  <option value="client">Clients</option>
                  <option value="guest">Guests</option>
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Description (optional)"><input className="input" value={draft.description} maxLength={300} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {groups.map(([group, perms]) => (
              <section key={group}>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-subtle">{group}</h3>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {perms.map((p) => {
                    const blocked = external && p.internal;
                    const checked = locked || (!blocked && draft.permissions.includes(p.key));
                    return (
                      <label key={p.key} className={clsx("flex items-start gap-3 px-3 py-2.5", (locked || blocked) ? "cursor-default opacity-60" : "cursor-pointer hover:bg-surface-2")}>
                        <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={checked} disabled={locked || blocked} onChange={() => toggle(p.key)} />
                        <span className="min-w-0">
                          <span className="text-[13px] font-medium">{p.label}</span>
                          {(p.description || blocked) && <span className="block text-xs text-muted">{blocked ? "Never available to clients and guests." : p.description}</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          {!locked && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <Button onClick={save} loading={saving} disabled={!dirty || (!builtIn && !draft.name.trim())}>{isNew ? "Create role" : "Save changes"}</Button>
              {isNew && <Button variant="ghost" onClick={() => setSelected("system:member")}>Cancel</Button>}
              {builtIn && role?.customised && <Button variant="ghost" onClick={resetBuiltIn}><RotateCcw className="size-3.5" />Reset to defaults</Button>}
              {!isNew && !builtIn && <Button variant="ghost" className="ml-auto text-danger" onClick={() => setConfirmDelete(true)}><Trash2 className="size-3.5" />Delete role</Button>}
            </div>
          )}
        </div>
      </div>
      {confirmDelete && (
        <ConfirmDialog title={`Delete "${draft.name}"?`} confirmLabel="Delete role" onClose={() => setConfirmDelete(false)} onConfirm={remove}
          body={role?.user_count ? `${role.user_count} ${role.user_count === 1 ? "person has" : "people have"} this role. They'll get the built-in ${BASE_LABEL[draft.base]} role instead.` : "Nobody has this role."} />
      )}
    </div>
  );
}
