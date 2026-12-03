"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Archive, Ban, Building2, ChartColumn, ChevronRight, CirclePlay } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { formatMinutes, shortDate } from "@/lib/format";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { ErrorState, PageLoader, StatusBadge, Tabs } from "@/components/ui/misc";
import { InviteUserButton, UsersTable } from "@/components/UsersTable";
import type { Company, UserRow } from "@/lib/types";

type Resp = { company: Company; users: UserRow[]; projects: { id: string; title: string; category: string; status: string; start_date: string | null; end_date: string | null; logged_minutes: number; member_count: number }[] };

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data, error, reload } = useApi<Resp>(`/companies/${id}`);
  const [tab, setTab] = useState<"projects" | "people">("projects");
  const [confirm, setConfirm] = useState<"suspended" | "archived" | null>(null);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoader />;
  const c = data.company;
  const setStatus = async (status: string) => {
    try { await api.patch(`/companies/${c.id}`, { status }); toast.success(`Company ${status === "active" ? "activated" : status}`); setConfirm(null); reload(); } catch (e) { toast.error(e); }
  };
  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4 max-md:h-auto max-md:flex-wrap max-md:px-2 max-md:py-2">
        <Building2 className="size-4 text-muted max-md:hidden" />
        <Link href="/companies" className="text-muted hover:text-text">Companies</Link><ChevronRight className="size-3.5 text-subtle" />
        <h1 className="truncate font-semibold">{c.name}</h1><StatusBadge status={c.status} />
        <div className="ml-auto flex flex-wrap items-center gap-2 max-md:ml-0 max-md:w-full">
          <Link href={`/reports?company_id=${c.id}`}><Button size="sm" variant="outline"><ChartColumn className="size-3.5" /><span className="max-sm:hidden">Time </span>report</Button></Link>
          {c.status !== "active" && <Button size="sm" variant="outline" onClick={() => setStatus("active")}><CirclePlay className="size-3.5" />Activate</Button>}
          {c.status === "active" && <Button size="sm" variant="outline" onClick={() => setConfirm("suspended")}><Ban className="size-3.5" />Suspend</Button>}
          {c.status !== "archived" && <Button size="sm" variant="outline" onClick={() => setConfirm("archived")}><Archive className="size-3.5" />Archive</Button>}
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2 text-[13px] text-muted max-md:px-2">
        <span className="min-w-0 truncate">Admin email: <b className="text-text">{c.admin_email}</b></span>
        <span>Onboarded {shortDate(c.created_at)}</span>
        <Tabs className="ml-auto max-md:ml-0" value={tab} onChange={setTab} tabs={[{ value: "projects", label: `Projects (${data.projects.length})` }, { value: "people", label: `People (${data.users.length})` }]} />
        {tab === "people" && c.status === "active" && <InviteUserButton companyId={c.id} onInvited={reload} />}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {tab === "people" ? <UsersTable users={data.users.map((u) => ({ ...u, company_id: c.id }))} onChanged={reload} /> : (
          <table className="w-full min-w-[760px] border-collapse">
            <thead className="sticky top-0 bg-surface"><tr><th className="th">Project</th><th className="th w-32">Category</th><th className="th w-28">Status</th><th className="th w-24">Start</th><th className="th w-24">End</th><th className="th w-24 text-right">Members</th><th className="th w-32 text-right">Time logged</th></tr></thead>
            <tbody>
              {data.projects.map((p) => (
                <tr key={p.id} className="hover:bg-surface-2">
                  <td className="td"><Link href={`/projects/${p.id}/report`} className="font-medium hover:text-primary">{p.title}</Link></td>
                  <td className="td text-muted">{p.category}</td>
                  <td className="td"><StatusBadge status={p.status} /></td>
                  <td className="td text-xs">{shortDate(p.start_date)}</td>
                  <td className="td text-xs">{shortDate(p.end_date)}</td>
                  <td className="td text-right tabular-nums">{p.member_count}</td>
                  <td className="td text-right tabular-nums">{formatMinutes(p.logged_minutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {confirm && (
        <ConfirmDialog title={`${confirm === "suspended" ? "Suspend" : "Archive"} ${c.name}?`} confirmLabel={confirm === "suspended" ? "Suspend" : "Archive"}
          body={<>Everyone at {c.name} will be signed out and blocked from signing in until you reactivate the company. Data is kept.</>}
          onClose={() => setConfirm(null)} onConfirm={() => setStatus(confirm)} />
      )}
    </div>
  );
}
