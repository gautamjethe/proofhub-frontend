import clsx from "clsx";
import { LoaderCircle } from "lucide-react";
import { STATUS_LABEL, relTime } from "@/lib/format";

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={clsx("size-5 animate-spin text-muted", className)} />;
}

export function PageLoader() {
  return <div className="flex h-60 items-center justify-center"><Spinner /></div>;
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="m-6 rounded-lg border border-red-200 bg-red-50 p-4 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
      {error.message}
      {onRetry && <button onClick={onRetry} className="ml-3 font-medium underline">Retry</button>}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-subtle [&>svg]:size-9 [&>svg]:stroke-[1.5]">{icon}</div>}
      <div className="text-[14px] font-medium">{title}</div>
      {body && <div className="mt-1 max-w-sm text-[13px] text-muted">{body}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  active: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  on_hold: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  under_review: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  closed: "bg-gray-200 text-gray-700 dark:bg-gray-700/60 dark:text-gray-300",
  suspended: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  archived: "bg-gray-200 text-gray-600 dark:bg-gray-700/60 dark:text-gray-300",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={clsx("inline-flex h-5 items-center rounded px-1.5 text-[11px] font-semibold", STATUS_STYLES[status] || STATUS_STYLES.closed)}>
      {STATUS_LABEL[status] || status[0].toUpperCase() + status.slice(1)}
    </span>
  );
}

export function StageBadge({ name, color }: { name: string | null; color: string | null }) {
  if (!name) return <span className="text-subtle">—</span>;
  return (
    <span className="inline-flex h-5 items-center rounded px-2 text-[11px] font-semibold text-white" style={{ background: color || "#475569" }}>
      {name}
    </span>
  );
}

export function ProgressBar({ value, className, showLabel = true }: { value: number; className?: string; showLabel?: boolean }) {
  const v = Math.max(0, Math.min(100, value));
  const color = v === 100 ? "bg-green-600" : v >= 50 ? "bg-green-500" : v > 0 ? "bg-blue-500" : "bg-transparent";
  return (
    <div className={clsx("relative h-4 w-full min-w-14 overflow-hidden rounded border border-border bg-surface", className)}>
      <div className={clsx("h-full transition-all", color)} style={{ width: `${v}%` }} />
      {showLabel && (
        <span className={clsx("absolute inset-0 flex items-center justify-center text-[10px] font-semibold", v >= 55 ? "text-white" : "text-muted")}>{v}%</span>
      )}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { value: T; label: React.ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={clsx("flex items-center gap-0.5", className)} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={clsx(
            "relative h-8 rounded-md px-2.5 text-[13px] transition",
            value === t.value ? "font-medium text-primary after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded after:bg-primary" : "text-muted hover:text-text",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function CountBadge({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return <span className={clsx("inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-white", className)}>{n > 999 ? "999+" : n}</span>;
}

export function Field({ label, error, children, hint }: { label: React.ReactNode; error?: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1 block text-xs text-subtle">{hint}</span> : null}
    </label>
  );
}

export function Card({ title, icon, actions, children, className, bodyClass }: { title: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={clsx("card flex flex-col overflow-hidden", className)}>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
        {icon && <span className="text-muted [&>svg]:size-4">{icon}</span>}
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <div className="ml-auto flex items-center gap-1">{actions}</div>
      </header>
      <div className={clsx("min-h-0 flex-1", bodyClass)}>{children}</div>
    </section>
  );
}

/** "47m", "3d" recency pill; highlighted when touched within the last hour. */
export function RecencyTag({ iso }: { iso: string | null | undefined }) {
  if (!iso) return null;
  const fresh = Date.now() - new Date(iso).getTime() < 3600_000;
  return <span className={clsx("ml-1 rounded px-1 text-[10px]", fresh ? "bg-yellow-200 font-semibold text-yellow-900" : "text-subtle")}>{relTime(iso)}</span>;
}
