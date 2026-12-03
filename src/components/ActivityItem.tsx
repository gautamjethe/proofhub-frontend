import { Clock } from "lucide-react";
import { formatMinutes, relTime } from "@/lib/format";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/misc";
import type { Activity } from "@/lib/types";

export function ActivityItem({ a, showProject }: { a: Activity; showProject?: boolean }) {
  const meta = (a.meta || {}) as { minutes?: number; description?: string; title?: string; progress?: number; task?: string };
  const area = a.entity_type === "time" ? "Time" : a.entity_type === "task" ? "Tasks" : a.entity_type === "project" ? "Project" : a.entity_type[0].toUpperCase() + a.entity_type.slice(1);
  return (
    <li className="flex gap-3 p-3">
      <Avatar user={{ full_name: a.full_name || "System", avatar_color: a.avatar_color }} size="md" />
      <div className="min-w-0 flex-1">
        <div className="text-[13px]">
          <span className="font-semibold">{a.full_name || "System"}</span>
          <span className="text-muted"> · {area} – {a.summary}</span>
          {showProject && a.project_title && <span className="text-muted"> · {a.project_title}</span>}
          <span className="ml-2 text-xs text-subtle">{relTime(a.created_at)}</span>
        </div>
        {a.action === "time.logged" && meta.minutes != null && (
          <div className="mt-1.5 flex items-start gap-3 rounded-md bg-surface-2 p-2.5 text-[13px]">
            <div className="min-w-0 flex-1">
              {meta.task && <div className="mb-0.5 text-xs text-muted">Task: {meta.task}</div>}
              <p className="line-clamp-3 whitespace-pre-wrap">{meta.description || "No description"}</p>
            </div>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary"><Clock className="size-3" />{formatMinutes(meta.minutes)}</span>
          </div>
        )}
        {a.action === "task.progress" && meta.progress != null && (
          <div className="mt-1.5 flex items-center gap-3 rounded-md bg-surface-2 p-2.5 text-[13px]">
            <span className="min-w-0 flex-1 truncate">{meta.title}</span>
            <ProgressBar value={meta.progress} className="w-28" />
          </div>
        )}
      </div>
    </li>
  );
}
