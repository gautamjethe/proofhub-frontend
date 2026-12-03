"use client";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleCheck, Folder, ListChecks, Search } from "lucide-react";
import { api } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { useUI } from "@/components/providers/UIProvider";

type Results = {
  projects: { id: string; title: string; color: string | null }[];
  people: { id: string; full_name: string; email: string; avatar_color: string | null; title: string | null }[];
  tasks: { id: string; title: string; project_id: string; project_title: string; project_color: string | null; completed_at: string | null }[];
};
type Item = { key: string; section: string; label: string; sub?: string; icon: React.ReactNode; run: () => void };

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { openTask } = useUI();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Results>({ projects: [], people: [], tasks: [] });
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQ(""); setIdx(0);
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      api.get<Results>(`/search?q=${encodeURIComponent(q)}`).then((r) => { setRes(r); setIdx(0); }).catch(() => {});
    }, q ? 150 : 0);
    return () => clearTimeout(t);
  }, [q, open]);

  if (!open) return null;

  const items: Item[] = [
    ...res.projects.map((p) => ({
      key: `p${p.id}`, section: q ? "Projects" : "Recent projects", label: p.title,
      icon: <span className="flex size-5 items-center justify-center rounded" style={{ background: p.color || "#6366f1" }}><Folder className="size-3 text-white" /></span>,
      run: () => router.push(`/projects/${p.id}/tasks`),
    })),
    ...res.people.map((u) => ({
      key: `u${u.id}`, section: "People", label: u.full_name, sub: u.title || u.email,
      icon: <Avatar user={u} size="xs" />, run: () => router.push(`/chat?user=${u.id}`),
    })),
    ...res.tasks.map((t) => ({
      key: `t${t.id}`, section: "Tasks", label: t.title, sub: t.project_title,
      icon: t.completed_at ? <CircleCheck className="size-4 text-green-600" /> : <ListChecks className="size-4 text-muted" />,
      run: () => { router.push(`/projects/${t.project_id}/tasks`); openTask(t.id); },
    })),
  ];
  const choose = (i: Item) => { onClose(); i.run(); };

  let lastSection = "";
  return createPortal(
    <div className="anim-fade fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[12vh] max-md:p-2 max-md:pt-[max(0.5rem,env(safe-area-inset-top))]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="anim-pop w-full max-w-xl overflow-hidden rounded-xl bg-surface shadow-2xl" role="dialog" aria-label="Jump to">
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search className="size-4 text-subtle" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
              if (e.key === "Enter" && items[idx]) choose(items[idx]);
            }}
            placeholder="Jump to a project, person or task…"
            className="h-12 flex-1 bg-transparent text-[14px] outline-none"
          />
          <kbd className="rounded border border-border px-1.5 text-[10px] text-subtle">ESC</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-1.5">
          {items.map((it, i) => {
            const header = it.section !== lastSection ? it.section : null;
            lastSection = it.section;
            return (
              <div key={it.key}>
                {header && <div className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-subtle">{header}</div>}
                <button
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => choose(it)}
                  className={clsx("flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left", i === idx && "bg-primary-soft")}
                >
                  {it.icon}
                  <span className="truncate">{it.label}</span>
                  {it.sub && <span className="ml-auto truncate text-xs text-subtle">{it.sub}</span>}
                </button>
              </div>
            );
          })}
          {!items.length && <div className="px-3 py-8 text-center text-[13px] text-subtle">{q ? "No matches" : "Start typing to search"}</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
