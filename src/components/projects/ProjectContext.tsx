"use client";
import { createContext, useContext } from "react";
import type { CustomField, ProjectDetail, Stage, Tasklist } from "@/lib/types";

export interface ProjectCtx {
  project: ProjectDetail;
  stages: Stage[];
  tasklists: Tasklist[];
  custom_fields: CustomField[];
  reload: () => Promise<void>;
}

export const ProjectContext = createContext<ProjectCtx | null>(null);

export function useProject() {
  const c = useContext(ProjectContext);
  if (!c) throw new Error("useProject outside project layout");
  return c;
}
