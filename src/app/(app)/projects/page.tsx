"use client";
import clsx from "clsx";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Archive, ArchiveRestore, ChevronDown, ChevronRight, FileUp, Filter, Folder, LayoutTemplate, Plus, Search, Star, Trash2, X } from "lucide-react";
import { api, qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { shortDate, STATUS_LABEL } from "@/lib/format";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar, AvatarStack } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { EmptyState, ErrorState, PageLoader, RecencyTag, StatusBadge } from "@/components/ui/misc";
import ProjectFormModal from "@/components/projects/ProjectFormModal";
import { ImportModal } from "@/components/ImportModal";
import type { Company, ProjectListItem, UserLite } from "@/lib/types";

const VIEWS = { all: "All projects", assigned: "Assigned to me", starred: "Starred projects", archived: "Archived projects" } as const;
type View = keyof typeof VIEWS;

export default function ProjectsPage() {
  const { canManage, isOwner, can, isExternal } = useAuth();
  const canCreate = can("projects.create");
  const toast = useToast();
  const router = useRouter();
  const [view, setView] = useState<View>(canManage ? "all" : "assigned");
  const [filters, setFilters] = useState({ status: "", category: "", company_id: "", manager_id: "" });
  const [q, setQ] = useState("");
  const { data, error, loading, reload, setData } = useApi<{ projects: ProjectListItem[] }>(`/projects${qs({ view, ...filters })}`);
  const companies = useApi<{ companies: Company[] }>(isOwner ? "/companies" : null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [roster, setRoster] = useState<ProjectListItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const projects = useMemo(() => (data?.projects || []).filter((p) => p.title.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const groups = useMemo(() => {
    const g: Record<string, ProjectListItem[]> = {};
    for (const p of projects) (g[isOwner && !filters.company_id ? `${p.company_name} · ${p.category}` : p.category] ||= []).push(p);
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b));
  }, [projects, isOwner, filters.company_id]);
  const managers = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of data?.projects || []) if (p.manager_id) m.set(p.manager_id, p.manager_name || "");
    return [...m.entries()];
  }, [data]);
  const categories = useMemo(() => [...new Set((data?.projects || []).map((p) => p.category))].sort(), [data]);
  const activeFilters = Object.values(filters).filter(Boolean).length;

  const star = async (p: ProjectListItem) => {
    setData((d) => d && { projects: d.projects.map((x) => (x.id === p.id ? { ...x, starred: !p.starred } : x)) });
    try { await (p.starred ? api.del(`/projects/${p.id}/star`) : api.post(`/projects/${p.id}/star`)); if (view === "starred") reload(); } catch (e) { toast.error(e); reload(); }
  };

  const bulk = async (action: string, status?: string) => {
    try {
      const { updated } = await api.post<{ updated: number }>("/projects/bulk", { ids: selected, action, status });
      toast.success(`${updated} project${updated === 1 ? "" : "s"} updated`);
      setSelected([]);
      setConfirmDelete(false);
      reload();
    } catch (e) { toast.error(e); }
  };

  const toggleAll = (ids: string[]) => {
    const all = ids.every((id) => selected.includes(id));
    setSelected((s) => (all ? s.filter((x) => !ids.includes(x)) : [...new Set([...s, ...ids])]));
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4 max-md:gap-1 max-md:px-2">
        <Folder className="size-4 text-muted max-md:hidden" />
        <span className="text-muted max-md:hidden">Projects</span>
        <ChevronRight className="size-3.5 text-subtle max-md:hidden" />
        <Popover trigger={({ toggle }) => (
          <button onClick={toggle} className="flex shrink-0 items-center gap-1 rounded px-1.5 py-1 font-medium hover:bg-surface-3">{VIEWS[view]}<ChevronDown className="size-3.5" /></button>
        )}>
          {(close) => (Object.keys(VIEWS) as View[]).map((v) => (
            <MenuItem key={v} active={v === view} onClick={() => { setView(v); setSelected([]); close(); }}>{VIEWS[v]}</MenuItem>
          ))}
        </Popover>
        <div className="ml-auto flex min-w-0 items-center gap-2 max-md:gap-1">
          <div className="relative min-w-0 max-md:flex-1">
            <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
            <input className="input h-7 w-52 pl-7 max-md:w-full" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Popover align="right" className="w-64 space-y-2.5 p-3" trigger={({ toggle }) => (
            <button onClick={toggle} className={clsx("relative flex size-7 items-center justify-center rounded-md hover:bg-surface-3", activeFilters && "text-primary")} aria-label="Filters">
              <Filter className="size-4" />
              {!!activeFilters && <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] text-white">{activeFilters}</span>}
            </button>
          )}>
            {isOwner && (
              <div><span className="label">Company</span>
                <select className="input" value={filters.company_id} onChange={(e) => setFilters({ ...filters, company_id: e.target.value })}>
                  <option value="">All companies</option>{companies.data?.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></div>
            )}
            <div><span className="label">Status</span>
              <select className="input" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
                <option value="">Any status</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></div>
            <div><span className="label">Category</span>
              <select className="input" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
                <option value="">Any category</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select></div>
            <div><span className="label">Manager</span>
              <select className="input" value={filters.manager_id} onChange={(e) => setFilters({ ...filters, manager_id: e.target.value })}>
                <option value="">Anyone</option>{managers.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
              </select></div>
            {!!activeFilters && <button className="text-xs text-primary hover:underline" onClick={() => setFilters({ status: "", category: "", company_id: "", manager_id: "" })}>Clear filters</button>}
          </Popover>
          {!isExternal && <Link href="/templates" className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-surface-3" aria-label="Templates"><LayoutTemplate className="size-3.5" /><span className="max-lg:hidden">Templates</span></Link>}
          {canCreate && <Button size="sm" variant="outline" onClick={() => setImporting(true)} aria-label="Import projects from CSV"><FileUp className="size-3.5" /><span className="max-lg:hidden">Import</span></Button>}
          {canCreate && <Button size="sm" onClick={() => setCreating(true)} aria-label="New project"><Plus className="size-3.5" /><span className="max-sm:hidden">New project</span></Button>}
        </div>
      </header>

      {selected.length > 0 && canManage && (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-primary-soft px-4 text-[13px] max-md:px-2">
          <span className="font-medium">{selected.length}<span className="max-sm:hidden"> selected</span></span>
          <div className="ml-3 flex items-center gap-1 max-md:ml-1">
            {view === "archived"
              ? <Button size="sm" variant="outline" onClick={() => bulk("unarchive")}><ArchiveRestore className="size-3.5" />Restore</Button>
              : <Button size="sm" variant="outline" onClick={() => bulk("archive")}><Archive className="size-3.5" />Archive</Button>}
            <Popover trigger={({ toggle }) => <Button size="sm" variant="outline" onClick={toggle}><span className="max-sm:hidden">Change </span>status<ChevronDown className="size-3" /></Button>}>
              {(close) => Object.entries(STATUS_LABEL).map(([k, v]) => <MenuItem key={k} onClick={() => { close(); bulk("status", k); }}>{v}</MenuItem>)}
            </Popover>
            <Button size="sm" variant="outline" className="text-danger" onClick={() => setConfirmDelete(true)} aria-label="Delete"><Trash2 className="size-3.5" /><span className="max-sm:hidden">Delete</span></Button>
          </div>
          <button className="ml-auto text-muted hover:text-text" onClick={() => setSelected([])} aria-label="Clear selection"><X className="size-4" /></button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !projects.length ? (
          <EmptyState icon={<Folder />} title={q || activeFilters ? "No projects match" : view === "assigned" ? "You're not assigned to any projects yet" : "No projects here"}
            body={canCreate && view === "all" && !q ? "Create a project and assign your team to get started." : undefined}
            action={canCreate && view === "all" && !q && <Button onClick={() => setCreating(true)}><Plus className="size-4" />New project</Button>} />
        ) : (
          <table className="w-full min-w-[900px] border-collapse max-md:min-w-0">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr>
                <th className="th w-10 text-center">
                  {canManage && <input type="checkbox" aria-label="Select all" className="accent-[var(--primary)]" checked={projects.length > 0 && projects.every((p) => selected.includes(p.id))} onChange={() => toggleAll(projects.map((p) => p.id))} />}
                </th>
                <th className="th w-8" />
                <th className="th">Title</th>
                <th className="th w-28 text-center max-md:hidden">Start</th>
                <th className="th w-28 text-center max-md:hidden">End</th>
                <th className="th w-32 text-center max-md:hidden">Status</th>
                <th className="th w-24 text-center max-md:hidden">Manager</th>
                <th className="th w-36 text-center max-md:hidden">Assignees</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(([cat, list]) => (
                <GroupRows key={cat} cat={cat} list={list} collapsed={!!collapsed[cat]} onCollapse={() => setCollapsed((c) => ({ ...c, [cat]: !c[cat] }))}
                  selected={selected} canSelect={canManage} onSelect={(id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
                  onSelectGroup={() => toggleAll(list.map((p) => p.id))} onStar={star} onRoster={setRoster} onOpen={(p) => router.push(`/projects/${p.id}/tasks`)} />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {importing && (
        <ImportModal title="Import projects from CSV" endpoint="/projects/import"
          columns={["Title", "Description", "Category", "Start date", "End date", "Status", "Manager", "Members", "Estimated hours", "Tasklists", ...(isOwner ? ["Company"] : [])]}
          sample={["Website redesign", "New marketing site", "End to End", "2026-01-05", "2026-03-31", "Active", "manager@example.com", "a@example.com; b@example.com", "240", "Design; Build; QA", ...(isOwner ? ["Northwind"] : [])]}
          help={<>
            Only <b>Title</b> is required. Manager and Members are emails or full names of people in the company (members separated by semicolons).
            Status is Active, On hold, Under review or Closed. <b>Tasklists</b> (separated by semicolons) are created in each project; without it a “To-Do” list is added.
            {isOwner && <> As the platform owner, add a <b>Company</b> column with the company&apos;s name.</>} Import tasks into a project from its Tasks page.
          </>}
          describe={(r) => [r.company, r.category, r.start_date && `${r.start_date} → ${r.end_date || "…"}`, r.members ? `${r.members} member${r.members === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ")}
          onClose={() => setImporting(false)} onImported={() => reload()} />
      )}
      {creating && <ProjectFormModal onClose={() => setCreating(false)} onSaved={(p) => { setCreating(false); router.push(`/projects/${p.id}/tasks`); }} />}
      {roster && (
        <Modal title={`${roster.title} · Team (${roster.members.length})`} onClose={() => setRoster(null)} width="max-w-sm">
          <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
            {roster.members.map((m: UserLite) => (
              <li key={m.id} className="flex items-center gap-2.5 rounded px-1 py-1.5">
                <Avatar user={m} size="md" />
                <div><div className="font-medium">{m.full_name}</div>{m.title && <div className="text-xs text-muted">{m.title}</div>}</div>
                {m.id === roster.manager_id && <span className="ml-auto rounded bg-primary-soft px-1.5 text-[11px] text-primary">Manager</span>}
              </li>
            ))}
          </ul>
        </Modal>
      )}
      {confirmDelete && (
        <ConfirmDialog title={`Delete ${selected.length} project${selected.length > 1 ? "s" : ""}?`} body="The projects and everything in them move to the trash, where admins can restore them for 30 days. Archive instead if you just want them out of the way."
          onClose={() => setConfirmDelete(false)} onConfirm={() => bulk("delete")} />
      )}
    </div>
  );
}

function GroupRows({
  cat, list, collapsed, onCollapse, selected, canSelect, onSelect, onSelectGroup, onStar, onRoster, onOpen,
}: {
  cat: string; list: ProjectListItem[]; collapsed: boolean; onCollapse: () => void; selected: string[]; canSelect: boolean;
  onSelect: (id: string) => void; onSelectGroup: () => void; onStar: (p: ProjectListItem) => void; onRoster: (p: ProjectListItem) => void; onOpen: (p: ProjectListItem) => void;
}) {
  return (
    <>
      <tr className="bg-surface-2">
        <td className="h-8 border-b border-border text-center">
          {canSelect && <input type="checkbox" aria-label={`Select ${cat}`} className="accent-[var(--primary)]" checked={list.every((p) => selected.includes(p.id))} onChange={onSelectGroup} />}
        </td>
        <td colSpan={7} className="h-8 border-b border-border">
          <button onClick={onCollapse} className="flex items-center gap-1 text-[13px] font-semibold">
            {collapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}{cat}
            <span className="ml-1 font-normal text-muted">({list.length})</span>
          </button>
        </td>
      </tr>
      {!collapsed && list.map((p) => (
        <tr key={p.id} className={clsx("group cursor-pointer hover:bg-surface-2", selected.includes(p.id) && "bg-primary-soft/50")} onClick={() => onOpen(p)}>
          <td className="td text-center" onClick={(e) => e.stopPropagation()}>
            {canSelect && <input type="checkbox" aria-label={`Select ${p.title}`} className="accent-[var(--primary)]" checked={selected.includes(p.id)} onChange={() => onSelect(p.id)} />}
          </td>
          <td className="td text-center" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => onStar(p)} aria-label={p.starred ? "Unstar" : "Star"}><Star className={clsx("size-4", p.starred ? "fill-amber-400 text-amber-400" : "text-subtle hover:text-amber-400")} /></button>
          </td>
          <td className="td">
            <Link href={`/projects/${p.id}/tasks`} className="font-medium hover:text-primary" onClick={(e) => e.stopPropagation()}>{p.title}</Link>
            <RecencyTag iso={p.last_activity_at} />
            <div className="mb-1.5 mt-1 flex flex-wrap items-center gap-2 text-xs text-muted md:hidden">
              <StatusBadge status={p.status} />{p.end_date && <span>Due {shortDate(p.end_date)}</span>}
              {p.members.length > 0 && <span className="ml-auto" onClick={(e) => e.stopPropagation()}><AvatarStack users={p.members} max={3} size="xs" onClick={() => onRoster(p)} /></span>}
            </div>
          </td>
          <td className="td text-center text-xs max-md:hidden">{shortDate(p.start_date)}</td>
          <td className="td text-center text-xs max-md:hidden">{shortDate(p.end_date)}</td>
          <td className="td text-center max-md:hidden"><StatusBadge status={p.status} /></td>
          <td className="td max-md:hidden"><div className="flex justify-center">{p.manager_id ? <Avatar user={{ full_name: p.manager_name || "", avatar_color: p.manager_color }} size="sm" /> : <span className="text-subtle">—</span>}</div></td>
          <td className="td max-md:hidden" onClick={(e) => e.stopPropagation()}><div className="flex justify-center"><AvatarStack users={p.members} max={3} onClick={() => onRoster(p)} /></div></td>
        </tr>
      ))}
    </>
  );
}
