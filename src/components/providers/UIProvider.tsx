"use client";
import { createContext, useCallback, useContext, useState } from "react";
import dynamic from "next/dynamic";

const AddTimeModal = dynamic(() => import("@/components/time/AddTimeModal"), { ssr: false });
const TaskDrawer = dynamic(() => import("@/components/tasks/TaskDrawer"), { ssr: false });

export interface AddTimePrefill {
  projectId?: string;
  taskId?: string;
  minutes?: number;
  description?: string;
  /** Edit an existing entry instead of creating one. */
  edit?: import("@/lib/types").TimeLog;
  onSaved?: () => void;
}

interface UICtx {
  openAddTime: (p?: AddTimePrefill) => void;
  openTask: (taskId: string, onChange?: () => void) => void;
  /** Bumped whenever global data changes (time logged, task edited in drawer) so pages can refetch. */
  version: number;
  bump: () => void;
}

const Ctx = createContext<UICtx | null>(null);

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [addTime, setAddTime] = useState<AddTimePrefill | null>(null);
  const [task, setTask] = useState<{ id: string; onChange?: () => void } | null>(null);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);

  return (
    <Ctx.Provider
      value={{
        openAddTime: (p = {}) => setAddTime(p),
        openTask: (id, onChange) => setTask({ id, onChange }),
        version,
        bump,
      }}
    >
      {children}
      {addTime && (
        <AddTimeModal
          prefill={addTime}
          onClose={() => setAddTime(null)}
          onSaved={() => { addTime.onSaved?.(); bump(); }}
        />
      )}
      {task && (
        <TaskDrawer
          taskId={task.id}
          onClose={() => setTask(null)}
          onChange={() => { task.onChange?.(); bump(); }}
          onOpenTask={(id) => setTask((t) => ({ id, onChange: t?.onChange }))}
        />
      )}
    </Ctx.Provider>
  );
}

export function useUI() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useUI outside UIProvider");
  return c;
}
