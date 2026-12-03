"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { RealtimeProvider } from "@/components/providers/RealtimeProvider";
import { UIProvider } from "@/components/providers/UIProvider";
import { AppShell } from "@/components/shell/AppShell";
import { Spinner } from "@/components/ui/misc";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, refresh } = useAuth();
  const router = useRouter();

  useEffect(() => { if (!user) refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!loading && !user) router.replace("/login"); }, [loading, user, router]);

  if (!user) return <div className="flex h-screen items-center justify-center"><Spinner /></div>;
  if (user.must_change_password) return <ForcePasswordChange />;

  return (
    <RealtimeProvider>
      <UIProvider>
        <AppShell>{children}</AppShell>
      </UIProvider>
    </RealtimeProvider>
  );
}

/** Invited users must replace their temporary password before using the app. */
function ForcePasswordChange() {
  const { user, setUser, logout } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return setError("Use at least 8 characters");
    if (next !== confirm) return setError("Passwords don't match");
    setSaving(true);
    try {
      await api.post("/auth/change-password", { current_password: current, new_password: next });
      setUser({ ...user!, must_change_password: false });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex items-center gap-2"><KeyRound className="size-5 text-primary" /><h1 className="text-lg font-semibold">Choose a new password</h1></div>
        <p className="text-[13px] text-muted">Welcome, {user?.full_name}. Replace the temporary password from your invitation.</p>
        <input type="password" className="input h-9" placeholder="Temporary password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" />
        <input type="password" className="input h-9" placeholder="New password" value={next} onChange={(e) => setNext(e.target.value)} required autoComplete="new-password" />
        <input type="password" className="input h-9" placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" />
        {error && <p className="text-[13px] text-danger">{error}</p>}
        <Button type="submit" loading={saving} className="h-9 w-full">Save and continue</Button>
        <button type="button" onClick={logout} className="w-full text-center text-xs text-muted hover:underline">Sign out</button>
      </form>
    </div>
  );
}
