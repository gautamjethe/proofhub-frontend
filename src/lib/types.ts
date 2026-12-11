export type Role = "owner" | "admin" | "user" | "client" | "guest";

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
  /** Custom role id, if any (the built-in role for the tier otherwise). */
  role_id: string | null;
  role_name: string | null;
  /** Client or guest: an outsider with access to selected projects only. */
  is_external: boolean;
  permissions: PermissionKey[];
}

export type PermissionKey =
  | "projects.create" | "projects.view_all" | "people.view" | "announcements.post" | "reports.view_all" | "chat.use"
  | "project.manage" | "tasks.create" | "tasks.edit_any" | "comments.post" | "discussions.create" | "notes.create"
  | "events.create" | "approvals.request" | "files.upload" | "proofs.create" | "time.log" | "time.view_all";

export interface PermissionDef {
  key: PermissionKey;
  group: string;
  label: string;
  description: string | null;
  /** Never granted to clients and guests. */
  internal: boolean;
}

export type RoleBase = "admin" | "user" | "client" | "guest";
export interface RoleDef {
  /** "system:member" etc. for built-in roles, otherwise the custom role's id. */
  id: string;
  name: string;
  description: string | null;
  base: RoleBase;
  is_system: boolean;
  system_key?: string;
  locked?: boolean;
  customised?: boolean;
  permissions: PermissionKey[];
  user_count: number;
}

export interface UserGroup {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  members: (UserLite & { role?: string })[];
}

export interface SecuritySettings {
  ip_restrict: boolean;
  ip_restrict_admins: boolean;
  allowlist: { cidr: string; label: string | null }[];
  your_ip: string;
}

export type TrashType = "project" | "tasklist" | "task" | "discussion" | "note" | "file" | "proof" | "form" | "milestone" | "event";
export interface TrashItem {
  id: string;
  entity_type: TrashType;
  entity_id: string;
  title: string;
  project_id: string | null;
  project_title: string | null;
  project_color: string | null;
  deleted_by: UserLite | null;
  deleted_at: string;
  purge_at: string;
  item_count: number;
  is_private: boolean;
  can_purge: boolean;
}

export type EmailPrefKey = "mention" | "task_assigned" | "task_activity" | "task_reminder" | "project" | "discussion" | "chat" | "approval" | "proof";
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
  role_id?: string | null;
  role_name?: string | null;
  is_external?: boolean;
  group_ids?: string[];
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
  recurrence: Recurrence | null;
  recurrence_label: string | null;
  /** Number of predecessors not yet completed. */
  blocked_by: number;
  /** Custom field values by field id. */
  custom: Record<string, string>;
}

export interface Recurrence { freq: "daily" | "weekly" | "monthly"; interval: number; weekdays?: number[]; end_date?: string | null }

export type CustomFieldType = "text" | "number" | "dropdown" | "date";
export interface CustomField { id: string; name: string; type: CustomFieldType; options: string[]; position: number }

export interface DependencyLink { id: string; title: string; start_date: string | null; due_date: string | null; completed: boolean; lag_days: number }

export interface TaskDetail extends Task {
  creator: { id: string; full_name: string } | null;
  logged_minutes: number;
  can_edit: boolean;
  can_manage: boolean;
  followers: UserLite[];
  following: boolean;
  reminders: TaskReminder[];
  predecessors: DependencyLink[];
  successors: DependencyLink[];
  custom_fields: CustomField[];
}

export interface Comment { id: string; body: string; created_at: string; user_id: string; full_name: string; avatar_color: string | null; attachments?: Attachment[] }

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
  created_by?: string | null;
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
  edited_at?: string | null;
  deleted?: boolean;
  pinned?: boolean;
  pinned_at?: string | null;
  pinned_by_name?: string | null;
  thread_root_id?: string | null;
  thread_count?: number;
  thread_last_at?: string | null;
}

export interface ChatSearchResult { id: string; channel_id: string; channel_name: string; body: string; thread_root_id: string | null; created_at: string; full_name: string; avatar_color: string | null }

export interface Invitation { email: string; delivered: boolean; temp_password?: string }

export interface Milestone { id: string; project_id: string; title: string; description: string | null; due_date: string; completed: boolean; completed_at: string | null; project_title?: string; project_color?: string | null }
export interface CalEvent { id: string; project_id: string; title: string; description: string | null; event_date: string; start_time: string | null; end_time: string | null; created_by: string | null; project_title?: string; project_color?: string | null }
export interface CalTask { id: string; title: string; project_id: string; start_date: string | null; due_date: string | null; completed: boolean; progress: number; project_title: string; project_color: string | null }
export interface CalendarFeed { tasks: CalTask[]; milestones: Milestone[]; events: CalEvent[] }

export interface Discussion { id: string; title: string; body: string | null; pinned: boolean; created_by: string | null; created_at: string; last_reply_at: string | null; full_name: string | null; avatar_color: string | null; reply_count: number }
export interface NoteSummary { id: string; title: string; excerpt: string | null; updated_at: string; updated_by_name: string | null; is_private: boolean; version_count: number }
export interface Note { id: string; project_id: string; title: string; body: string; updated_at: string; updated_by_name: string | null; can_delete: boolean; is_private: boolean; can_set_private?: boolean; version_count?: number }
export interface NoteVersion { id: string; title: string; created_at: string; saved_by: string | null; full_name: string | null; avatar_color: string | null; length: number; body?: string }
export interface FileItem {
  id: string; root_id: string; version: number; version_count: number; folder: string | null; original_name: string; mime_type: string; size_bytes: number;
  uploaded_by: string | null; created_at: string; full_name: string | null; avatar_color: string | null; can_delete: boolean;
  proof_id: string | null; proof_status: ProofStatus | null; approval_status: ApprovalStatus | null;
}
export interface FileVersion { id: string; version: number; is_current: number; original_name: string; mime_type: string; size_bytes: number; version_note: string | null; uploaded_by: string | null; created_at: string; full_name: string | null; avatar_color: string | null }
export interface Attachment { id: string; original_name: string; mime_type: string; size_bytes: number }
export interface Reaction { emoji: string; user_ids: string[] }

/* ---------- Approvals ---------- */
export type ApprovalStatus = "pending" | "approved" | "rejected" | "cancelled";
export interface ApprovalStep { position: number; user_id: string; decision: "pending" | "approved" | "rejected" | "skipped"; comment: string | null; decided_at: string | null; full_name: string; avatar_color: string | null }
export interface Approval {
  id: string; project_id: string; project_title: string; title: string; description: string | null; kind: "request" | "file" | "task" | "form";
  file_id: string | null; task_id: string | null; form_submission_id: string | null; mode: "sequential" | "parallel"; status: ApprovalStatus;
  current_step: number; due_date: string | null; requested_by: string | null; requested_by_name: string | null; requested_by_color: string | null;
  created_at: string; decided_at: string | null; file_name: string | null; file_mime: string | null; task_title: string | null;
  steps: ApprovalStep[]; waiting_on: string[]; can_decide: boolean;
  can_cancel?: boolean;
  file?: { id: string; original_name: string; mime_type: string; size_bytes: number; version: number } | null;
  submission?: { id: string; form_title: string; submitter_name: string | null; submitter_email: string | null; task_id: string | null; answers: { label: string; type: FormFieldType; value: string | number | boolean | null }[] } | null;
}

/* ---------- Forms ---------- */
export type FormFieldType = "text" | "textarea" | "number" | "date" | "select" | "email" | "checkbox";
export interface FormField { id: string; label: string; type: FormFieldType; required: boolean; help?: string; options?: string[]; maps_to?: string | null }
export interface RequestForm {
  id: string; project_id: string; tasklist_id: string | null; title: string; description: string | null; fields: FormField[];
  assignee_ids: string[]; approver_ids: string[]; approval_mode: "sequential" | "parallel"; due_in_days: number | null;
  is_active: boolean; is_public: boolean; public_token: string | null; created_by: string | null; created_at: string; updated_at: string;
  submission_count?: number; can_manage?: boolean; project_title?: string;
}
export interface FormSubmission {
  id: string; form_id: string; data: Record<string, string | number | boolean>; submitted_by: string | null; submitted_by_name: string | null;
  submitter_name: string | null; submitter_email: string | null; status: "task_created" | "pending_approval" | "rejected";
  task_id: string | null; task_title: string | null; approval_id: string | null; approval_status: ApprovalStatus | null; created_at: string;
}

/* ---------- Proofing ---------- */
export type ProofStatus = "in_review" | "approved" | "changes_requested" | "closed";
export type ProofKind = "image" | "pdf" | "video";
export interface ProofReviewer { id: string; full_name: string; avatar_color: string | null; decision: "pending" | "approved" | "changes_requested"; decided_version: number | null; decided_at: string | null }
export interface ProofSummary {
  id: string; project_id: string; project_title: string; file_id: string; title: string; status: ProofStatus; due_date: string | null;
  created_by: string | null; created_by_name: string | null; created_at: string; updated_at: string;
  current_file_id: string; original_name: string; mime_type: string; current_version: number; kind: ProofKind | null;
  open_markups: number; comment_count: number; reviewers: ProofReviewer[]; my_decision: ProofReviewer["decision"] | null;
}
export interface ProofVersion extends FileVersion { kind: ProofKind | null }
export interface ProofDetail {
  id: string; project_id: string; project_title: string; file_id: string; title: string; status: ProofStatus; due_date: string | null;
  created_by: string | null; creator: UserLite | null; created_at: string; reviewers: ProofReviewer[]; versions: ProofVersion[];
  can_edit: boolean; can_decide: boolean; can_upload: boolean;
}
export type MarkupShape = "none" | "pin" | "box" | "draw";
export interface ProofComment {
  id: string; proof_id: string; file_id: string; parent_id: string | null; user_id: string; full_name: string; avatar_color: string | null;
  body: string; shape: MarkupShape; page: number | null; time_sec: number | null; x: number | null; y: number | null; w: number | null; h: number | null;
  path: string | null; color: string | null; resolved: boolean; resolved_by_name: string | null; created_at: string;
}

/* ---------------- templates & saved views ---------------- */
export type TemplateKind = "project" | "task";
export interface TemplateItem {
  id: string;
  kind: TemplateKind;
  name: string;
  description: string | null;
  /** Tasks (project templates) or subtasks (task templates). */
  item_count: number;
  created_by: UserLite | null;
  created_at: string;
  updated_at: string;
  can_edit: boolean;
}
export interface ProjectTemplateSummary {
  stages: string[];
  tasklists: { name: string; tasks: number }[];
  tasks: number;
  custom_fields: string[];
  milestones: number;
  has_dates: boolean;
  duration_days: number | null;
  category: string | null;
  description: string | null;
  estimated_minutes: number;
  team: { member_ids: string[]; manager_id: string | null } | null;
}
export interface TaskTemplateData {
  title: string;
  description: string | null;
  labels: Label[];
  estimated_minutes: number;
  duration_days?: number | null;
  recurrence?: Recurrence | null;
  custom?: Record<string, string>;
  subtasks: { title: string; description?: string | null; estimated_minutes?: number; labels?: Label[] }[];
}
export interface TemplateDetail extends TemplateItem {
  summary: ProjectTemplateSummary | { title: string; subtasks: string[] };
  data?: TaskTemplateData;
}
export type ViewPage = "tasks" | "everything";
export interface SavedView<F = Record<string, unknown>> {
  id: string;
  name: string;
  page: ViewPage;
  project_id: string | null;
  filters: F;
  shared: boolean;
  owner: { id: string; full_name: string };
  can_edit: boolean;
}
