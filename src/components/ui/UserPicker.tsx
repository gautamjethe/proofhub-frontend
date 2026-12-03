"use client";
import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar } from "./Avatar";
import type { UserLite } from "@/lib/types";

/** Multi-select list of people with search. */
export function UserPicker({ users, value, onChange, max = 260 }: { users: UserLite[]; value: string[]; onChange: (ids: string[]) => void; max?: number }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => users.filter((u) => u.full_name.toLowerCase().includes(q.toLowerCase())), [users, q]);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center gap-2 border-b border-border px-2">
        <Search className="size-3.5 text-subtle" />
        <input className="h-8 flex-1 bg-transparent text-[13px] outline-none" placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="text-xs text-subtle">{value.length} selected</span>
      </div>
      <div className="overflow-y-auto p-1" style={{ maxHeight: max }}>
        {filtered.map((u) => (
          <button type="button" key={u.id} onClick={() => toggle(u.id)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-surface-3">
            <Avatar user={u} size="sm" />
            <span className="flex-1 truncate">{u.full_name}{u.title && <span className="ml-1.5 text-xs text-subtle">{u.title}</span>}</span>
            {value.includes(u.id) && <Check className="size-4 text-primary" />}
          </button>
        ))}
        {!filtered.length && <div className="px-2 py-3 text-center text-xs text-subtle">No people found</div>}
      </div>
    </div>
  );
}
