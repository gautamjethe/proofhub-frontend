export type Role = "owner" | "admin" | "user";

export interface SessionUser {
  id: string;
  company_id: string | null;
  company_name: string | null;
  full_name: string;
  email: string;
  role: Role;
  title: string | null;
  phone: string | null;
  avatar_color: string | null;
  timezone: string;
  date_format: string;
  theme: "light" | "dark" | "system";
  must_change_password: boolean;
  two_factor_enabled: boolean;
  google_linked: boolean;
  email_prefs: EmailPrefs;
}

export type EmailPrefKey = "task_assigned" | "task_activity" | "task_reminder" | "project" | "discussion" | "chat";
export type EmailPrefs = Record<EmailPrefKey, boolean>;

export interface UserLite {
  id: string;
  full_name: string;
  avatar_color: string | null;
  title?: string | null;
  online?: boolean;
}

export interface UserRow extends UserLite {
  company_id: string;
  company_name?: string;
  email: string;
  role: Role;
  is_active: number | boolean;
  two_factor_enabled?: boolean;
  project_count?: number;
  last_seen_at?: string | null;
  created_at?: string;
}

export interface Company {
  id: string;
  name: string;
  admin_email: string;
  admin_name?: string;
  status: "active" | "suspended" | "archived";
  created_at: string;
  user_count?: number;
  project_count?: number;
  logged_minutes?: number;
}

export type ProjectStatus = "active" | "on_hold" | "under_review" | "closed";

export interface ProjectListItem {
  id: string;
  company_id: string;
  company_name?: string;
  title: string;
  category: string;
  start_date: string | null;
  end_date: string | null;
  status: ProjectStatus;
  color: string | null;
  manager_id: string | null;
  manager_name: string | null;
  manager_color: string | null;
  starred: boolean;
  last_activity_at: string;
  archived_at: string | null;
  members: UserLite[];
}

export interface Stage { id: string; project_id: string; name: string; color: string; position: number; is_done: boolean }
export interface Tasklist { id: string; project_id: string; name: string; position: number; task_count: number; done_count: number }

export interface ProjectDetail {
  id: string;
  company_id: string;
  company_name?: string;
  title: string;
  description: string | null;
  category: string;
  start_date: string | null;
  end_date: string | null;
  status: ProjectStatus;
  color: string | null;
  manager_id: string | null;
  estimated_minutes: number;
  archived_at: string | null;
  created_at: string;
  starred: boolean;
  manager: UserLite | null;
  creator: UserLite | null;
  members: UserLite[];
  can_manage: boolean;
}

export interface TaskReminder {
  id: string;
  offset_days: number | null;
  remind_time: string | null;
  remind_at: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface Label { name: string; color: string }

export interface Task {
  id: string;
  project_id: string;
  tasklist_id: string;
  parent_id: string | null;
  title: string;
  description?: string | null;
  stage_id: string | null;
  stage_name: string | null;
  stage_color: string | null;
  tasklist_name: string;
  project_title: string;
  project_color: string | null;
  progress: number;
  start_date: string | null;
  due_date: string | null;
  labels: Label[];
  position: number;
  completed: boolean;
  completed_at: string | null;
  created_by: string | null;
  created_at: string;
  subtask_count: number;
  subtask_done: number;
  estimated_minutes: number;
  assignees: UserLite[];
}

export interface TaskDetail extends Task {
  creator: { id: string; full_name: string } | null;
  logged_minutes: number;
  can_edit: boolean;
  can_manage: boolean;
  followers: UserLite[];
  following: boolean;
  reminders: TaskReminder[];
}

export interface Comment { id: string; body: string; created_at: string; user_id: string; full_name: string; avatar_color: string | null }

export type BillingStatus = "none" | "billable" | "non_billable" | "billed";

export interface TimeLog {
  id: string;
  project_id: string;
  task_id: string | null;
  user_id: string;
  log_date: string;
  duration_minutes: number;
  description: string | null;
  billing_status: BillingStatus;
  full_name?: string;
  avatar_color?: string | null;
  task_title?: string | null;
  tasklist_name?: string | null;
  project_title?: string;
  project_color?: string | null;
}

export interface Activity {
  id: string;
  project_id: string | null;
  project_title?: string | null;
  user_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  summary: string;
  meta: Record<string, unknown> | null;
  created_at: string;
  full_name: string | null;
  avatar_color: string | null;
}

export interface Notification { id: string; type: string; title: string; link: string | null; read_at: string | null; created_at: string }

export interface ChatChannel {
  id: string;
  type: "direct" | "group" | "saved";
  name: string;
  unread: number;
  last_body: string | null;
  last_message_at: string | null;
  members: UserLite[];
  other: UserLite | null;
}

export interface ChatMessage {
  id: string;
  channel_id: string;
  user_id: string;
  body: string;
  reply_to_id: string | null;
  reply_body?: string | null;
  reply_name?: string | null;
  created_at: string;
  full_name: string;
  avatar_color: string | null;
  pending?: boolean;
  attachments?: Attachment[];
  reactions?: Reaction[];
}

export interface Invitation { email: string; delivered: boolean; temp_password?: string }

export interface Milestone { id: string; project_id: string; title: string; description: string | null; due_date: string; completed: boolean; completed_at: string | null; project_title?: string; project_color?: string | null }
export interface CalEvent { id: string; project_id: string; title: string; description: string | null; event_date: string; start_time: string | null; end_time: string | null; created_by: string | null; project_title?: string; project_color?: string | null }
export interface CalTask { id: string; title: string; project_id: string; start_date: string | null; due_date: string | null; completed: boolean; progress: number; project_title: string; project_color: string | null }
export interface CalendarFeed { tasks: CalTask[]; milestones: Milestone[]; events: CalEvent[] }

export interface Discussion { id: string; title: string; body: string | null; pinned: boolean; created_by: string | null; created_at: string; last_reply_at: string | null; full_name: string | null; avatar_color: string | null; reply_count: number }
export interface NoteSummary { id: string; title: string; excerpt: string | null; updated_at: string; updated_by_name: string | null }
export interface Note { id: string; project_id: string; title: string; body: string; updated_at: string; updated_by_name: string | null; can_delete: boolean }
export interface FileItem { id: string; folder: string | null; original_name: string; mime_type: string; size_bytes: number; uploaded_by: string | null; created_at: string; full_name: string | null; avatar_color: string | null; can_delete: boolean }
export interface Attachment { id: string; original_name: string; mime_type: string; size_bytes: number }
export interface Reaction { emoji: string; user_ids: string[] }
