export function formatMinutes(min: number | null | undefined, { zero = "0h" } = {}) {
  const m = Math.round(Number(min) || 0);
  if (m <= 0) return zero;
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${h}h ${r}m`;
  return h ? `${h}h` : `${r}m`;
}

export function initials(name?: string | null) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Parse YYYY-MM-DD as a local calendar date (no timezone shift). */
export function parseDate(d: string) {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, day);
}

/** "1 May" in the current year, otherwise "1 May, 25" (ProofHub style). */
export function shortDate(d: string | null | undefined) {
  if (!d) return "";
  const date = d.length === 10 ? parseDate(d) : new Date(d);
  const base = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === new Date().getFullYear() ? base : `${base}, ${String(date.getFullYear()).slice(2)}`;
}

export function longDate(d: string | null | undefined, fmt = "DD/MM/YYYY") {
  if (!d) return "";
  const date = d.length === 10 ? parseDate(d) : new Date(d);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  if (fmt === "MM/DD/YYYY") return `${mm}/${dd}/${yyyy}`;
  if (fmt === "YYYY-MM-DD") return `${yyyy}-${mm}-${dd}`;
  return `${dd}/${mm}/${yyyy}`;
}

export function dayHeading(d: string) {
  const date = parseDate(d);
  const t = todayISO();
  if (d === t) return "Today";
  if (d === addDaysISO(t, -1)) return "Yesterday";
  return `${date.toLocaleDateString(undefined, { weekday: "short" })}, ${shortDate(d)}`;
}

/** Compact relative time: 47m, 3h, 4d, 2mo, 1y */
export function relTime(iso: string | null | undefined) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d`;
  if (s < 86400 * 365) return `${Math.floor(s / (86400 * 30))}mo`;
  return `${Math.floor(s / (86400 * 365))}y`;
}

/** "just now" or "3h ago". */
export function agoText(iso: string | null | undefined) {
  const r = relTime(iso);
  return r === "now" ? "just now" : `${r} ago`;
}

export function timeOfDay(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDaysISO(iso: string, n: number) {
  const d = parseDate(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function greeting(timezone?: string) {
  let hour = new Date().getHours();
  try {
    if (timezone) hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: timezone }).format(new Date()));
  } catch { /* invalid tz: use local */ }
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export const STATUS_LABEL: Record<string, string> = {
  active: "Active", on_hold: "On Hold", under_review: "Under Review", closed: "Closed",
};

export const BILLING_LABEL: Record<string, string> = {
  none: "None", billable: "Billable", non_billable: "Non-billable", billed: "Billed",
};

export const ROLE_LABEL: Record<string, string> = { owner: "Platform Owner", admin: "Company Admin", user: "Member", client: "Client", guest: "Guest" };

export function isOverdue(due: string | null, completed?: boolean) {
  return !!due && !completed && due < todayISO();
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}
