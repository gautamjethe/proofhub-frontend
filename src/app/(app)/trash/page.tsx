"use client";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays, ClipboardList, EllipsisVertical, Eye, FileText, Flag, Folder, ListChecks, ListTree, Lock, MessagesSquare, NotebookPen,
  RotateCcw, Search, Trash2,
} from "lucide-react";
import { api, qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { agoText } from "@/lib/format";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/misc";
import { TRASH_LABEL, trashLink } from "@/components/trash/undo";
import type { TrashItem, TrashType } from "@/lib/types";

const ICON: Record<TrashType, React.ReactNode> = {
  project: <Folder />, tasklist: <ListTree />, task: <ListChecks />, discussion: <MessagesSquare />, note: <NotebookPen />,
  file: <FileText />, proof: <Eye />, form: <ClipboardList />, milestone: <Flag />, event: <CalendarDays />,
};

function daysLeft(iso: string) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
}

function Trash() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const projectFilter = params.get("project") || "";
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [purging, setPurging] = useState<TrashItem | null>(null);
  const [emptying, setEmptying] = useState(false);
  const { data, error, loading, reload } = useApi<{ items: TrashItem[]; retention_days: number; can_empty: boolean }>(`/trash${qs({ project_id: projectFilter })}`);

  const items = useMemo(() => (data?.items || []).filter((i) =>
    (!type || i.entity_type === type) && `${i.title} ${i.project_title || ""}`.toLowerCase().includes(q.toLowerCase())), [data, type, q]);
  const types = useMemo(() => [...new Set((data?.items || []).map((i) => i.entity_type))], [data]);
  const projectName = data?.items.find((i) => i.project_id === projectFilter)?.project_title;

  const restore = async (item: TrashItem) => {
    setBusy(item.id);
    try {
      await api.post(`/trash/${item.id}/restore`);
      const link = trashLink(item);
      toast.success(`Restored "${item.title}"`, link ? { label: "Open", onClick: () => router.push(link) } : undefined);
      reload();
    } catch (e) { toast.error(e); } finally { setBusy(null); }
  };
  const purge = async () => {
    if (!purging) return;
    try { await api.del(`/trash/${purging.id}`); toast.success(`"${purging.title}" deleted permanently`); setPurging(null); reload(); } catch (e) { toast.error(e); }
  };
  const empty = async () => {
    try {
      const r = await api.post<{ removed: number }>("/trash/empty", projectFilter ? { project_id: projectFilter } : {});
      toast.success(`${r.removed} item${r.removed === 1 ? "" : "s"} deleted permanently`);
      setEmptying(false);
      reload();
    } catch (e) { toast.error(e); }
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4 max-md:h-auto max-md:flex-wrap max-md:gap-2 max-md:px-2 max-md:py-2">
        <Trash2 className="size-4 text-muted max-md:hidden" />
        <h1 className="font-semibold">Trash</h1>
        {projectFilter && (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-xs">
            {projectName || "This project"}
            <button className="text-subtle hover:text-text" onClick={() => router.replace("/trash")} aria-label="Show all projects">×</button>
          </span>
        )}
        <span className="text-xs text-muted max-md:hidden">Deleted items are kept for {data?.retention_days ?? 30} days</span>
        <div className="ml-auto flex items-center gap-2 max-md:ml-0 max-md:w-full">
          {types.length > 1 && (
            <select className="input h-7 w-auto" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
              <option value="">All types</option>
              {types.map((t) => <option key={t} value={t}>{TRASH_LABEL[t]}s</option>)}
            </select>
          )}
          <div className="relative min-w-0 max-md:flex-1"><Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" /><input className="input h-7 w-52 pl-7 max-md:w-full" placeholder="Search the trash…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {data?.can_empty && !!data.items.length && <Button size="sm" variant="outline" className="text-danger" onClick={() => setEmptying(true)}>Empty trash</Button>}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !items.length ? (
          <EmptyState icon={<Trash2 />} title={data?.items.length ? "Nothing matches" : "The trash is empty"}
            body={data?.items.length ? undefined : "Deleted projects, tasks, discussions, notes, files and more stay here for 30 days, so you can restore them."} />
        ) : (
          <ul className="mx-auto max-w-4xl divide-y divide-border px-4 py-2 max-md:px-2">
            {items.map((i) => {
              const left = daysLeft(i.purge_at);
              return (
                <li key={i.id} className="flex items-center gap-3 py-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-muted [&>svg]:size-4">{ICON[i.entity_type]}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{i.title}</span>
                      {i.is_private && <Lock className="size-3 shrink-0 text-subtle" aria-label="Private" />}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                      <span>{TRASH_LABEL[i.entity_type]}</span>
                      {i.project_title && <><span>·</span><span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: i.project_color || "#94a3b8" }} />{i.project_title}</span></>}
                      {i.entity_type === "project" && i.item_count > 1 && <><span>·</span><span>{i.item_count} records inside</span></>}
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">{i.deleted_by && <Avatar user={i.deleted_by} size="xs" />}Deleted {agoText(i.deleted_at)}{i.deleted_by ? ` by ${i.deleted_by.full_name}` : ""}</span>
                    </div>
                  </div>
                  <span className={left <= 3 ? "text-xs text-danger" : "text-xs text-subtle"} title={`Deleted permanently on ${new Date(i.purge_at).toLocaleDateString()}`}>
                    {left === 0 ? "Today" : `${left} day${left === 1 ? "" : "s"} left`}
                  </span>
                  <Button size="sm" variant="outline" loading={busy === i.id} onClick={() => restore(i)}><RotateCcw className="size-3.5" />Restore</Button>
                  {i.can_purge ? (
                    <Popover align="right" trigger={({ toggle }) => <IconButton label={`More for ${i.title}`} onClick={toggle}><EllipsisVertical className="size-4" /></IconButton>}>
                      {(close) => <MenuItem icon={<Trash2 />} danger onClick={() => { close(); setPurging(i); }}>Delete permanently</MenuItem>}
                    </Popover>
                  ) : <span className="w-8" />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {purging && (
        <ConfirmDialog title="Delete permanently?" confirmLabel="Delete permanently" onClose={() => setPurging(null)} onConfirm={purge}
          body={<>&ldquo;{purging.title}&rdquo;{purging.entity_type === "project" ? " and everything in it, including items deleted from it," : ""} will be gone for good. This can&apos;t be undone.</>} />
      )}
      {emptying && (
        <ConfirmDialog title="Empty the trash?" confirmLabel="Empty trash" onClose={() => setEmptying(false)} onConfirm={empty}
          body={`Everything in the trash${projectFilter ? " for this project" : ""} will be deleted permanently, for everyone. This can't be undone.`} />
      )}
    </div>
  );
}

export default function TrashPage() {
  return <Suspense fallback={<PageLoader />}><Trash /></Suspense>;
}
