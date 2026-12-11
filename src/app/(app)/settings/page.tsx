"use client";
import clsx from "clsx";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, Code, Copy, Download, KeyRound, Languages, Mail, Network, Pencil, ShieldCheck, Smartphone } from "lucide-react";
import { IpRestrictions } from "@/components/admin/IpRestrictions";
import { api } from "@/lib/api";
import { ROLE_LABEL } from "@/lib/format";
import { useAuth, useUser } from "@/components/providers/AuthProvider";
import { useTheme, type ThemeMode } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field } from "@/components/ui/misc";
import type { EmailPrefKey, SessionUser } from "@/lib/types";

const TABS = [
  ["profile", "Profile", Pencil], ["locale", "Language, timezone and date", Languages], ["notifications", "Notifications", Bell],
  ["email", "Email preferences", Mail], ["password", "Password and security", KeyRound], ["api", "API access", Code], ["mobile", "Mobile apps", Smartphone],
] as const;
const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#84cc16", "#f97316"];

function Settings() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") || "profile";
  const { isAdmin } = useAuth();
  const tabs = isAdmin ? [...TABS.slice(0, 5), ["security", "IP restrictions", Network] as const, ...TABS.slice(5)] : TABS;
  return (
    <div className="flex h-full bg-surface max-md:flex-col">
      <nav className="w-64 shrink-0 border-r border-border bg-surface-2 p-3 max-md:no-scrollbar max-md:flex max-md:w-auto max-md:gap-1 max-md:overflow-x-auto max-md:border-b max-md:border-r-0 max-md:p-2">
        <h1 className="mb-3 px-2 text-[15px] font-semibold max-md:hidden">Settings</h1>
        {tabs.map(([id, label, Icon]) => (
          <button key={id} onClick={() => router.replace(`/settings?tab=${id}`)} className={clsx("flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] max-md:w-auto max-md:shrink-0 max-md:whitespace-nowrap", tab === id ? "bg-primary-soft font-medium text-primary" : "hover:bg-surface-3")}>
            <Icon className="size-4" />{label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto p-8 max-md:p-4">
        <div className="max-w-lg">
          {tab === "profile" && <Profile />}
          {tab === "locale" && <Locale />}
          {tab === "password" && <div className="space-y-10"><Password /><TwoFactor /><GoogleAccount /></div>}
          {tab === "notifications" && <Notice title="Notifications" body="In-app notifications appear under the bell in the right dock for task assignments, comments and updates on tasks you follow, reminders, and project activity. Choose which of these also reach your inbox under Email preferences." />}
          {tab === "email" && <EmailPrefs />}
          {tab === "security" && isAdmin && <IpRestrictions />}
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
          <div className="text-xs text-muted">{user.role_name || ROLE_LABEL[user.role]}{user.company_name ? ` · ${user.company_name}` : ""}</div>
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
    </form>
  );
}

function EmailPrefs() {
  const user = useUser();
  const { setUser } = useAuth();
  const toast = useToast();
  const [meta, setMeta] = useState<{ options: Record<EmailPrefKey, string>; smtp_configured: boolean } | null>(null);
  useEffect(() => { api.get<{ options: Record<EmailPrefKey, string>; smtp_configured: boolean }>("/auth/email-preferences").then(setMeta).catch(toast.error); }, [toast]);
  const toggle = async (key: EmailPrefKey, on: boolean) => {
    setUser({ ...user, email_prefs: { ...user.email_prefs, [key]: on } });
    try { const r = await api.patch<{ user: SessionUser }>("/auth/me", { email_prefs: { [key]: on } }); setUser(r.user); }
    catch (e) { setUser(user); toast.error(e); }
  };
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Email preferences</h2>
        <p className="text-[13px] text-muted">Emails go to <span className="font-medium text-text">{user.email}</span>. In-app notifications are not affected.</p>
      </div>
      {meta && !meta.smtp_configured && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">Outgoing email is not set up on this server yet, so nothing is sent. Your choices are saved and apply once it is.</p>
      )}
      <ul className="divide-y divide-border rounded-lg border border-border">
        {meta && (Object.entries(meta.options) as [EmailPrefKey, string][]).map(([key, label]) => (
          <li key={key}>
            <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 text-[13px]">
              <span>{label}</span>
              <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={user.email_prefs?.[key] ?? true} onChange={(e) => toggle(key, e.target.checked)} />
            </label>
          </li>
        ))}
      </ul>
      <p className="text-xs text-subtle">Invitations and password resets are always sent.</p>
    </div>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const toast = useToast();
  const text = codes.join("\n");
  const download = () => {
    const url = URL.createObjectURL(new Blob([`Workhub recovery codes\nEach code can be used once.\n\n${text}\n`], { type: "text/plain" }));
    const a = document.createElement("a"); a.href = url; a.download = "workhub-recovery-codes.txt"; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <Modal title="Save your recovery codes" onClose={onDone} footer={<Button onClick={onDone}>I have saved them</Button>}>
      <p className="mb-3 text-[13px] text-muted">If you lose your phone, each of these codes signs you in once. Store them somewhere safe. They won&apos;t be shown again.</p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg bg-surface-2 p-4 font-mono text-[13px]">{codes.map((c) => <span key={c}>{c}</span>)}</div>
      <div className="mt-3 flex gap-2">
        <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Copied"))}><Copy className="size-3.5" />Copy</Button>
        <Button variant="outline" size="sm" onClick={download}><Download className="size-3.5" />Download</Button>
      </div>
    </Modal>
  );
}

function TwoFactor() {
  const user = useUser();
  const { refresh } = useAuth();
  const toast = useToast();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState<null | "disable" | "codes">(null);
  const [f, setF] = useState({ password: "", code: "" });

  const start = async () => {
    setBusy(true); setError("");
    try { setSetup(await api.post<{ secret: string; qr: string }>("/auth/2fa/setup")); setCode(""); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const enable = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try { const r = await api.post<{ recovery_codes: string[] }>("/auth/2fa/enable", { code }); setSetup(null); setCodes(r.recovery_codes); await refresh(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const submitConfirm = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      if (confirm === "disable") { await api.post("/auth/2fa/disable", f); toast.success("Two-factor authentication is off"); await refresh(); }
      else { const r = await api.post<{ recovery_codes: string[] }>("/auth/2fa/recovery-codes", f); setCodes(r.recovery_codes); }
      setConfirm(null); setF({ password: "", code: "" });
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <section className="space-y-3 border-t border-border pt-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            Two-factor authentication
            {user.two_factor_enabled && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><ShieldCheck className="size-3" />On</span>}
          </h2>
          <p className="text-[13px] text-muted">Ask for a code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy…) each time you sign in.</p>
        </div>
      </div>
      {!user.two_factor_enabled && !setup && <Button onClick={start} loading={busy}>Set up two-factor authentication</Button>}
      {setup && (
        <form onSubmit={enable} className="space-y-4 rounded-lg border border-border p-4">
          <ol className="list-decimal space-y-1 pl-5 text-[13px] text-muted">
            <li>Open your authenticator app and scan this QR code.</li>
            <li>Enter the 6-digit code it shows.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qr} alt="QR code for your authenticator app" className="size-44 rounded-md border border-border bg-white p-1" />
            <div className="min-w-0 text-xs text-muted">
              <div className="mb-1">Can&apos;t scan? Enter this key:</div>
              <code className="block break-all rounded bg-surface-2 px-2 py-1 font-mono text-[12px] text-text">{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
            </div>
          </div>
          <Field label="Code from the app" error={error}>
            <input className="input h-9 w-40 font-mono tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" loading={busy} disabled={code.length !== 6}>Turn on</Button>
            <Button type="button" variant="ghost" onClick={() => { setSetup(null); setError(""); }}>Cancel</Button>
          </div>
        </form>
      )}
      {user.two_factor_enabled && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => { setConfirm("codes"); setError(""); }}>New recovery codes</Button>
          <Button variant="outline" className="text-danger" onClick={() => { setConfirm("disable"); setError(""); }}>Turn off</Button>
        </div>
      )}
      {confirm && (
        <Modal title={confirm === "disable" ? "Turn off two-factor authentication" : "Generate new recovery codes"} onClose={() => setConfirm(null)}>
          <form onSubmit={submitConfirm} className="space-y-4">
            <p className="text-[13px] text-muted">{confirm === "disable" ? "Your account will be protected by your password alone." : "Your old recovery codes will stop working."}</p>
            <Field label="Password"><input type="password" className="input" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
            <Field label="Authenticator or recovery code" error={error}><input className="input font-mono" autoComplete="one-time-code" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
              <Button type="submit" variant={confirm === "disable" ? "danger" : "primary"} loading={busy}>{confirm === "disable" ? "Turn off" : "Generate codes"}</Button>
            </div>
          </form>
        </Modal>
      )}
      {codes && <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />}
    </section>
  );
}

const GOOGLE_MSG: Record<string, [boolean, string]> = {
  linked: [true, "Google account connected"],
  in_use: [false, "That Google account is already connected to another Workhub user"],
  cancelled: [false, "Google connection cancelled"],
  state: [false, "Google connection expired. Please try again."],
  google_failed: [false, "Could not connect Google. Please try again."],
  email_unverified: [false, "That Google email address is not verified"],
};

function GoogleAccount() {
  const user = useUser();
  const { refresh } = useAuth();
  const toast = useToast();
  const params = useSearchParams();
  const router = useRouter();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get<{ google: boolean }>("/auth/providers").then((r) => setEnabled(r.google)).catch(() => setEnabled(false)); }, []);
  useEffect(() => {
    const g = params.get("google");
    if (!g) return;
    const [ok, msg] = GOOGLE_MSG[g] || [false, "Could not connect Google"];
    if (ok) { toast.success(msg); refresh(); } else toast.error(msg);
    router.replace("/settings?tab=password");
  }, [params, router, toast, refresh]);
  if (!enabled) return null;
  const unlink = async () => {
    setBusy(true);
    try { await api.post("/auth/google/unlink"); await refresh(); toast.success("Google account disconnected"); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  return (
    <section className="space-y-3 border-t border-border pt-8">
      <h2 className="text-lg font-semibold">Sign in with Google</h2>
      <p className="text-[13px] text-muted">
        {user.google_linked
          ? "Your Google account is connected. You can use “Continue with Google” on the sign-in page."
          : "Connect your Google account to sign in with one click. Your password keeps working too."}
      </p>
      {user.google_linked
        ? <Button variant="outline" onClick={unlink} loading={busy}>Disconnect Google</Button>
        : <a href="/api/auth/google?mode=link" className="inline-flex h-8 items-center rounded-md border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">Connect Google account</a>}
    </section>
  );
}

export default function SettingsPage() { return <Suspense><Settings /></Suspense>; }
