"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import type { SessionUser } from "@/lib/types";

const DEMO = [
  ["Platform owner", "owner@workhub.test"],
  ["Company admin", "admin@northwind.test"],
  ["Team member", "priya@northwind.test"],
];

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { user } = await api.post<{ user: SessionUser }>("/auth/login", { email: email.trim(), password });
      setUser(user);
      const next = params.get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/me");
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-white"><LayoutGrid className="size-5" /></span>
          <span className="text-xl font-semibold">Workhub</span>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6 shadow-sm">
          <div>
            <h1 className="text-lg font-semibold">Sign in</h1>
            <p className="text-[13px] text-muted">Use the email your admin invited you with.</p>
          </div>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" required className="input h-9" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" required className="input h-9" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{error}</p>}
          <Button type="submit" loading={loading} className="h-9 w-full">Sign in</Button>
        </form>
        {process.env.NODE_ENV !== "production" && (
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
