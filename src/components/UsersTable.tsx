"use client";
import clsx from "clsx";
import { useState } from "react";
import { EllipsisVertical, KeyRound, ShieldCheck, ShieldOff, UserMinus, UserPlus, UserCheck } from "lucide-react";
import { api } from "@/lib/api";
import { relTime, ROLE_LABEL } from "@/lib/format";
import { useUser } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useRealtime } from "@/components/providers/RealtimeProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { Field } from "@/components/ui/misc";
import { InvitationNotice } from "./InvitationNotice";
import type { Invitation, UserRow } from "@/lib/types";

export function UsersTable({ users, onChanged, showCompany }: { users: UserRow[]; onChanged: () => void; showCompany?: boolean }) {
  const { online, presenceReady } = useRealtime();
  const isOnline = (u: UserRow) => (presenceReady ? online.has(u.id) : !!u.online);
  const me = useUser();
  const toast = useToast();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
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
      <table className="w-full min-w-[760px] border-collapse">
        <thead className="sticky top-0 bg-surface"><tr>
          <th className="th">Name</th><th className="th">Email</th>{showCompany && <th className="th">Company</th>}<th className="th w-36">Role</th><th className="th w-24 text-right">Projects</th><th className="th w-28">Status</th><th className="th w-10" />
        </tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className={clsx("hover:bg-surface-2", !u.is_active && "opacity-60")}>
              <td className="td"><span className="flex items-center gap-2"><Avatar user={u} size="sm" online={isOnline(u)} /><span><span className="font-medium">{u.full_name}</span>{u.two_factor_enabled && <ShieldCheck className="ml-1 inline size-3.5 text-success" aria-label="Two-factor on" />}{u.title && <span className="ml-1.5 text-xs text-subtle">{u.title}</span>}</span></span></td>
              <td className="td text-muted">{u.email}</td>
              {showCompany && <td className="td">{u.company_name}</td>}
              <td className="td">{u.role === "admin" ? <span className="inline-flex items-center gap-1 text-primary"><ShieldCheck className="size-3.5" />{ROLE_LABEL.admin}</span> : ROLE_LABEL[u.role]}</td>
              <td className="td text-right tabular-nums">{u.project_count ?? "—"}</td>
              <td className="td text-xs">{u.is_active ? (isOnline(u) ? <span className="text-success">Online</span> : <span className="text-muted">{u.last_seen_at ? `Seen ${relTime(u.last_seen_at)} ago` : "Active"}</span>) : <span className="text-danger">Deactivated</span>}</td>
              <td className="td">
                {u.id !== me.id && (
                  <Popover align="right" trigger={({ toggle }) => <IconButton label={`Actions for ${u.full_name}`} onClick={toggle}><EllipsisVertical className="size-4" /></IconButton>}>
                    {(close) => (<>
                      {u.role === "user"
                        ? <MenuItem icon={<ShieldCheck />} onClick={() => { close(); update(u, { role: "admin" }, `${u.full_name} is now an admin`); }}>Make company admin</MenuItem>
                        : <MenuItem icon={<UserMinus />} onClick={() => { close(); update(u, { role: "user" }, `${u.full_name} is now a member`); }}>Change to member</MenuItem>}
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
    </>
  );
}

export function InviteUserButton({ companyId, onInvited }: { companyId?: string; onInvited: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", title: "", role: "user" as "user" | "admin" });
  const [saving, setSaving] = useState(false);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.post<{ invitation: Invitation }>("/users", { ...form, title: form.title || undefined, company_id: companyId });
      setOpen(false);
      setForm({ full_name: "", email: "", title: "", role: "user" });
      setInvitation(r.invitation);
      onInvited();
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><UserPlus className="size-3.5" />Invite people</Button>
      {open && (
        <Modal title="Invite a teammate" onClose={() => setOpen(false)} footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" form="invite-form" loading={saving}>Send invite</Button></>}>
          <form id="invite-form" onSubmit={submit} className="space-y-3">
            <Field label="Full name"><input className="input" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} autoFocus /></Field>
            <Field label="Work email"><input type="email" className="input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Job title (optional)"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Role">
              <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as "user" | "admin" })}>
                <option value="user">Member – sees assigned projects only</option>
                <option value="admin">Company admin – manages people & projects</option>
              </select>
            </Field>
          </form>
        </Modal>
      )}
      {invitation && <InvitationNotice invitation={invitation} onClose={() => setInvitation(null)} />}
    </>
  );
}
