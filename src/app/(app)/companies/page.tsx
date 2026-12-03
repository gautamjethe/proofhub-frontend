"use client";
import Link from "next/link";
import { useState } from "react";
import { Building2, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { formatMinutes, shortDate } from "@/lib/format";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Field, PageLoader, StatusBadge } from "@/components/ui/misc";
import { InvitationNotice } from "@/components/InvitationNotice";
import type { Company, Invitation } from "@/lib/types";

export default function CompaniesPage() {
  const { isOwner } = useAuth();
  const { data, error, loading, reload } = useApi<{ companies: Company[] }>(isOwner ? "/companies" : null);
  const [creating, setCreating] = useState(false);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  if (!isOwner) return <EmptyState icon={<Building2 />} title="Only the platform owner can manage companies" />;
  const totals = (data?.companies || []).reduce((t, c) => ({ users: t.users + (c.user_count || 0), projects: t.projects + (c.project_count || 0), minutes: t.minutes + (c.logged_minutes || 0) }), { users: 0, projects: 0, minutes: 0 });

  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <Building2 className="size-4 text-muted" /><h1 className="font-semibold">Companies</h1>
        <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}><Plus className="size-3.5" />Onboard<span className="max-sm:hidden"> company</span></Button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !data?.companies.length ? (
          <EmptyState icon={<Building2 />} title="No companies yet" body="Onboard a company using its admin's email. They'll receive sign-in details and can invite their team." action={<Button onClick={() => setCreating(true)}><Plus className="size-4" />Onboard company</Button>} />
        ) : (
          <>
            <div className="sticky left-0 grid grid-cols-2 gap-3 p-4 max-md:p-3 md:grid-cols-4">
              {[["Companies", data.companies.length], ["Active users", totals.users], ["Open projects", totals.projects], ["Time logged", formatMinutes(totals.minutes)]].map(([l, v]) => (
                <div key={l as string} className="card p-3"><div className="text-xs text-muted">{l}</div><div className="text-xl font-semibold tabular-nums">{v}</div></div>
              ))}
            </div>
            <table className="w-full min-w-[860px] border-collapse">
              <thead className="sticky top-0 bg-surface"><tr>
                <th className="th">Company</th><th className="th">Admin</th><th className="th w-24 text-right">Users</th><th className="th w-24 text-right">Projects</th><th className="th w-32 text-right">Time logged</th><th className="th w-28">Status</th><th className="th w-28">Onboarded</th>
              </tr></thead>
              <tbody>
                {data.companies.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-2">
                    <td className="td"><Link href={`/companies/${c.id}`} className="font-medium hover:text-primary">{c.name}</Link></td>
                    <td className="td text-muted">{c.admin_name ? `${c.admin_name} · ` : ""}{c.admin_email}</td>
                    <td className="td text-right tabular-nums">{c.user_count}</td>
                    <td className="td text-right tabular-nums">{c.project_count}</td>
                    <td className="td text-right tabular-nums">{formatMinutes(c.logged_minutes)}</td>
                    <td className="td"><StatusBadge status={c.status} /></td>
                    <td className="td text-xs">{shortDate(c.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
      {creating && <OnboardModal onClose={() => setCreating(false)} onDone={(inv) => { setCreating(false); setInvitation(inv); reload(); }} />}
      {invitation && <InvitationNotice invitation={invitation} onClose={() => setInvitation(null)} />}
    </div>
  );
}

function OnboardModal({ onClose, onDone }: { onClose: () => void; onDone: (i: Invitation) => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: "", admin_name: "", admin_email: "" });
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try { const r = await api.post<{ invitation: Invitation }>("/companies", form); toast.success(`${form.name} onboarded`); onDone(r.invitation); }
    catch (err) { toast.error(err); } finally { setSaving(false); }
  };
  return (
    <Modal title="Onboard a company" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="onboard-form" loading={saving}>Onboard & invite admin</Button></>}>
      <form id="onboard-form" onSubmit={submit} className="space-y-3">
        <Field label="Company name"><input className="input" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
        <Field label="Admin's full name"><input className="input" required value={form.admin_name} onChange={(e) => setForm({ ...form, admin_name: e.target.value })} /></Field>
        <Field label="Admin's email" hint="The admin signs in with this email and manages the company's people and projects."><input type="email" className="input" required value={form.admin_email} onChange={(e) => setForm({ ...form, admin_email: e.target.value })} /></Field>
      </form>
    </Modal>
  );
}
