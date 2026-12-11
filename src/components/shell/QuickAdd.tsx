"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Clock, Folder, ListChecks, Megaphone, MessagesSquare, StickyNote } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useUI } from "@/components/providers/UIProvider";
import { MenuItem, Popover } from "@/components/ui/Popover";
import TaskFormModal from "@/components/tasks/TaskFormModal";
import ProjectFormModal from "@/components/projects/ProjectFormModal";

export function QuickAddMenu({ trigger }: { trigger: (p: { open: boolean; toggle: () => void }) => React.ReactNode }) {
  const { can } = useAuth();
  const { openAddTime, bump } = useUI();
  const router = useRouter();
  const [modal, setModal] = useState<"task" | "project" | null>(null);

  return (
    <>
      <Popover side="right-down" className="w-56" trigger={trigger}>
        {(close) => (
          <>
            <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-subtle">Quick add</div>
            {can("tasks.create") && <MenuItem icon={<ListChecks />} onClick={() => { close(); setModal("task"); }}>Task</MenuItem>}
            {can("projects.create") && <MenuItem icon={<Folder />} onClick={() => { close(); setModal("project"); }}>Project</MenuItem>}
            {can("time.log") && <MenuItem icon={<Clock />} onClick={() => { close(); openAddTime(); }}>Time log</MenuItem>}
            {can("announcements.post") && <MenuItem icon={<Megaphone />} onClick={() => { close(); router.push("/me?announce=1"); }}>Announcement</MenuItem>}
            {can("chat.use") && <MenuItem icon={<MessagesSquare />} onClick={() => { close(); router.push("/chat?new=group"); }}>Group chat</MenuItem>}
            <MenuItem icon={<StickyNote />} onClick={() => { close(); window.dispatchEvent(new CustomEvent("wh:open-dock", { detail: "stickies" })); }}>Sticky note</MenuItem>
          </>
        )}
      </Popover>
      {modal === "task" && <TaskFormModal onClose={() => setModal(null)} onSaved={bump} />}
      {modal === "project" && (
        <ProjectFormModal onClose={() => setModal(null)} onSaved={(p) => { setModal(null); bump(); router.push(`/projects/${p.id}/tasks`); }} />
      )}
    </>
  );
}
