"use client";
import { useState } from "react";
import { Pencil, Plus, Trash2, UsersRound } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Field, PageLoader } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import type { UserGroup, UserRow } from "@/lib/types";

const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

/** People → Groups: teams of people that can be picked all at once (project members, assignees, reviewers…). */
export function GroupsPanel({ users, companyId }: { users: UserRow[]; companyId?: string }) {
  const toast = useToast();
  const qs = companyId ? `?company_id=${companyId}` : "";
  const { data, error, reload } = useApi<{ groups: UserGroup[] }>(`/groups${qs}`);
  const [editing, setEditing] = useState<UserGroup | "new" | null>(null);
  const [deleting, setDeleting] = useState<UserGroup | null>(null);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoader />;

  const remove = async () => {
    if (!deleting) return;
    try { await api.del(`/groups/${deleting.id}${qs}`); toast.success(`Group "${deleting.name}" deleted`); setDeleting(null); reload(); } catch (e) { toast.error(e); }
  };

  return (
    <div className="h-full overflow-y-auto p-6 max-md:p-3">
      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex items-center gap-3">
          <p className="flex-1 text-[13px] text-muted">Groups let you pick a whole team at once when adding people to a project, assigning a task or choosing reviewers and approvers.</p>
          <Button size="sm" onClick={() => setEditing("new")}><Plus className="size-3.5" />New group</Button>
        </div>
        {data.groups.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {data.groups.map((g) => (
              <div key={g.id} className="rounded-lg border border-border bg-surface p-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: g.color || "#64748b" }}><UsersRound className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{g.name}</div>
                    <div className="text-xs text-muted">{g.members.length} {g.members.length === 1 ? "person" : "people"}{g.description ? ` · ${g.description}` : ""}</div>
                  </div>
                  <IconButton label={`Edit ${g.name}`} onClick={() => setEditing(g)}><Pencil className="size-4" /></IconButton>
                  <IconButton label={`Delete ${g.name}`} onClick={() => setDeleting(g)}><Trash2 className="size-4" /></IconButton>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {g.members.slice(0, 14).map((m) => <Avatar key={m.id} user={m} size="sm" />)}
                  {g.members.length > 14 && <span className="text-xs text-subtle">+{g.members.length - 14}</span>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<UsersRound />} title="No groups yet" body="Create groups such as Design, Developers or Account managers." action={<Button onClick={() => setEditing("new")}><Plus className="size-4" />New group</Button>} />
        )}
      </div>
      {editing && <GroupModal group={editing === "new" ? null : editing} users={users} qs={qs} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {deleting && <ConfirmDialog title={`Delete "${deleting.name}"?`} body="The people in it aren't affected." confirmLabel="Delete group" onClose={() => setDeleting(null)} onConfirm={remove} />}
    </div>
  );
}

function GroupModal({ group, users, qs, onClose, onSaved }: { group: UserGroup | null; users: UserRow[]; qs: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(group?.name || "");
  const [description, setDescription] = useState(group?.description || "");
  const [color, setColor] = useState(group?.color || COLORS[0]);
  const [members, setMembers] = useState<string[]>(group?.members.map((m) => m.id) || []);
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { name: name.trim(), description: description.trim() || null, color, member_ids: members };
      if (group) await api.patch(`/groups/${group.id}${qs}`, body); else await api.post(`/groups${qs}`, body);
      toast.success(group ? "Group saved" : `Group "${name.trim()}" created`);
      onSaved();
    } catch (err) { toast.error(err); } finally { setSaving(false); }
  };
  return (
    <Modal title={group ? `Edit ${group.name}` : "New group"} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="group-form" loading={saving} disabled={!name.trim()}>{group ? "Save" : "Create group"}</Button></>}>
      <form id="group-form" onSubmit={submit} className="space-y-3">
        <Field label="Name"><input className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="e.g. Design" /></Field>
        <Field label="Description (optional)"><input className="input" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <div>
          <div className="mb-1 text-xs font-medium text-muted">Colour</div>
          <div className="flex gap-1.5">
            {COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} aria-label={`Colour ${c}`} aria-pressed={color === c}
                className="size-6 rounded-full ring-offset-2 ring-offset-surface" style={{ background: c, boxShadow: color === c ? `0 0 0 2px ${c}` : undefined }} />
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-muted">Members</div>
          <UserPicker users={users.filter((u) => u.is_active)} value={members} onChange={setMembers} max={220} groups={false} />
        </div>
      </form>
    </Modal>
  );
}
