"use client";
import clsx from "clsx";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { CalendarDays, ChartColumn, ChevronDown, ClipboardList, Clock, Copy, Eye, FolderOpen, GanttChart, LayoutDashboard, LayoutTemplate, ListChecks, Mail, MessageSquareText, MoreHorizontal, NotebookPen, Pencil, Plus, RefreshCw, Settings2, Star, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsMobile } from "@/lib/useIsMobile";
import { useProjectRoom, useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { ProjectContext } from "@/components/projects/ProjectContext";
import ProjectFormModal from "@/components/projects/ProjectFormModal";
import StagesModal from "@/components/projects/StagesModal";
import { ErrorState, PageLoader } from "@/components/ui/misc";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { Button, IconButton } from "@/components/ui/Button";
import type { CustomField, ProjectDetail, Stage, Tasklist } from "@/lib/types";
import { useUndoDelete } from "@/components/trash/undo";
import { SaveTemplateModal } from "@/components/templates/Templates";

type Resp = { project: ProjectDetail; stages: Stage[]; tasklists: Tasklist[]; custom_fields: CustomField[] };

function ProjectLayoutInner({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload, setData } = useApi<Resp>(`/projects/${id}`);
  useProjectRoom(id);
  useSocketEvent<{ projectId: string }>("project:updated", (e) => e.projectId === id && reload());
  useSocketEvent<{ projectId: string }>("task:changed", (e) => e.projectId === id && reload());

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoader />;
  return (
    <ProjectContext.Provider value={{ ...data, reload }}>
      <div className="flex h-full flex-col md:flex-row">
        <ProjectNav data={data} reload={reload} onStar={(starred) => setData({ ...data, project: { ...data.project, starred } })} />
        <div className="min-w-0 flex-1 overflow-hidden bg-surface">{children}</div>
      </div>
    </ProjectContext.Provider>
  );
}

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoader />}><ProjectLayoutInner>{children}</ProjectLayoutInner></Suspense>;
}

function ProjectNav({ data, reload, onStar }: { data: Resp; reload: () => Promise<void>; onStar: (s: boolean) => void }) {
  const { project, tasklists } = data;
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const undo = useUndoDelete();
  const { canManage, can } = useAuth();
  const projects = useApi<{ projects: { id: string; title: string; color: string | null }[] }>("/projects?view=all");
  const [editing, setEditing] = useState(false);
  const [stagesOpen, setStagesOpen] = useState(false);
  const [newList, setNewList] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Tasklist | null>(null);
  const [deleting, setDeleting] = useState<Tasklist | null>(null);
  const [emailIn, setEmailIn] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const base = `/projects/${project.id}`;
  const mobile = useIsMobile();
  const activeList = params.get("list");
  const inTasks = path.startsWith(`${base}/tasks`);

  const star = async () => {
    onStar(!project.starred);
    try { await (project.starred ? api.del(`${base}/star`) : api.post(`${base}/star`)); } catch (e) { toast.error(e); onStar(project.starred); }
  };
  const createList = async () => {
    if (!newList?.trim()) return setNewList(null);
    try {
      const { tasklist } = await api.post<{ tasklist: Tasklist }>(`${base}/tasklists`, { name: newList.trim() });
      setNewList(null);
      await reload();
      router.push(`${base}/tasks?list=${tasklist.id}`);
    } catch (e) { toast.error(e); }
  };
  const doRename = async (name: string) => {
    if (!renaming) return;
    try { await api.patch(`/projects/tasklists/${renaming.id}`, { name }); setRenaming(null); reload(); } catch (e) { toast.error(e); }
  };
  const doDelete = async () => {
    if (!deleting) return;
    try {
      const r = await api.del<{ trash_id?: string }>(`/projects/tasklists/${deleting.id}`);
      undo(`Tasklist "${deleting.name}"`, r.trash_id, reload);
      setDeleting(null); reload(); router.push(`${base}/tasks`);
    } catch (e) { toast.error(e); }
  };

  const link = (href: string, icon: React.ReactNode, label: string) => {
    const active = path.startsWith(href);
    return (
      <Link href={href} className={clsx("flex h-8 items-center gap-2 rounded-md px-2.5 text-[13px] [&>svg]:size-4", active ? "bg-primary-soft font-medium text-primary" : "text-text hover:bg-surface-3")}>
        {icon}{label}
      </Link>
    );
  };

  const tabs: [string, React.ReactNode, string][] = [
    [`${base}/tasks`, <ListChecks key="t" />, "Tasks"], [`${base}/discussions`, <MessageSquareText key="d" />, "Discussions"], [`${base}/gantt`, <GanttChart key="g" />, "Gantt"],
    [`${base}/calendar`, <CalendarDays key="c" />, "Calendar"], [`${base}/notes`, <NotebookPen key="n" />, "Notes"], [`${base}/files`, <FolderOpen key="f" />, "Files"],
    [`${base}/proofs`, <Eye key="pr" />, "Proofing"], [`${base}/forms`, <ClipboardList key="fo" />, "Forms"],
    [`${base}/time`, <Clock key="ti" />, "Time"], [`${base}/overview`, <LayoutDashboard key="o" />, "Overview"], [`${base}/report`, <ChartColumn key="r" />, "Report"],
  ];
  const switcher = (cls: string) => (
    <Popover className="max-h-80 w-64 overflow-y-auto" trigger={({ toggle }) => (
      <button onClick={toggle} className={clsx("flex min-w-0 flex-1 items-center gap-1 rounded px-1 py-1 text-left font-semibold hover:bg-surface-3", cls)}>
        <span className="truncate">{project.title}</span><ChevronDown className="size-3.5 shrink-0" />
      </button>
    )}>
      {(close) => projects.data?.projects.map((p) => (
        <MenuItem key={p.id} active={p.id === project.id} onClick={() => { close(); router.push(`/projects/${p.id}/tasks`); }}
          icon={<span className="size-2.5 rounded-sm" style={{ background: p.color || "#6366f1" }} />}>{p.title}</MenuItem>
      ))}
    </Popover>
  );
  const starBtn = (
    <button onClick={star} aria-label={project.starred ? "Unstar project" : "Star project"} className="rounded p-1 hover:bg-surface-3">
      <Star className={clsx("size-4", project.starred ? "fill-amber-400 text-amber-400" : "text-subtle")} />
    </button>
  );

  return (
    <>
    <MobileProjectBar tabs={tabs} path={path} starBtn={starBtn} switcher={switcher("text-[15px]")}
      tasklists={inTasks ? tasklists : []} activeList={activeList} base={base}
      menu={project.can_manage ? (close) => (<>
        <MenuItem icon={<Pencil />} onClick={() => { close(); setEditing(true); }}>Edit project & team</MenuItem>
        <MenuItem icon={<Settings2 />} onClick={() => { close(); setStagesOpen(true); }}>Workflow stages</MenuItem>
        <MenuItem icon={<LayoutTemplate />} onClick={() => { close(); setSavingTemplate(true); }}>Save as template…</MenuItem>
        <MenuItem icon={<Plus />} onClick={() => { close(); setNewList(""); }}>New tasklist</MenuItem>
        {can("tasks.create") && <MenuItem icon={<Mail />} onClick={() => { close(); setEmailIn(true); }}>Email tasks in</MenuItem>}
        <MenuItem icon={<Trash2 />} onClick={() => { close(); router.push(`/trash?project=${project.id}`); }}>Trash</MenuItem>
      </>) : (close) => (<>
        {can("tasks.create") && <MenuItem icon={<Mail />} onClick={() => { close(); setEmailIn(true); }}>Email tasks in</MenuItem>}
        <MenuItem icon={<Trash2 />} onClick={() => { close(); router.push(`/trash?project=${project.id}`); }}>Trash</MenuItem>
      </>)} />
    <aside className="hidden w-56 shrink-0 flex-col border-r border-border bg-surface-2 md:flex">
      <div className="flex items-center gap-1 px-2 pb-2 pt-3">
        {starBtn}
        {switcher("")}
      </div>
      {project.company_name && canManage && <div className="-mt-1 truncate px-4 pb-2 text-xs text-subtle">{project.company_name}</div>}

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2" aria-label="Project">
        <div>
          <div className="flex items-center">
            <Link href={`${base}/tasks`} className={clsx("flex h-8 flex-1 items-center gap-2 rounded-md px-2.5 text-[13px]", inTasks && !activeList ? "bg-primary-soft font-medium text-primary" : inTasks ? "font-medium text-primary" : "hover:bg-surface-3")}>
              <ListChecks className="size-4" />Tasks
            </Link>
            {project.can_manage && <IconButton label="Add tasklist" onClick={() => setNewList("")}><Plus className="size-3.5" /></IconButton>}
          </div>
          <ul className="ml-4 border-l border-border pl-2">
            {tasklists.map((l) => (
              <li key={l.id} className="group flex items-center">
                <Link href={`${base}/tasks?list=${l.id}`} className={clsx("flex h-7 min-w-0 flex-1 items-center gap-2 rounded px-2 text-[13px]", activeList === l.id && inTasks ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-3 hover:text-text")}>
                  <span className="truncate">{l.name}</span>
                  <span className="ml-auto text-[11px] tabular-nums text-subtle">{l.done_count}/{l.task_count}</span>
                </Link>
                {project.can_manage && (
                  <Popover align="right" trigger={({ toggle }) => (
                    <button onClick={toggle} className="rounded p-0.5 text-subtle opacity-0 hover:bg-surface-3 group-hover:opacity-100" aria-label={`${l.name} options`}><Settings2 className="size-3" /></button>
                  )}>
                    {(close) => (<>
                      <MenuItem icon={<Pencil />} onClick={() => { close(); setRenaming(l); }}>Rename</MenuItem>
                      <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setDeleting(l); }}>Delete</MenuItem>
                    </>)}
                  </Popover>
                )}
              </li>
            ))}
            {newList !== null && (
              <li className="py-1">
                <input autoFocus className="input h-7" placeholder="Tasklist name" value={newList} onChange={(e) => setNewList(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") createList(); if (e.key === "Escape") setNewList(null); }} onBlur={createList} />
              </li>
            )}
          </ul>
        </div>
        {link(`${base}/discussions`, <MessageSquareText />, "Discussions")}
        {link(`${base}/gantt`, <GanttChart />, "Gantt")}
        {link(`${base}/calendar`, <CalendarDays />, "Calendar")}
        {link(`${base}/notes`, <NotebookPen />, "Notes")}
        {link(`${base}/files`, <FolderOpen />, "Files")}
        {link(`${base}/proofs`, <Eye />, "Proofing")}
        {link(`${base}/forms`, <ClipboardList />, "Forms")}
        {link(`${base}/time`, <Clock />, "Time")}
        <div className="my-2 h-px bg-border" />
        {link(`${base}/overview`, <LayoutDashboard />, "Overview")}
        {link(`${base}/report`, <ChartColumn />, "Report")}
      </nav>

      <div className="space-y-0.5 border-t border-border p-2">
        {can("tasks.create") && <button onClick={() => setEmailIn(true)} className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-[13px] text-muted hover:bg-surface-3 hover:text-text"><Mail className="size-4" />Email tasks in</button>}
        <Link href={`/trash?project=${project.id}`} className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-[13px] text-muted hover:bg-surface-3 hover:text-text"><Trash2 className="size-4" />Trash</Link>
      </div>
      {project.can_manage && (
        <div className="space-y-0.5 border-t border-border p-2">
          <button onClick={() => setEditing(true)} className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-[13px] text-muted hover:bg-surface-3 hover:text-text"><Pencil className="size-4" />Edit project & team</button>
          <button onClick={() => setStagesOpen(true)} className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-[13px] text-muted hover:bg-surface-3 hover:text-text"><Settings2 className="size-4" />Workflow stages</button>
          <button onClick={() => setSavingTemplate(true)} className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-[13px] text-muted hover:bg-surface-3 hover:text-text"><LayoutTemplate className="size-4" />Save as template…</button>
        </div>
      )}

    </aside>
      {mobile && newList !== null && <MobileNewList value={newList} onChange={setNewList} onSubmit={createList} />}
      {editing && <ProjectFormModal project={project} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
      {stagesOpen && <StagesModal projectId={project.id} stages={data.stages} onClose={() => setStagesOpen(false)} onChanged={reload} />}
      {emailIn && <EmailInModal projectId={project.id} onClose={() => setEmailIn(false)} />}
      {savingTemplate && <SaveTemplateModal kind="project" sourceId={project.id} defaultName={project.title} onClose={() => setSavingTemplate(false)} />}
      {renaming && <RenameModal initial={renaming.name} onClose={() => setRenaming(null)} onSave={doRename} />}
      {deleting && <ConfirmDialog title={`Delete "${deleting.name}"?`} body="The tasklist and all its tasks move to the trash. You can restore them for 30 days." onClose={() => setDeleting(null)} onConfirm={doDelete} />}
    </>
  );
}

function MobileProjectBar({ tabs, path, starBtn, switcher, menu, tasklists, activeList, base }: {
  tabs: [string, React.ReactNode, string][]; path: string; starBtn: React.ReactNode; switcher: React.ReactNode;
  menu: ((close: () => void) => React.ReactNode) | null; tasklists: Tasklist[]; activeList: string | null; base: string;
}) {
  const strip = useRef<HTMLDivElement>(null);
  // Keep the active tab visible in the scrolling strip.
  useEffect(() => { strip.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [path]);
  return (
    <div className="shrink-0 border-b border-border bg-surface-2 md:hidden">
      <div className="flex h-11 items-center gap-1 px-2">
        {starBtn}{switcher}
        {menu && <div className="ml-auto"><Popover align="right" trigger={({ toggle }) => <IconButton label="Project options" className="size-9" onClick={toggle}><MoreHorizontal className="size-5" /></IconButton>}>{menu}</Popover></div>}
      </div>
      <nav ref={strip} className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-2" aria-label="Project">
        {tabs.map(([href, icon, label]) => {
          const active = path.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={clsx("flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] [&>svg]:size-3.5", active ? "bg-primary text-white" : "bg-surface text-text ring-1 ring-border")}>
              {icon}{label}
            </Link>
          );
        })}
      </nav>
      {tasklists.length > 0 && (
        <div className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-2">
          <Link href={`${base}/tasks`} className={clsx("flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs", !activeList ? "bg-primary-soft font-medium text-primary" : "text-muted")}>All lists</Link>
          {tasklists.map((l) => (
            <Link key={l.id} href={`${base}/tasks?list=${l.id}`} className={clsx("flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs", activeList === l.id ? "bg-primary-soft font-medium text-primary" : "text-muted")}>
              {l.name}<span className="tabular-nums text-subtle">{l.done_count}/{l.task_count}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** On phones the sidebar's inline "new tasklist" field isn't visible, so ask in a sheet. */
function MobileNewList({ value, onChange, onSubmit }: { value: string; onChange: (v: string | null) => void; onSubmit: () => void }) {
  return (
    <div>
      <Modal title="New tasklist" onClose={() => onChange(null)} width="max-w-sm"
        footer={<><Button variant="ghost" onClick={() => onChange(null)}>Cancel</Button><Button onClick={onSubmit} disabled={!value.trim()}>Create</Button></>}>
        <input autoFocus className="input" placeholder="Tasklist name" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onSubmit()} />
      </Modal>
    </div>
  );
}

function RenameModal({ initial, onClose, onSave }: { initial: string; onClose: () => void; onSave: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <Modal title="Rename tasklist" onClose={onClose} width="max-w-sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => v.trim() && onSave(v.trim())}>Save</Button></>}>
      <input autoFocus className="input" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && v.trim() && onSave(v.trim())} />
    </Modal>
  );
}

/** The project's email-in address: mail sent there becomes a task. */
function EmailInModal({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const toast = useToast();
  const q = useApi<{ enabled: boolean; address: string | null; can_rotate: boolean }>(`/projects/${projectId}/email-in`);
  const copy = async () => {
    if (!q.data?.address) return;
    try { await navigator.clipboard.writeText(q.data.address); toast.success("Address copied"); } catch { toast.error(new Error("Could not copy. Select the address instead.")); }
  };
  const rotate = async () => {
    if (!window.confirm("Make a new address? Mail to the current address will stop creating tasks.")) return;
    try { const r = await api.post<{ address: string }>(`/projects/${projectId}/email-in/rotate`); q.setData((d) => d && { ...d, address: r.address }); toast.success("New address created"); }
    catch (e) { toast.error(e); }
  };
  return (
    <Modal title="Email tasks in" onClose={onClose} width="max-w-lg">
      {!q.data ? <PageLoader /> : !q.data.enabled ? (
        <p className="text-[13px] text-muted">Email-in isn’t set up on this server yet. An administrator needs to connect an inbound email provider (see the README, “Email-in”).</p>
      ) : (
        <div className="space-y-4 text-[13px]">
          <div>
            <span className="label">This project’s address</span>
            <div className="flex items-center gap-1 rounded-md border border-border bg-surface-2 py-1 pl-3 pr-1">
              <span className="min-w-0 flex-1 select-all truncate font-mono text-[12.5px]">{q.data.address}</span>
              <IconButton label="Copy address" onClick={copy}><Copy className="size-4" /></IconButton>
              {q.data.can_rotate && <IconButton label="Make a new address" onClick={rotate}><RefreshCw className="size-4" /></IconButton>}
            </div>
          </div>
          <ul className="list-disc space-y-1.5 pl-5 text-muted">
            <li>Send or forward an email to this address to <b className="text-text">create a task</b>. The subject becomes the title, the message the description, and attachments are added to the task.</li>
            <li><b className="text-text">Reply to notification emails</b> about discussions and tasks to post your reply as a comment, without opening Workhub.</li>
            <li>Only email from the address of a Workhub account on this project is accepted.</li>
          </ul>
        </div>
      )}
    </Modal>
  );
}
