"use client";
import clsx from "clsx";
import { Check, Search, UsersRound } from "lucide-react";
import { useMemo, useState } from "react";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/components/providers/AuthProvider";
import { Avatar } from "./Avatar";
import type { UserGroup, UserLite } from "@/lib/types";

/**
 * Multi-select list of people with search. Groups (teams) appear as chips: clicking one selects everyone in
 * the group who is in the list, clicking it again clears them.
 */
export function UserPicker({ users, value, onChange, max = 260, groups: showGroups = true }: {
  users: UserLite[]; value: string[]; onChange: (ids: string[]) => void; max?: number; groups?: boolean;
}) {
  const { isExternal } = useAuth();
  const [q, setQ] = useState("");
  const groupsApi = useApi<{ groups: UserGroup[] }>(showGroups && !isExternal ? "/groups" : null);
  const filtered = useMemo(() => users.filter((u) => u.full_name.toLowerCase().includes(q.toLowerCase())), [users, q]);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const available = new Set(users.map((u) => u.id));
  const groups = (groupsApi.data?.groups || [])
    .map((g) => ({ ...g, ids: g.members.map((m) => m.id).filter((id) => available.has(id)) }))
    .filter((g) => g.ids.length && g.name.toLowerCase().includes(q.toLowerCase()));
  const toggleGroup = (ids: string[]) => {
    const all = ids.every((id) => value.includes(id));
    onChange(all ? value.filter((id) => !ids.includes(id)) : [...new Set([...value, ...ids])]);
  };
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center gap-2 border-b border-border px-2">
        <Search className="size-3.5 text-subtle" />
        <input className="h-8 flex-1 bg-transparent text-[13px] outline-none" placeholder="Search people or groups…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="text-xs text-subtle">{value.length} selected</span>
      </div>
      {groups.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-border px-2 py-1.5">
          {groups.map((g) => {
            const all = g.ids.every((id) => value.includes(id));
            return (
              <button type="button" key={g.id} onClick={() => toggleGroup(g.ids)} title={all ? `Remove ${g.name}` : `Add everyone in ${g.name}`}
                className={clsx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition",
                  all ? "border-primary bg-primary-soft text-primary" : "border-border text-muted hover:border-primary hover:text-text")}>
                <UsersRound className="size-3" style={g.color ? { color: g.color } : undefined} />{g.name}<span className="text-subtle">{g.ids.length}</span>
                {all && <Check className="size-3" />}
              </button>
            );
          })}
        </div>
      )}
      <div className="overflow-y-auto p-1" style={{ maxHeight: max }}>
        {filtered.map((u) => {
          const role = (u as UserLite & { role?: string }).role;
          return (
            <button type="button" key={u.id} onClick={() => toggle(u.id)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-surface-3">
              <Avatar user={u} size="sm" />
              <span className="flex-1 truncate">{u.full_name}{u.title && <span className="ml-1.5 text-xs text-subtle">{u.title}</span>}</span>
              {(role === "client" || role === "guest") && <ExternalBadge role={role} />}
              {value.includes(u.id) && <Check className="size-4 text-primary" />}
            </button>
          );
        })}
        {!filtered.length && <div className="px-2 py-3 text-center text-xs text-subtle">No people found</div>}
      </div>
    </div>
  );
}

/** Small "Client" / "Guest" tag for outsiders. */
export function ExternalBadge({ role, className }: { role: string; className?: string }) {
  return (
    <span className={clsx("inline-flex shrink-0 items-center rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide",
      role === "client" ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" : "bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300", className)}>
      {role === "client" ? "Client" : "Guest"}
    </span>
  );
}
