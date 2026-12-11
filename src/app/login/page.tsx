"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import type { SessionUser } from "@/lib/types";

const DEMO = [
  ["Platform owner", "owner@workhub.test"],
  ["Company admin", "admin@northwind.test"],
  ["Team member", "priya@northwind.test"],
];

const ERRORS: Record<string, string> = {
  no_account: "There is no Workhub account for that Google email. Ask your admin to invite you first.",
  google_mismatch: "This account is linked to a different Google account.",
  ip_blocked: "Sign-in from your network is not allowed by your company. Contact your admin.",
  email_unverified: "Your Google email address is not verified.",
  deactivated: "Your account has been deactivated.",
  suspended: "Your company account is suspended.",
  google_disabled: "Google sign-in is not set up on this server.",
  google_failed: "Google sign-in failed. Please try again.",
  state: "Google sign-in expired. Please try again.",
  cancelled: "Google sign-in was cancelled.",
  session: "Please sign in again.",
};

type LoginResult = { user: SessionUser } | { mfa_required: true; mfa_token: string };

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(ERRORS[params.get("error") || ""] || "");
  const [loading, setLoading] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(params.get("mfa"));
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [google, setGoogle] = useState(false);

  useEffect(() => {
    api.get<{ google: boolean }>("/auth/providers").then((r) => setGoogle(r.google)).catch(() => {});
  }, []);

  const finish = (user: SessionUser) => {
    setUser(user);
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/me");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post<LoginResult>("/auth/login", { email: email.trim(), password });
      if ("mfa_required" in res) {
        setMfaToken(res.mfa_token);
        setLoading(false);
      } else finish(res.user);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { user } = await api.post<{ user: SessionUser }>("/auth/2fa/login", { mfa_token: mfaToken, code: code.trim() });
      finish(user);
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      setLoading(false);
      if (/expired/i.test(msg)) { setMfaToken(null); setCode(""); }
    }
  };

  const errorBox = error && <p className="rounded-md bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{error}</p>;

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-white"><LayoutGrid className="size-5" /></span>
          <span className="text-xl font-semibold">Workhub</span>
        </div>
        {mfaToken ? (
          <form onSubmit={submitCode} className="card space-y-4 p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"><ShieldCheck className="size-5" /></span>
              <div>
                <h1 className="text-lg font-semibold">Two-factor authentication</h1>
                <p className="text-[13px] text-muted">
                  {useRecovery ? "Enter one of the recovery codes you saved. Each code works once." : "Enter the 6-digit code from your authenticator app."}
                </p>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="code">{useRecovery ? "Recovery code" : "Authentication code"}</label>
              <input id="code" required autoFocus autoComplete="one-time-code" className="input h-9 font-mono tracking-widest"
                inputMode={useRecovery ? "text" : "numeric"} placeholder={useRecovery ? "xxxxx-xxxxx" : "123456"} maxLength={useRecovery ? 20 : 6}
                value={code} onChange={(e) => setCode(useRecovery ? e.target.value : e.target.value.replace(/\D/g, ""))} />
            </div>
            {errorBox}
            <Button type="submit" loading={loading} className="h-9 w-full">Verify</Button>
            <div className="flex justify-between text-[13px]">
              <button type="button" className="text-primary hover:underline" onClick={() => { setUseRecovery(!useRecovery); setCode(""); setError(""); }}>
                {useRecovery ? "Use authenticator app" : "Use a recovery code"}
              </button>
              <button type="button" className="text-muted hover:underline" onClick={() => { setMfaToken(null); setCode(""); setError(""); router.replace("/login"); }}>Start over</button>
            </div>
          </form>
        ) : (
          <form onSubmit={submit} className="card space-y-4 p-6 shadow-sm">
            <div>
              <h1 className="text-lg font-semibold">Sign in</h1>
              <p className="text-[13px] text-muted">Use the email your admin invited you with.</p>
            </div>
            {google && (
              <>
                <a href="/api/auth/google" className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface text-[13px] font-medium hover:bg-surface-3">
                  <GoogleMark /> Continue with Google
                </a>
                <div className="flex items-center gap-3 text-[11px] uppercase tracking-wide text-muted">
                  <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" required className="input h-9" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete="current-password" required className="input h-9" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            {errorBox}
            <Button type="submit" loading={loading} className="h-9 w-full">Sign in</Button>
          </form>
        )}
        {process.env.NODE_ENV !== "production" && !mfaToken && (
          <div className="mt-4 rounded-lg border border-dashed border-border p-3 text-xs text-muted">
            <div className="mb-1.5 font-medium">Demo accounts (password: Password@123)</div>
            {DEMO.map(([role, mail]) => (
              <button key={mail} type="button" onClick={() => { setEmail(mail); setPassword("Password@123"); }} className="flex w-full justify-between rounded px-1.5 py-1 hover:bg-surface-3">
                <span>{role}</span><span className="font-mono">{mail}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
