"use client";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { Bell, Code, KeyRound, Languages, LogOut, Mail, Monitor, Moon, Pencil, Smartphone, Sun } from "lucide-react";
import { useAuth, useUser } from "@/components/providers/AuthProvider";
import { useTheme, type ThemeMode } from "@/components/providers/ThemeProvider";
import { Avatar } from "@/components/ui/Avatar";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { ROLE_LABEL } from "@/lib/format";
import { api } from "@/lib/api";

export function UserMenu() {
  const user = useUser();
  const { logout, setUser } = useAuth();
  const { mode, setMode } = useTheme();
  const router = useRouter();
  const go = (tab: string, close: () => void) => { close(); router.push(`/settings?tab=${tab}`); };
  const pickTheme = (m: ThemeMode) => {
    setMode(m);
    api.patch("/auth/me", { theme: m }).then(() => setUser({ ...user, theme: m })).catch(() => {});
  };

  return (
    <Popover
      side="right"
      className="w-64 p-1.5"
      trigger={({ toggle }) => (
        <button onClick={toggle} aria-label="Account menu" className="rounded-full ring-2 ring-transparent transition hover:ring-white/30">
          <Avatar user={user} size="md" />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar user={user} size="lg" />
            <div className="min-w-0">
              <div className="truncate font-semibold">{user.full_name}</div>
              <div className="truncate text-xs text-muted">{ROLE_LABEL[user.role]}{user.company_name ? ` · ${user.company_name}` : ""}</div>
            </div>
          </div>
          <div className="my-1 h-px bg-border" />
          <MenuItem icon={<Pencil />} onClick={() => go("profile", close)}>Profile</MenuItem>
          <MenuItem icon={<Languages />} onClick={() => go("locale", close)}>Language, timezone and date</MenuItem>
          <MenuItem icon={<Bell />} onClick={() => go("notifications", close)}>Notifications</MenuItem>
          <MenuItem icon={<Mail />} onClick={() => go("email", close)}>Email preferences</MenuItem>
          <MenuItem icon={<KeyRound />} onClick={() => go("password", close)}>Change password</MenuItem>
          <MenuItem icon={<Code />} onClick={() => go("api", close)}>API access</MenuItem>
          <MenuItem icon={<Smartphone />} onClick={() => go("mobile", close)}>Download mobile apps</MenuItem>
          <div className="my-1 h-px bg-border" />
          <div className="flex items-center gap-2 px-2.5 py-1.5">
            <span className="text-[13px]">Mode</span>
            <div className="ml-auto flex rounded-md bg-surface-3 p-0.5">
              {([["light", Sun], ["dark", Moon], ["system", Monitor]] as const).map(([m, Icon]) => (
                <button key={m} onClick={() => pickTheme(m)} title={m[0].toUpperCase() + m.slice(1)} aria-pressed={mode === m}
                  className={clsx("flex size-7 items-center justify-center rounded", mode === m ? "bg-surface text-primary shadow-sm" : "text-muted hover:text-text")}>
                  <Icon className="size-3.5" />
                </button>
              ))}
            </div>
          </div>
          <div className="my-1 h-px bg-border" />
          <MenuItem icon={<LogOut />} onClick={() => { close(); logout(); }}>Log out</MenuItem>
        </>
      )}
    </Popover>
  );
}
