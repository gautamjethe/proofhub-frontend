import { CircleHelp } from "lucide-react";

const SECTIONS: [string, string[]][] = [
  ["Getting around", ["Press ⌘+J (Ctrl+J on Windows) to jump to any project, person or task.", "Use the + button at the top of the left rail to quickly add a task, project, time log or announcement.", "The right dock has your notifications, private stickies, bookmarks, a mini calendar and a timer."]],
  ["Roles", ["Platform owner: onboards companies, suspends or archives them, and sees time and reports across every company.", "Company admin: invites people, creates projects, assigns teams and sees all company timesheets.", "Member: sees only assigned projects, works on tasks and logs their own time."]],
  ["Tasks", ["Switch between Table and Board views from the task toolbar. Drag cards between stages on the board.", "Click a progress bar to set progress. Reaching 100% completes the task and moves it to the Done stage.", "Open a task to add subtasks, comments, labels and assignees."]],
  ["Time tracking", ["Log time with Add time, or start the dock timer and press Stop & log.", "Tick “Add time details to the task” to post the entry to the task's comments.", "Members see their own time; admins and project managers see the whole project."]],
];

export default function HelpPage() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl p-6">
        <h1 className="mb-1 flex items-center gap-2 text-xl font-semibold"><CircleHelp className="size-5 text-primary" />Help</h1>
        <p className="mb-6 text-muted">Quick guide to working in Workhub.</p>
        {SECTIONS.map(([title, items]) => (
          <section key={title} className="card mb-4 p-4">
            <h2 className="mb-2 font-semibold">{title}</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-muted">{items.map((i) => <li key={i}>{i}</li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
