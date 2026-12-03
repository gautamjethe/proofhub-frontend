"use client";
import { useMemo, useState } from "react";
import { Search, Users } from "lucide-react";
import { qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/components/providers/AuthProvider";
import { EmptyState, ErrorState, PageLoader, Tabs } from "@/components/ui/misc";
import { InviteUserButton, UsersTable } from "@/components/UsersTable";
import type { Company, UserRow } from "@/lib/types";

export default function PeoplePage() {
  const { canManage, isOwner, user } = useAuth();
  const [companyId, setCompanyId] = useState("");
  const [tab, setTab] = useState<"active" | "inactive">("active");
  const [q, setQ] = useState("");
  const companies = useApi<{ companies: Company[] }>(isOwner ? "/companies" : null);
  const { data, error, loading, reload } = useApi<{ users: UserRow[] }>(canManage ? `/users${qs({ include_inactive: 1, company_id: companyId })}` : null);
  const users = useMemo(() => (data?.users || []).filter((u) => (tab === "active" ? u.is_active : !u.is_active) && `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase())), [data, tab, q]);
  if (!canManage) return <EmptyState icon={<Users />} title="Only admins can manage people" />;
  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4 max-md:h-auto max-md:flex-wrap max-md:gap-2 max-md:px-2 max-md:py-2">
        <Users className="size-4 text-muted max-md:hidden" /><h1 className="font-semibold">People</h1>
        {!isOwner && <span className="text-xs text-muted max-md:hidden">{user?.company_name}</span>}
        <Tabs value={tab} onChange={setTab} tabs={[{ value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }]} />
        <div className="ml-auto flex items-center gap-2 max-md:ml-0 max-md:w-full">
          <div className="relative min-w-0 max-md:flex-1"><Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" /><input className="input h-7 w-52 pl-7 max-md:w-full" placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {isOwner && (
            <select className="input h-7 w-44 max-md:w-32" value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company">
              <option value="">All companies</option>{companies.data?.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          {(!isOwner || companyId) && <InviteUserButton companyId={companyId || undefined} onInvited={reload} />}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : users.length ? <UsersTable users={users} onChanged={reload} showCompany={isOwner && !companyId} />
          : <EmptyState icon={<Users />} title={tab === "active" ? "No people yet" : "No deactivated people"} />}
      </div>
    </div>
  );
}
