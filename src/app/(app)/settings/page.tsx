"use client";
import clsx from "clsx";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, Code, KeyRound, Languages, Mail, Pencil, Smartphone } from "lucide-react";
import { api } from "@/lib/api";
import { ROLE_LABEL } from "@/lib/format";
import { useAuth, useUser } from "@/components/providers/AuthProvider";
import { useTheme, type ThemeMode } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/misc";
import type { SessionUser } from "@/lib/types";

const TABS = [
  ["profile", "Profile", Pencil], ["locale", "Language, timezone and date", Languages], ["notifications", "Notifications", Bell],
  ["email", "Email preferences", Mail], ["password", "Change password", KeyRound], ["api", "API access", Code], ["mobile", "Mobile apps", Smartphone],
] as const;
const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#84cc16", "#f97316"];

function Settings() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") || "profile";
  return (
    <div className="flex h-full bg-surface max-md:flex-col">
      <nav className="w-64 shrink-0 border-r border-border bg-surface-2 p-3 max-md:no-scrollbar max-md:flex max-md:w-auto max-md:gap-1 max-md:overflow-x-auto max-md:border-b max-md:border-r-0 max-md:p-2">
        <h1 className="mb-3 px-2 text-[15px] font-semibold max-md:hidden">Settings</h1>
        {TABS.map(([id, label, Icon]) => (
          <button key={id} onClick={() => router.replace(`/settings?tab=${id}`)} className={clsx("flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] max-md:w-auto max-md:shrink-0 max-md:whitespace-nowrap", tab === id ? "bg-primary-soft font-medium text-primary" : "hover:bg-surface-3")}>
            <Icon className="size-4" />{label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto p-8 max-md:p-4">
        <div className="max-w-lg">
          {tab === "profile" && <Profile />}
          {tab === "locale" && <Locale />}
          {tab === "password" && <Password />}
          {tab === "notifications" && <Notice title="Notifications" body="In-app notifications are on for task assignments, comments and project invitations. They appear under the bell in the right dock. Browser push alerts and per-event controls are planned for a later release." />}
          {tab === "email" && <Notice title="Email preferences" body="Invitation and password-reset emails are sent when the server has SMTP configured. Daily digests and timesheet reminders are planned for a later release." />}
          {tab === "api" && <Notice title="API access" body="Personal access tokens and webhooks are planned for a later release. The REST API used by this app is documented in the project README." />}
          {tab === "mobile" && <Notice title="Mobile apps" body="Native iOS and Android apps are planned for Phase 2. The web app works in mobile browsers in the meantime." />}
        </div>
      </div>
    </div>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (<><h2 className="mb-2 text-lg font-semibold">{title}</h2><p className="text-[13px] text-muted">{body}</p></>);
}

function useSave() {
  const { setUser } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const save = async (body: Partial<SessionUser>) => {
    setSaving(true);
    try { const { user } = await api.patch<{ user: SessionUser }>("/auth/me", body); setUser(user); toast.success("Saved"); }
    catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  return { save, saving };
}

function Profile() {
  const user = useUser();
  const { save, saving } = useSave();
  const [f, setF] = useState({ full_name: user.full_name, title: user.title || "", phone: user.phone || "", avatar_color: user.avatar_color || COLORS[0] });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save({ ...f, title: f.title || null, phone: f.phone || null }); }} className="space-y-4">
      <h2 className="text-lg font-semibold">Profile</h2>
      <div className="flex items-center gap-4">
        <Avatar user={{ full_name: f.full_name, avatar_color: f.avatar_color }} size="xl" />
        <div>
          <div className="font-medium">{user.email}</div>
          <div className="text-xs text-muted">{ROLE_LABEL[user.role]}{user.company_name ? ` · ${user.company_name}` : ""}</div>
          <div className="mt-2 flex gap-1.5">{COLORS.map((c) => <button type="button" key={c} onClick={() => setF({ ...f, avatar_color: c })} aria-label={`Avatar color ${c}`} className={clsx("size-5 rounded-full", f.avatar_color === c && "ring-2 ring-offset-2 ring-offset-surface")} style={{ background: c, ["--tw-ring-color" as string]: c }} />)}</div>
        </div>
      </div>
      <Field label="Full name"><input className="input" required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
      <Field label="Job title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Phone"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <Button type="submit" loading={saving}>Save profile</Button>
    </form>
  );
}

function Locale() {
  const user = useUser();
  const { save, saving } = useSave();
  const { mode, setMode } = useTheme();
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [user.timezone];
  const [f, setF] = useState({ timezone: user.timezone, date_format: user.date_format });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(f); }} className="space-y-4">
      <h2 className="text-lg font-semibold">Language, timezone and date</h2>
      <Field label="Language" hint="More languages are planned."><select className="input" disabled><option>English</option></select></Field>
      <Field label="Timezone" hint="Used for greetings and what counts as “today”.">
        <select className="input" value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>{zones.map((z) => <option key={z}>{z}</option>)}</select>
      </Field>
      <Field label="Date format">
        <select className="input" value={f.date_format} onChange={(e) => setF({ ...f, date_format: e.target.value })}>
          <option value="DD/MM/YYYY">DD/MM/YYYY</option><option value="MM/DD/YYYY">MM/DD/YYYY</option><option value="YYYY-MM-DD">YYYY-MM-DD</option>
        </select>
      </Field>
      <Field label="Theme">
        <select className="input" value={mode} onChange={(e) => { setMode(e.target.value as ThemeMode); save({ theme: e.target.value as ThemeMode }); }}>
          <option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option>
        </select>
      </Field>
      <Button type="submit" loading={saving}>Save</Button>
    </form>
  );
}

function Password() {
  const toast = useToast();
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.next.length < 8) return setError("Use at least 8 characters");
    if (f.next !== f.confirm) return setError("Passwords don't match");
    setError(""); setSaving(true);
    try { await api.post("/auth/change-password", { current_password: f.current, new_password: f.next }); toast.success("Password changed"); setF({ current: "", next: "", confirm: "" }); }
    catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-lg font-semibold">Change password</h2>
      <Field label="Current password"><input type="password" className="input" autoComplete="current-password" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
      <Field label="New password" hint="At least 8 characters."><input type="password" className="input" autoComplete="new-password" required value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
      <Field label="Confirm new password" error={error}><input type="password" className="input" autoComplete="new-password" required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
      <Button type="submit" loading={saving}>Update password</Button>
      <p className="text-xs text-subtle">Two-factor authentication is planned for a later release.</p>
    </form>
  );
}

export default function SettingsPage() { return <Suspense><Settings /></Suspense>; }
