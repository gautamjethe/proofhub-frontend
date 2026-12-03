"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChartColumn, Download, FileSpreadsheet } from "lucide-react";
import { qs } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { addDaysISO, BILLING_LABEL, formatMinutes, shortDate, todayISO } from "@/lib/format";
import { downloadCsv } from "@/lib/csv";
import { useAuth } from "@/components/providers/AuthProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/misc";
import { BarList, DailyBars } from "@/components/charts/Charts";
import type { Company, UserRow } from "@/lib/types";

type Report = {
  range: { from: string; to: string };
  scope: "own" | "company" | "platform";
  totals: { total_minutes: number; billable_minutes: number; users: number; projects: number; entries: number };
  by_user: { id: string; full_name: string; avatar_color: string | null; company_name: string; minutes: number; projects: number; days: number }[];
  by_project: { id: string; title: string; color: string | null; company_name: string; minutes: number; users: number }[];
  by_company: { id: string; name: string; minutes: number }[];
  by_day: { date: string; minutes: number }[];
  entries: { id: string; log_date: string; duration_minutes: number; description: string | null; billing_status: string; full_name: string; avatar_color: string | null; project_title: string; project_id: string; task_title: string | null }[];
};

const PRESETS: [string, () => { from: string; to: string }][] = [
  ["Last 7 days", () => ({ from: addDaysISO(todayISO(), -6), to: todayISO() })],
  ["This month", () => ({ from: `${todayISO().slice(0, 8)}01`, to: todayISO() })],
  ["Last 30 days", () => ({ from: addDaysISO(todayISO(), -29), to: todayISO() })],
  ["Last 90 days", () => ({ from: addDaysISO(todayISO(), -89), to: todayISO() })],
];

function Reports() {
  const { isOwner, canManage } = useAuth();
  const params = useSearchParams();
  const [range, setRange] = useState(PRESETS[2][1]());
  const [f, setF] = useState({ company_id: params.get("company_id") || "", project_id: "", user_id: "", billing_status: "" });
  const { data, error, loading, reload } = useApi<Report>(`/reports/time${qs({ ...range, ...f })}`);
  const companies = useApi<{ companies: Company[] }>(isOwner ? "/companies" : null);
  const users = useApi<{ users: UserRow[] }>(canManage ? `/users${qs({ company_id: f.company_id })}` : null);
  const projects = useApi<{ projects: { id: string; title: string }[] }>(`/projects${qs({ view: "all", company_id: f.company_id })}`);

  const exportCsv = () => data && downloadCsv(`time-report-${range.from}-to-${range.to}.csv`, [
    ["Date", "Person", "Project", "Task", "Hours", "Status", "Description"],
    ...data.entries.map((e) => [e.log_date, e.full_name, e.project_title, e.task_title || "", (e.duration_minutes / 60).toFixed(2), BILLING_LABEL[e.billing_status], e.description || ""]),
  ]);

  return (
    <div className="flex h-full flex-col max-md:overflow-y-auto">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-2 max-md:px-2">
        <ChartColumn className="size-4 text-muted" /><h1 className="mr-2 font-semibold">Time reports</h1>
        <div className="flex rounded-md bg-surface-3 p-0.5 max-md:no-scrollbar max-md:w-full max-md:overflow-x-auto [&>button]:shrink-0">
          {PRESETS.map(([label, fn]) => {
            const r = fn();
            const active = r.from === range.from && r.to === range.to;
            return <button key={label} onClick={() => setRange(r)} className={`h-6 rounded px-2 text-xs ${active ? "bg-surface font-medium shadow-sm" : "text-muted"}`}>{label}</button>;
          })}
        </div>
        <input type="date" className="input h-7 w-36 max-md:w-[calc(50%-0.875rem)]" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} aria-label="From" />
        <span className="text-subtle">–</span>
        <input type="date" className="input h-7 w-36 max-md:w-[calc(50%-0.875rem)]" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} aria-label="To" />
        <div className="ml-auto flex flex-wrap items-center gap-2 max-md:ml-0 max-md:grid max-md:w-full max-md:grid-cols-2 max-md:[&>select]:w-full">
          {isOwner && (
            <select className="input h-7 w-40" value={f.company_id} onChange={(e) => setF({ ...f, company_id: e.target.value, project_id: "", user_id: "" })} aria-label="Company">
              <option value="">All companies</option>{companies.data?.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <select className="input h-7 w-40" value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })} aria-label="Project">
            <option value="">All projects</option>{projects.data?.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          {canManage && (
            <select className="input h-7 w-40" value={f.user_id} onChange={(e) => setF({ ...f, user_id: e.target.value })} aria-label="Person">
              <option value="">Everyone</option>{users.data?.users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          )}
          <select className="input h-7 w-32" value={f.billing_status} onChange={(e) => setF({ ...f, billing_status: e.target.value })} aria-label="Billing">
            <option value="">Any status</option>{Object.entries(BILLING_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <Button size="sm" variant="outline" onClick={exportCsv} disabled={!data?.entries.length}><Download className="size-3.5" />CSV</Button>
          <a href={`/api/reports/time/export.xlsx${qs({ ...range, ...f })}`} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-text hover:bg-surface-2 print:hidden"><FileSpreadsheet className="size-3.5" />Excel</a>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto bg-bg max-md:flex-none max-md:overflow-visible">
        {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : data && (
          <div className="space-y-4 p-4 max-md:space-y-3 max-md:p-3">
            {data.scope === "own" && <p className="rounded-md bg-primary-soft px-3 py-2 text-[13px] text-primary">Showing your own logged time. Admins see time for the whole company.</p>}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {[
                ["Total logged", formatMinutes(data.totals.total_minutes)],
                ["Billable", formatMinutes(data.totals.billable_minutes)],
                ["Avg per day", formatMinutes(Math.round(data.totals.total_minutes / Math.max(1, data.by_day.length)))],
                ["People", data.totals.users],
                ["Projects", data.totals.projects],
              ].map(([l, v]) => <div key={l as string} className="card p-3"><div className="text-xs text-muted">{l}</div><div className="text-xl font-semibold tabular-nums">{v}</div></div>)}
            </div>
            <section className="card p-4"><h3 className="mb-2 font-semibold">Hours per day</h3><DailyBars data={data.by_day} /></section>
            {!data.totals.entries ? <EmptyState title="No time logged in this period" /> : (
              <>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {data.scope !== "own" && (
                    <section className="card p-4">
                      <h3 className="mb-3 font-semibold">By person</h3>
                      <BarList format={(m) => formatMinutes(m)} rows={data.by_user.map((u) => ({
                        key: u.id, value: u.minutes, sub: `${u.days}d · ${u.projects} proj${data.scope === "platform" ? ` · ${u.company_name}` : ""}`,
                        label: <button onClick={() => setF({ ...f, user_id: u.id })} className="flex items-center gap-1.5 hover:text-primary"><Avatar user={u} size="xs" />{u.full_name}</button>,
                      }))} />
                    </section>
                  )}
                  <section className="card p-4">
                    <h3 className="mb-3 font-semibold">By project</h3>
                    <BarList format={(m) => formatMinutes(m)} rows={data.by_project.map((p) => ({
                      key: p.id, value: p.minutes, swatch: p.color || undefined, sub: data.scope === "platform" ? p.company_name : `${p.users} people`,
                      label: <Link href={`/projects/${p.id}/time`} className="hover:text-primary">{p.title}</Link>,
                    }))} />
                  </section>
                  {data.scope === "platform" && (
                    <section className="card p-4">
                      <h3 className="mb-3 font-semibold">By company</h3>
                      <BarList format={(m) => formatMinutes(m)} rows={data.by_company.map((c) => ({ key: c.id, value: c.minutes, label: <button onClick={() => setF({ ...f, company_id: c.id })} className="hover:text-primary">{c.name}</button> }))} />
                    </section>
                  )}
                </div>
                <section className="card overflow-hidden">
                  <h3 className="border-b border-border px-4 py-3 font-semibold">Entries {data.entries.length >= 500 && <span className="text-xs font-normal text-muted">(latest 500; export for the full period)</span>}</h3>
                  <div className="max-h-[480px] overflow-auto">
                    <table className="w-full min-w-[760px] border-collapse max-md:min-w-0">
                      <thead className="sticky top-0 bg-surface"><tr><th className="th w-24">Date</th><th className="th w-44 max-md:w-auto">Person</th><th className="th w-44 max-md:w-auto">Project</th><th className="th max-md:hidden">Description</th><th className="th w-20 text-right">Time</th></tr></thead>
                      <tbody>
                        {data.entries.map((e) => (
                          <tr key={e.id} className="align-top">
                            <td className="td py-2 text-xs">{shortDate(e.log_date)}</td>
                            <td className="td py-2"><span className="flex items-center gap-1.5"><Avatar user={e} size="xs" />{e.full_name}</span></td>
                            <td className="td py-2">{e.project_title}{e.task_title && <div className="text-xs text-subtle">{e.task_title}</div>}</td>
                            <td className="td py-2 text-muted max-md:hidden"><span className="line-clamp-2">{e.description || "—"}</span></td>
                            <td className="td py-2 text-right font-medium tabular-nums">{formatMinutes(e.duration_minutes)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReportsPage() { return <Suspense><Reports /></Suspense>; }
