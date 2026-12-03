"use client";
import { useEffect, useState } from "react";
import { Activity as ActivityIcon } from "lucide-react";
import { api } from "@/lib/api";
import { dayHeading } from "@/lib/format";
import { useAuth } from "@/components/providers/AuthProvider";
import { ActivityItem } from "@/components/ActivityItem";
import { Button } from "@/components/ui/Button";
import { EmptyState, PageLoader } from "@/components/ui/misc";
import type { Activity } from "@/lib/types";

export default function ActivityPage() {
  const { canManage, isOwner } = useAuth();
  const [items, setItems] = useState<Activity[] | null>(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const load = async (before?: string) => {
    setLoading(true);
    try {
      const { activity } = await api.get<{ activity: Activity[] }>(`/activity?limit=50${before ? `&before=${encodeURIComponent(before)}` : ""}`);
      setItems((c) => (before && c ? [...c, ...activity] : activity));
      setMore(activity.length === 50);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const groups: [string, Activity[]][] = [];
  for (const a of items || []) {
    const d = new Date(a.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const last = groups[groups.length - 1];
    if (last?.[0] === key) last[1].push(a); else groups.push([key, [a]]);
  }
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-4">
        <ActivityIcon className="size-4 text-muted" />
        <h1 className="font-semibold">{isOwner ? "Platform activity" : canManage ? "Company activity" : "My activities"}</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!items ? <PageLoader /> : !items.length ? <EmptyState icon={<ActivityIcon />} title="No activity yet" /> : (
          <div className="mx-auto max-w-3xl p-4 max-md:p-3">
            {groups.map(([day, list]) => (
              <section key={day} className="mb-5">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{dayHeading(day)}</h3>
                <ul className="card divide-y divide-border">{list.map((a) => <ActivityItem key={a.id} a={a} showProject />)}</ul>
              </section>
            ))}
            {more && <div className="text-center"><Button variant="outline" loading={loading} onClick={() => load(items[items.length - 1].created_at)}>Load older</Button></div>}
          </div>
        )}
      </div>
    </div>
  );
}
