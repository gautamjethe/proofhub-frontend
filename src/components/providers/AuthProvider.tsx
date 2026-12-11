"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setUnauthorizedHandler } from "@/lib/api";
import type { PermissionKey, SessionUser } from "@/lib/types";

interface AuthCtx {
  user: SessionUser | null;
  loading: boolean;
  setUser: (u: SessionUser) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  isOwner: boolean;
  isAdmin: boolean;
  /** Owner or company admin */
  canManage: boolean;
  /** Client or guest */
  isExternal: boolean;
  /** Does the signed-in user hold this permission? (owners and admins hold all) */
  can: (perm: PermissionKey) => boolean;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { user } = await api.get<{ user: SessionUser }>("/auth/me");
      setUser(user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try { await api.post("/auth/logout"); } catch { /* ignore */ }
    setUser(null);
    localStorage.removeItem("wh-timer");
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    // Expired/revoked session: clear the cookie so middleware stops redirecting to the app.
    setUnauthorizedHandler(() => {
      api.post("/auth/logout").catch(() => {}).finally(() => {
        setUser(null);
        if (!location.pathname.startsWith("/login")) location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
      });
    });
  }, []);

  return (
    <Ctx.Provider
      value={{
        user, loading, setUser, refresh, logout,
        isOwner: user?.role === "owner",
        isAdmin: user?.role === "admin",
        canManage: user?.role === "owner" || user?.role === "admin",
        isExternal: !!user?.is_external,
        can: (perm: PermissionKey) => !!user && (user.role === "owner" || user.role === "admin" || (user.permissions || []).includes(perm)),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}

/** For components rendered inside the authenticated shell. */
export function useUser(): SessionUser {
  const { user } = useAuth();
  if (!user) throw new Error("useUser requires a signed-in user");
  return user;
}
