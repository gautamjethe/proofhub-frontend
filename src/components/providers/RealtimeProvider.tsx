"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useAuth } from "./AuthProvider";

/** `online` is authoritative once `presenceReady` is true (the server sent a snapshot on connect). */
const Ctx = createContext<{ socket: Socket | null; online: Set<string>; presenceReady: boolean }>({ socket: null, online: new Set(), presenceReady: false });

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { user, logout, refresh } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [presenceReady, setPresenceReady] = useState(false);
  const logoutRef = useRef(logout);
  logoutRef.current = logout;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!user) return;
    const url = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";
    // The API may live on another domain, where the session cookie isn't sent. Fetch a short-lived
    // socket token through the same-origin /api proxy for every (re)connect instead.
    const s = io(url, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      auth: (cb) => {
        fetch("/api/auth/socket-token", { credentials: "include" })
          .then((r) => (r.ok ? r.json() : {}))
          .then((d: { token?: string }) => cb(d.token ? { token: d.token } : {}))
          .catch(() => cb({}));
      },
    });
    // A rejected handshake doesn't retry on its own; try again with a fresh token.
    s.on("connect_error", () => setTimeout(() => { if (!s.connected) s.connect(); }, 3000));
    s.on("presence:init", (ids: string[]) => { setOnline(new Set(ids)); setPresenceReady(true); });
    s.on("disconnect", () => setPresenceReady(false));
    s.on("presence", ({ userId, online: on }: { userId: string; online: boolean }) => {
      setOnline((prev) => {
        const next = new Set(prev);
        if (on) next.add(userId); else next.delete(userId);
        return next;
      });
    });
    s.on("session:revoked", () => logoutRef.current());
    // An admin changed this person's role: reload their permissions.
    s.on("auth:changed", () => refreshRef.current());
    setSocket(s);
    return () => { s.disconnect(); setSocket(null); setPresenceReady(false); };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return <Ctx.Provider value={{ socket, online, presenceReady }}>{children}</Ctx.Provider>;
}

export const useRealtime = () => useContext(Ctx);

/** Subscribe to a socket event for the lifetime of the component. */
export function useSocketEvent<T = unknown>(event: string, handler: (data: T) => void) {
  const { socket } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!socket) return;
    const fn = (d: T) => ref.current(d);
    socket.on(event, fn);
    return () => { socket.off(event, fn); };
  }, [socket, event]);
}

/** Join a project room so task/time/activity updates stream in. */
export function useProjectRoom(projectId: string | null | undefined) {
  const { socket } = useRealtime();
  useEffect(() => {
    if (!socket || !projectId) return;
    const join = () => socket.emit("project:join", projectId);
    join();
    socket.on("connect", join);
    return () => { socket.off("connect", join); socket.emit("project:leave", projectId); };
  }, [socket, projectId]);
}
