import Link from "next/link";
import {
  ArrowRight, Building2, CalendarDays, ChartColumn, Clock, FolderKanban, GanttChart, LayoutGrid, MessagesSquare, ShieldCheck, Users,
} from "lucide-react";

export const metadata = { title: "Workhub — projects, tasks, time and team chat in one place" };

const FEATURES = [
  { icon: FolderKanban, title: "Projects & tasks", body: "Organise work into projects, tasklists and subtasks. Switch between a dense table and a drag-and-drop board." },
  { icon: Clock, title: "Time tracking", body: "Log hours against tasks or run the built-in timer. Daily timesheets with billable, non-billable and billed totals." },
  { icon: ChartColumn, title: "Reports & burn-up", body: "See completion, scope growth and who logged what, then export the numbers to Excel or CSV." },
  { icon: GanttChart, title: "Gantt & calendar", body: "Plan on a timeline, drag to reschedule, and keep milestones and events on a shared calendar." },
  { icon: MessagesSquare, title: "Discussions & chat", body: "Threaded project discussions plus real-time 1:1 and group chat with files and reactions." },
  { icon: ShieldCheck, title: "Built-in access control", body: "Every company's data is isolated, and members only see the projects they're assigned to." },
];

const ROLES = [
  { icon: Building2, title: "Platform owner", body: "Onboards companies with their admin's email, suspends or archives them, and sees time and progress across all of them." },
  { icon: Users, title: "Company admin", body: "Invites the team, creates projects, assigns people and sees every timesheet and report for the company." },
  { icon: LayoutGrid, title: "Team member", body: "Works on assigned projects only: tasks, discussions, notes and files, and logs their own time." },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-surface text-text">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-6 max-sm:px-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-white"><LayoutGrid className="size-4" /></span>
          <span className="text-[15px] font-semibold">Workhub</span>
          <nav className="ml-8 hidden gap-6 text-[13px] text-muted md:flex">
            <a href="#features" className="hover:text-text">Features</a>
            <a href="#roles" className="hover:text-text">How it works</a>
          </nav>
          <Link href="/login" className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3.5 text-[13px] font-medium text-white hover:bg-primary-hover">
            Sign in <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-primary-soft to-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 max-sm:px-4 max-sm:py-12 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-primary">Work management for agencies & teams</p>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight max-sm:text-[1.75rem] md:text-5xl">Plan, track and deliver every project in one place.</h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
              Workhub brings tasks, timesheets, reports, discussions and team chat together, with separate, secure workspaces for every company you run.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-[14px] font-medium text-white shadow-sm hover:bg-primary-hover">
                Sign in to your workspace <ArrowRight className="size-4" />
              </Link>
              <a href="#features" className="inline-flex h-10 items-center rounded-md border border-border bg-surface px-5 text-[14px] font-medium hover:bg-surface-2">See features</a>
            </div>
            <p className="mt-4 text-xs text-subtle">Accounts are created by your company admin. There&apos;s no self sign-up.</p>
          </div>
          <HeroPreview />
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-6 py-20 max-sm:px-4 max-sm:py-12">
        <h2 className="text-2xl font-semibold tracking-tight">Everything a delivery team needs</h2>
        <p className="mt-2 max-w-2xl text-muted">The tools your team uses every day, without stitching five apps together.</p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="card p-5 transition hover:shadow-md">
              <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary"><Icon className="size-5" /></span>
              <h3 className="text-[15px] font-semibold">{title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="roles" className="border-y border-border bg-surface-2">
        <div className="mx-auto max-w-6xl px-6 py-20 max-sm:px-4 max-sm:py-12">
          <h2 className="text-2xl font-semibold tracking-tight">Three levels, one platform</h2>
          <p className="mt-2 max-w-2xl text-muted">The owner onboards companies, each company admin onboards their team, and everyone sees exactly what they should.</p>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {ROLES.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="card relative p-5">
                <span className="absolute right-4 top-4 text-3xl font-semibold text-border-strong">{i + 1}</span>
                <Icon className="mb-3 size-6 text-primary" />
                <h3 className="text-[15px] font-semibold">{title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20 max-sm:px-4 max-sm:py-12 text-center">
        <CalendarDays className="mx-auto mb-4 size-8 text-primary" />
        <h2 className="text-2xl font-semibold tracking-tight">Ready when your team is</h2>
        <p className="mx-auto mt-2 max-w-xl text-muted">Sign in with the email your admin invited you with.</p>
        <Link href="/login" className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-[14px] font-medium text-white hover:bg-primary-hover">
          Sign in <ArrowRight className="size-4" />
        </Link>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-6 py-6 max-sm:px-4 text-xs text-subtle">
          <LayoutGrid className="size-3.5" /> Workhub · {new Date().getFullYear()}
        </div>
      </footer>
    </div>
  );
}

/** Static product preview drawn with markup (no screenshots needed). */
function HeroPreview() {
  const rows = [
    ["Authentication flow", "In Progress", "#2563eb", 60],
    ["Dashboard widgets", "Review", "#d97706", 80],
    ["Payment gateway fixes", "Done", "#16a34a", 100],
    ["Reports export", "To-Do", "#475569", 0],
  ] as const;
  return (
    <div className="card overflow-hidden shadow-xl" aria-hidden>
      <div className="flex h-9 items-center gap-1.5 border-b border-border bg-surface-2 px-3">
        <span className="size-2.5 rounded-full bg-red-400" /><span className="size-2.5 rounded-full bg-amber-400" /><span className="size-2.5 rounded-full bg-green-400" />
        <span className="ml-3 text-xs text-muted">Atlas LMS · Tasks</span>
      </div>
      <div className="p-3">
        <div className="mb-2 text-xs font-semibold text-muted">Backend (4)</div>
        {rows.map(([title, stage, color, pct]) => (
          <div key={title} className="flex items-center gap-3 border-b border-border py-2 text-[13px] last:border-0">
            <span className={`size-4 rounded-full border-2 ${pct === 100 ? "border-green-600 bg-green-600" : "border-border-strong"}`} />
            <span className={`min-w-0 flex-1 truncate ${pct === 100 ? "text-muted line-through" : ""}`}>{title}</span>
            <span className="rounded px-2 py-0.5 text-[11px] font-semibold text-white" style={{ background: color }}>{stage}</span>
            <span className="relative h-4 w-20 overflow-hidden rounded border border-border">
              <span className="block h-full bg-green-500" style={{ width: `${pct}%` }} />
              <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold">{pct}%</span>
            </span>
          </div>
        ))}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[["58%", "Complete"], ["303h", "Logged"], ["7", "People"]].map(([v, l]) => (
            <div key={l} className="rounded-md bg-surface-2 p-2 text-center"><div className="text-lg font-semibold">{v}</div><div className="text-[11px] text-muted">{l}</div></div>
          ))}
        </div>
      </div>
    </div>
  );
}
