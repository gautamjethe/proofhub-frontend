"use client";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, Users } from "lucide-react";
import { qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/components/providers/AuthProvider";
import { EmptyState, ErrorState, PageLoader, Tabs } from "@/components/ui/misc";
import { InviteUserButton, UsersTable } from "@/components/UsersTable";
import { RolesPanel } from "@/components/admin/RolesPanel";
import { GroupsPanel } from "@/components/admin/GroupsPanel";
import type { Company, UserGroup, UserRow } from "@/lib/types";

type Section = "people" | "roles" | "groups";

function People() {
  const { canManage, isOwner, user } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const section = (["people", "roles", "groups"].includes(params.get("tab") || "") ? params.get("tab") : "people") as Section;
  const [companyId, setCompanyId] = useState("");
  const [tab, setTab] = useState<"active" | "inactive">("active");
  const [kind, setKind] = useState<"all" | "team" | "external">("all");
  const [groupId, setGroupId] = useState("");
  const [q, setQ] = useState("");
  const companies = useApi<{ companies: Company[] }>(isOwner ? "/companies" : null);
  const { data, error, loading, reload } = useApi<{ users: UserRow[] }>(canManage ? `/users${qs({ include_inactive: 1, company_id: companyId })}` : null);
  const groups = useApi<{ groups: UserGroup[] }>(canManage && (!isOwner || companyId) ? `/groups${qs({ company_id: companyId })}` : null);
  const users = useMemo(() => (data?.users || []).filter((u) =>
    (tab === "active" ? u.is_active : !u.is_active)
    && (kind === "all" || (kind === "external" ? u.is_external : !u.is_external))
    && (!groupId || u.group_ids?.includes(groupId))
    && `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase())), [data, tab, kind, groupId, q]);
  if (!canManage) return <EmptyState icon={<Users />} title="Only admins can manage people" />;
  const needsCompany = isOwner && !companyId;
  const go = (s: Section) => router.replace(s === "people" ? "/people" : `/people?tab=${s}`);
  const externals = (data?.users || []).filter((u) => u.is_active && u.is_external).length;

  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4 max-md:h-auto max-md:flex-wrap max-md:gap-2 max-md:px-2 max-md:py-2">
        <Users className="size-4 text-muted max-md:hidden" /><h1 className="font-semibold">People</h1>
        {!isOwner && <span className="text-xs text-muted max-md:hidden">{user?.company_name}</span>}
        <Tabs value={section} onChange={go} tabs={[{ value: "people", label: "People" }, { value: "roles", label: "Roles" }, { value: "groups", label: "Groups" }]} />
        <div className="ml-auto flex items-center gap-2 max-md:ml-0 max-md:w-full">
          {isOwner && (
            <select className="input h-7 w-44 max-md:w-32" value={companyId} onChange={(e) => setCompanyId(e.target.value)} aria-label="Company">
              <option value="">All companies</option>{companies.data?.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          {section === "people" && (!isOwner || companyId) && <InviteUserButton companyId={companyId || undefined} onInvited={reload} />}
        </div>
      </header>

      {section === "people" && (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2 max-md:px-2">
            <Tabs value={tab} onChange={setTab} tabs={[{ value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }]} />
            <select className="input h-7 w-auto" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Type of people">
              <option value="all">Everyone</option>
              <option value="team">Team</option>
              <option value="external">Clients and guests{externals ? ` (${externals})` : ""}</option>
            </select>
            {!!groups.data?.groups.length && (
              <select className="input h-7 w-auto" value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Group">
                <option value="">All groups</option>
                {groups.data.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            )}
            <div className="relative ml-auto min-w-0 max-md:ml-0 max-md:flex-1"><Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" /><input className="input h-7 w-52 pl-7 max-md:w-full" placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : users.length
              ? <UsersTable users={users} onChanged={() => { reload(); groups.reload(); }} showCompany={isOwner && !companyId} groups={groups.data?.groups} companyId={companyId || undefined} />
              : <EmptyState icon={<Users />} title={tab === "active" ? "No people match" : "No deactivated people"} />}
          </div>
        </>
      )}
      {section !== "people" && needsCompany && <EmptyState icon={<Users />} title="Choose a company" body="Roles and groups belong to a company." />}
      {section === "roles" && !needsCompany && <div className="min-h-0 flex-1"><RolesPanel companyId={companyId || undefined} /></div>}
      {section === "groups" && !needsCompany && (
        <div className="min-h-0 flex-1"><GroupsPanel users={data?.users || []} companyId={companyId || undefined} /></div>
      )}
    </div>
  );
}

export default function PeoplePage() {
  return <Suspense fallback={<PageLoader />}><People /></Suspense>;
}
