"use client";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { EllipsisVertical, FolderKey, KeyRound, ShieldCheck, ShieldOff, UserCog, UserMinus, UserPlus, UserCheck } from "lucide-react";
import { api, qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { agoText, ROLE_LABEL } from "@/lib/format";
import { useUser } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useRealtime } from "@/components/providers/RealtimeProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { Field, Spinner } from "@/components/ui/misc";
import { ExternalBadge } from "@/components/ui/UserPicker";
import { useRoles } from "@/components/admin/RolesPanel";
import { InvitationNotice } from "./InvitationNotice";
import type { Invitation, RoleDef, UserGroup, UserRow } from "@/lib/types";

/** "tier:user" for a built-in role, "role:<id>" for a custom one. */
const roleValue = (u: { role: string; role_id?: string | null }) => (u.role_id ? `role:${u.role_id}` : `tier:${u.role}`);
function parseRole(v: string): { role?: string; role_id: string | null } {
  return v.startsWith("role:") ? { role_id: v.slice(5) } : { role: v.slice(5), role_id: null };
}
const tierOf = (v: string, roles: RoleDef[]) => (v.startsWith("role:") ? roles.find((r) => r.id === v.slice(5))?.base : v.slice(5));

/** Options grouped by who the role is for. */
function RoleOptions({ roles }: { roles: RoleDef[] }) {
  const custom = (base: string) => roles.filter((r) => !r.is_system && r.base === base);
  return (
    <>
      <optgroup label="Team">
        <option value="tier:admin">Admin – manages people, roles and every project</option>
        <option value="tier:user">Member – sees the projects they&apos;re added to</option>
        {custom("user").map((r) => <option key={r.id} value={`role:${r.id}`}>{r.name}</option>)}
      </optgroup>
      <optgroup label="Outside people (selected projects only)">
        <option value="tier:client">Client</option>
        {custom("client").map((r) => <option key={r.id} value={`role:${r.id}`}>{r.name} (client)</option>)}
        <option value="tier:guest">Guest – view and comment</option>
        {custom("guest").map((r) => <option key={r.id} value={`role:${r.id}`}>{r.name} (guest)</option>)}
      </optgroup>
    </>
  );
}

export function RoleLabel({ user }: { user: Pick<UserRow, "role" | "role_name" | "is_external"> }) {
  if (user.role === "admin") return <span className="inline-flex items-center gap-1 text-primary"><ShieldCheck className="size-3.5" />{ROLE_LABEL.admin}</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      {(user.role === "client" || user.role === "guest") && <ExternalBadge role={user.role} />}
      <span className={clsx(user.role_name ? "" : "text-muted")}>{user.role_name || ((user.role === "client" || user.role === "guest") ? "" : ROLE_LABEL[user.role])}</span>
    </span>
  );
}

export function UsersTable({ users, onChanged, showCompany, groups = [], companyId }: {
  users: UserRow[]; onChanged: () => void; showCompany?: boolean; groups?: UserGroup[]; companyId?: string;
}) {
  const { online, presenceReady } = useRealtime();
  const isOnline = (u: UserRow) => (presenceReady ? online.has(u.id) : !!u.online);
  const me = useUser();
  const toast = useToast();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [roleFor, setRoleFor] = useState<UserRow | null>(null);
  const [projectsFor, setProjectsFor] = useState<UserRow | null>(null);
  const groupName = useMemo(() => Object.fromEntries(groups.map((g) => [g.id, g])), [groups]);
  const update = async (u: UserRow, body: Record<string, unknown>, msg: string) => {
    try { await api.patch(`/users/${u.id}`, body); toast.success(msg); onChanged(); } catch (e) { toast.error(e); }
  };
  const reset = async (u: UserRow) => {
    try { const r = await api.post<{ invitation: Invitation }>(`/users/${u.id}/reset-password`); setInvitation(r.invitation); } catch (e) { toast.error(e); }
  };
  const reset2fa = async (u: UserRow) => {
    if (!window.confirm(`Turn off two-factor authentication for ${u.full_name}? They will sign in with their password alone until they set it up again.`)) return;
    try { await api.post(`/users/${u.id}/reset-2fa`); toast.success(`Two-factor reset for ${u.full_name}`); onChanged(); } catch (e) { toast.error(e); }
  };
  return (
    <>
      <table className="w-full min-w-[860px] border-collapse">
        <thead className="sticky top-0 bg-surface"><tr>
          <th className="th">Name</th><th className="th">Email</th>{showCompany && <th className="th">Company</th>}<th className="th w-44">Role</th><th className="th">Groups</th><th className="th w-24 text-right">Projects</th><th className="th w-28">Status</th><th className="th w-10" />
        </tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className={clsx("hover:bg-surface-2", !u.is_active && "opacity-60")}>
              <td className="td"><span className="flex items-center gap-2"><Avatar user={u} size="sm" online={isOnline(u)} /><span><span className="font-medium">{u.full_name}</span>{u.two_factor_enabled && <ShieldCheck className="ml-1 inline size-3.5 text-success" aria-label="Two-factor on" />}{u.title && <span className="ml-1.5 text-xs text-subtle">{u.title}</span>}</span></span></td>
              <td className="td text-muted">{u.email}</td>
              {showCompany && <td className="td">{u.company_name}</td>}
              <td className="td"><RoleLabel user={u} /></td>
              <td className="td">
                <span className="flex flex-wrap gap-1">
                  {(u.group_ids || []).map((id) => groupName[id] && (
                    <span key={id} className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-1.5 py-px text-[11px]">
                      <span className="size-1.5 rounded-full" style={{ background: groupName[id].color || "#64748b" }} />{groupName[id].name}
                    </span>
                  ))}
                </span>
              </td>
              <td className="td text-right tabular-nums">{u.project_count ?? "—"}</td>
              <td className="td text-xs">{u.is_active ? (isOnline(u) ? <span className="text-success">Online</span> : <span className="text-muted">{u.last_seen_at ? `Seen ${agoText(u.last_seen_at)}` : "Active"}</span>) : <span className="text-danger">Deactivated</span>}</td>
              <td className="td">
                {u.id !== me.id && (
                  <Popover align="right" trigger={({ toggle }) => <IconButton label={`Actions for ${u.full_name}`} onClick={toggle}><EllipsisVertical className="size-4" /></IconButton>}>
                    {(close) => (<>
                      <MenuItem icon={<UserCog />} onClick={() => { close(); setRoleFor(u); }}>Change role…</MenuItem>
                      <MenuItem icon={<FolderKey />} onClick={() => { close(); setProjectsFor(u); }}>Project access…</MenuItem>
                      <MenuItem icon={<KeyRound />} onClick={() => { close(); reset(u); }}>Reset password</MenuItem>
                      {u.two_factor_enabled && <MenuItem icon={<ShieldOff />} onClick={() => { close(); reset2fa(u); }}>Reset two-factor</MenuItem>}
                      {u.is_active
                        ? <MenuItem icon={<UserMinus />} danger onClick={() => { close(); update(u, { is_active: false }, `${u.full_name} deactivated`); }}>Deactivate</MenuItem>
                        : <MenuItem icon={<UserCheck />} onClick={() => { close(); update(u, { is_active: true }, `${u.full_name} reactivated`); }}>Reactivate</MenuItem>}
                    </>)}
                  </Popover>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {invitation && <InvitationNotice invitation={invitation} onClose={() => setInvitation(null)} />}
      {roleFor && <ChangeRoleModal user={roleFor} companyId={companyId} onClose={() => setRoleFor(null)} onSaved={() => { setRoleFor(null); onChanged(); }} />}
      {projectsFor && <ProjectAccessModal user={projectsFor} onClose={() => setProjectsFor(null)} onSaved={() => { setProjectsFor(null); onChanged(); }} />}
    </>
  );
}

function ChangeRoleModal({ user, companyId, onClose, onSaved }: { user: UserRow; companyId?: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { data } = useRoles(companyId || user.company_id);
  const roles = data?.roles || [];
  const [value, setValue] = useState(roleValue(user));
  const [saving, setSaving] = useState(false);
  const tier = tierOf(value, roles);
  const becomingExternal = (tier === "client" || tier === "guest") && !user.is_external;
  const save = async () => {
    setSaving(true);
    try {
      await api.patch(`/users/${user.id}`, parseRole(value));
      toast.success(`${user.full_name}'s role changed`);
      onSaved();
    } catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  return (
    <Modal title={`Change ${user.full_name}'s role`} onClose={onClose} width="max-w-md"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving} disabled={value === roleValue(user)}>Save</Button></>}>
      <div className="space-y-3">
        <Field label="Role"><select className="input" value={value} onChange={(e) => setValue(e.target.value)}><RoleOptions roles={roles} /></select></Field>
        {becomingExternal && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            As an outsider, {user.full_name.split(" ")[0]} will only see the projects they&apos;re on, and only the people in those projects. Check their project access after saving.
          </p>
        )}
        <p className="text-xs text-muted">The change applies straight away; they don&apos;t need to sign in again. Edit what each role can do under People → Roles.</p>
      </div>
    </Modal>
  );
}

type AccessProject = { id: string; title: string; color: string; is_member: boolean; is_manager: boolean; archived: boolean };

function ProjectAccessModal({ user, onClose, onSaved }: { user: UserRow; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { data } = useApi<{ projects: AccessProject[] }>(`/users/${user.id}/projects`);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = picked ?? (data?.projects.filter((p) => p.is_member).map((p) => p.id) || []);
  const list = (data?.projects || []).filter((p) => p.title.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setPicked(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const save = async () => {
    setSaving(true);
    try {
      const r = await api.put<{ added: number; removed: number }>(`/users/${user.id}/projects`, { project_ids: selected });
      toast.success(r.added || r.removed ? `Project access updated (${r.added} added, ${r.removed} removed)` : "No changes");
      onSaved();
    } catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  return (
    <Modal title={`Projects for ${user.full_name}`} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving} disabled={!data}>Save</Button></>}>
      <p className="mb-2 text-[13px] text-muted">{user.is_external ? "Outside people see only these projects." : "They see these projects (and any others their role allows)."} Removing someone from a project also removes their task assignments there.</p>
      <input className="input mb-2" placeholder="Search projects…" value={q} onChange={(e) => setQ(e.target.value)} />
      {!data ? <div className="flex justify-center py-6"><Spinner /></div> : (
        <div className="max-h-80 overflow-y-auto rounded-md border border-border p-1">
          {list.map((p) => (
            <label key={p.id} className={clsx("flex items-center gap-2 rounded px-2 py-1.5 text-[13px]", p.is_manager ? "opacity-70" : "cursor-pointer hover:bg-surface-3")}>
              <input type="checkbox" className="accent-[var(--primary)]" checked={selected.includes(p.id)} disabled={p.is_manager} onChange={() => toggle(p.id)} />
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              {p.is_manager && <span className="text-xs text-subtle">Manager</span>}
              {p.archived && <span className="text-xs text-subtle">Archived</span>}
            </label>
          ))}
          {!list.length && <div className="py-4 text-center text-xs text-subtle">No projects</div>}
        </div>
      )}
      <div className="mt-1.5 text-xs text-subtle">{selected.length} selected</div>
    </Modal>
  );
}

export function InviteUserButton({ companyId, onInvited }: { companyId?: string; onInvited: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", title: "", role: "tier:user" });
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const roles = useRoles(companyId).data?.roles || [];
  const projects = useApi<{ projects: { id: string; title: string; color: string }[] }>(open ? `/projects${qs({ view: "all", company_id: companyId })}` : null);
  const tier = tierOf(form.role, roles);
  const external = tier === "client" || tier === "guest";
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (external && !projectIds.length) { toast.error("Choose at least one project for an outside person"); return; }
    setSaving(true);
    try {
      const r = await api.post<{ invitation: Invitation }>("/users", {
        full_name: form.full_name, email: form.email, title: form.title || undefined, company_id: companyId, ...parseRole(form.role), project_ids: projectIds,
      });
      setOpen(false);
      setForm({ full_name: "", email: "", title: "", role: "tier:user" });
      setProjectIds([]);
      setInvitation(r.invitation);
      onInvited();
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><UserPlus className="size-3.5" />Invite people</Button>
      {open && (
        <Modal title="Invite someone" onClose={() => setOpen(false)} footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" form="invite-form" loading={saving}>Send invite</Button></>}>
          <form id="invite-form" onSubmit={submit} className="space-y-3">
            <Field label="Full name"><input className="input" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} autoFocus /></Field>
            <Field label="Email"><input type="email" className="input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Job title (optional)"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Role"><select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><RoleOptions roles={roles} /></select></Field>
            {tier !== "admin" && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted">{external ? "Projects they can see (required)" : "Add to projects (optional)"}</div>
                <div className="max-h-44 overflow-y-auto rounded-md border border-border p-1">
                  {(projects.data?.projects || []).map((p) => (
                    <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-[13px] hover:bg-surface-3">
                      <input type="checkbox" className="accent-[var(--primary)]" checked={projectIds.includes(p.id)}
                        onChange={() => setProjectIds((x) => (x.includes(p.id) ? x.filter((y) => y !== p.id) : [...x, p.id]))} />
                      <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
                      <span className="truncate">{p.title}</span>
                    </label>
                  ))}
                  {projects.data && !projects.data.projects.length && <div className="py-3 text-center text-xs text-subtle">No projects yet</div>}
                  {!projects.data && <div className="flex justify-center py-3"><Spinner /></div>}
                </div>
                {external && <p className="mt-1 text-xs text-muted">Outside people only ever see these projects and the people in them.</p>}
              </div>
            )}
          </form>
        </Modal>
      )}
      {invitation && <InvitationNotice invitation={invitation} onClose={() => setInvitation(null)} />}
    </>
  );
}
