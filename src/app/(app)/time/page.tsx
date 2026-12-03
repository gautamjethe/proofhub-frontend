"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Clock, Pencil, Plus, Trash2 } from "lucide-react";
import { api, qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { addDaysISO, dayHeading, formatMinutes, todayISO } from "@/lib/format";
import { useToast } from "@/components/providers/ToastProvider";
import { useUI } from "@/components/providers/UIProvider";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/misc";
import { DailyBars } from "@/components/charts/Charts";
import type { TimeLog } from "@/lib/types";

export default function MyTimePage() {
  const toast = useToast();
  const { openAddTime, version } = useUI();
  const [range, setRange] = useState({ from: addDaysISO(todayISO(), -29), to: todayISO() });
  const { data, error, loading, reload } = useApi<{ logs: TimeLog[] }>(`/time/me${qs(range)}`);
  const [deleting, setDeleting] = useState<TimeLog | null>(null);
  useEffect(() => { if (version) reload(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const { days, total, chart } = useMemo(() => {
    const days: [string, TimeLog[]][] = [];
    let total = 0;
    const perDay: Record<string, number> = {};
    for (const l of data?.logs || []) {
      total += l.duration_minutes;
      perDay[l.log_date] = (perDay[l.log_date] || 0) + l.duration_minutes;
      const last = days[days.length - 1];
      if (last?.[0] === l.log_date) last[1].push(l); else days.push([l.log_date, [l]]);
    }
    const chart = [];
    for (let d = range.from; d <= range.to && chart.length < 400; d = addDaysISO(d, 1)) chart.push({ date: d, minutes: perDay[d] || 0 });
    return { days, total, chart };
  }, [data, range]);

  const remove = async () => {
    if (!deleting) return;
    try { await api.del(`/time/${deleting.id}`); toast.success("Deleted"); setDeleting(null); reload(); } catch (e) { toast.error(e); }
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4 max-md:h-auto max-md:flex-wrap max-md:px-2 max-md:py-2">
        <Clock className="size-4 text-muted max-md:hidden" /><h1 className="font-semibold">My logged time</h1>
        <span className="ml-2 rounded bg-surface-3 px-2 py-0.5 text-xs font-semibold">{formatMinutes(total)}</span>
        <div className="ml-auto flex items-center gap-2 max-md:ml-0 max-md:w-full">
          <input type="date" className="input h-7 w-36 max-md:min-w-0 max-md:flex-1" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} aria-label="From" />
          <span className="text-subtle">–</span>
          <input type="date" className="input h-7 w-36 max-md:min-w-0 max-md:flex-1" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} aria-label="To" />
          <Button size="sm" onClick={() => openAddTime({ onSaved: reload })}><Plus className="size-3.5" /><span className="max-sm:hidden">Add time</span></Button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : (
          <div className="mx-auto max-w-5xl space-y-4 p-4 max-md:space-y-3 max-md:p-3">
            <section className="card p-4"><h3 className="mb-2 font-semibold">Hours per day</h3><DailyBars data={chart} height={180} /></section>
            {!days.length ? <EmptyState icon={<Clock />} title="No time logged in this range" /> : days.map(([d, logs]) => (
              <section key={d} className="card overflow-hidden">
                <header className="flex items-center bg-surface-2 px-3 py-2 text-[13px] font-semibold">{dayHeading(d)}<span className="ml-auto">{formatMinutes(logs.reduce((s, l) => s + l.duration_minutes, 0))}</span></header>
                <ul className="divide-y divide-border">
                  {logs.map((l) => (
                    <li key={l.id} className="group flex items-start gap-3 px-3 py-2.5">
                      <span className="mt-1 size-2.5 shrink-0 rounded-sm" style={{ background: l.project_color || "#6366f1" }} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px]"><Link href={`/projects/${l.project_id}/time`} className="font-medium hover:text-primary">{l.project_title}</Link>{l.task_title && <span className="text-muted"> · {l.task_title}</span>}</div>
                        {l.description && <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-[13px] text-muted">{l.description}</p>}
                      </div>
                      <span className="font-semibold tabular-nums">{formatMinutes(l.duration_minutes)}</span>
                      <div className="flex opacity-0 group-hover:opacity-100">
                        <IconButton label="Edit" onClick={() => openAddTime({ edit: l, onSaved: reload })}><Pencil className="size-3.5" /></IconButton>
                        <IconButton label="Delete" onClick={() => setDeleting(l)}><Trash2 className="size-3.5" /></IconButton>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
      {deleting && <ConfirmDialog title="Delete time entry?" body={`${formatMinutes(deleting.duration_minutes)} on ${deleting.project_title}`} onClose={() => setDeleting(null)} onConfirm={remove} />}
    </div>
  );
}
