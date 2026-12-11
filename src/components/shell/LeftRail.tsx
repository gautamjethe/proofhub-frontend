"use client";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  Building2, ChartColumn, CircleHelp, Folder, Gauge, Globe, House, MessagesSquare, Plus, Search, Stamp, Trash2, Users, X,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useApi } from "@/lib/useApi";
import { CountBadge } from "@/components/ui/misc";
import { QuickAddMenu } from "./QuickAdd";
import { UserMenu } from "./UserMenu";

function RailLink({ href, icon, label, active, badge }: { href: string; icon: React.ReactNode; label: string; active: boolean; badge?: number }) {
  return (
    <Link href={href} className={clsx("group relative flex w-full flex-col items-center gap-0.5 py-1.5 max-md:flex-row max-md:gap-3 max-md:rounded-lg max-md:px-2 max-md:py-1", active && "max-md:bg-white/10")} aria-current={active ? "page" : undefined}>
      <span className={clsx("relative flex size-8 items-center justify-center rounded-lg transition [&>svg]:size-[18px]", active ? "bg-primary text-white" : "text-rail-text group-hover:bg-white/10 group-hover:text-white")}>
        {icon}
        {!!badge && <CountBadge n={badge} className="absolute -right-1.5 -top-1 bg-red-500" />}
      </span>
      <span className={clsx("text-[10px] leading-none max-md:text-sm", active ? "text-white" : "text-rail-text")}>{label}</span>
    </Link>
  );
}

export function LeftRail({ onSearch, open, onClose }: { onSearch: () => void; open: boolean; onClose: () => void }) {
  const path = usePathname();
  const { isOwner, canManage, can, isExternal } = useAuth();
  const inChat = path.startsWith("/chat");
  const hasChat = can("chat.use");
  const chat = useApi<{ unread: number }>(hasChat ? "/chat/unread" : null);
  const { reload } = chat;
  useSocketEvent("chat:message", () => { if (!inChat && hasChat) reload(); });
  useEffect(() => { if (!inChat && hasChat) reload(); }, [inChat, hasChat, reload]);
  const count = chat.data?.unread ?? 0;
  // Approvals and proofs waiting for me; refreshed whenever a notification arrives.
  const waiting = useApi<{ approvals: number; proofs: number }>("/approvals/summary");
  const reloadWaiting = waiting.reload;
  useSocketEvent("notification:new", () => reloadWaiting());
  useEffect(() => { reloadWaiting(); }, [path, reloadWaiting]);
  const waitingCount = (waiting.data?.approvals ?? 0) + (waiting.data?.proofs ?? 0);

  // Close the phone drawer after navigating.
  useEffect(() => { onClose(); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  const is = (p: string) => path === p || path.startsWith(`${p}/`);
  return (
    <>
    {open && <div className="anim-fade fixed inset-0 z-40 bg-black/40 md:hidden" onClick={onClose} aria-hidden />}
    <nav className={clsx(
      "flex w-[60px] shrink-0 flex-col items-center bg-rail py-2.5",
      "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-64 max-md:items-stretch max-md:gap-0.5 max-md:overflow-y-auto max-md:px-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:pt-[max(0.625rem,env(safe-area-inset-top))] max-md:shadow-2xl",
      open ? "anim-nav" : "max-md:hidden",
    )} aria-label="Main">
      <div className="mb-3 flex items-center px-2 md:hidden">
        <span className="text-[15px] font-semibold text-white">Workhub</span>
        <button onClick={onClose} className="ml-auto rounded-lg p-1.5 text-rail-text hover:bg-white/10 hover:text-white" aria-label="Close menu"><X className="size-5" /></button>
      </div>
      <div className="contents max-md:hidden">
      <QuickAddMenu
        trigger={({ toggle }) => (
          <button onClick={toggle} title="Quick add" aria-label="Quick add" className="mb-2 flex size-8 items-center justify-center rounded-lg bg-accent text-white shadow-md transition hover:brightness-110">
            <Plus className="size-5" />
          </button>
        )}
      />
      <button onClick={onSearch} title="Jump to (⌘J)" aria-label="Search" className="mb-2 flex size-8 items-center justify-center rounded-lg text-rail-text hover:bg-white/10 hover:text-white">
        <Search className="size-[18px]" />
      </button>
      </div>
      <RailLink href="/me" icon={<House />} label="Me" active={is("/me")} />
      <RailLink href="/projects" icon={<Folder />} label="Projects" active={is("/projects")} />
      {canManage && <RailLink href="/everything" icon={<Globe />} label="Everything" active={is("/everything")} />}
      {hasChat && <RailLink href="/chat" icon={<MessagesSquare />} label="Chat" active={is("/chat")} badge={inChat ? 0 : count} />}
      <RailLink href="/approvals" icon={<Stamp />} label="Approvals" active={is("/approvals")} badge={waitingCount} />
      <RailLink href="/reports" icon={<ChartColumn />} label="Reports" active={is("/reports")} />
      {!isExternal && <RailLink href="/workload" icon={<Gauge />} label="Workload" active={is("/workload")} />}
      {canManage && <RailLink href="/people" icon={<Users />} label="People" active={is("/people")} />}
      {isOwner && <RailLink href="/companies" icon={<Building2 />} label="Companies" active={is("/companies")} />}
      <RailLink href="/trash" icon={<Trash2 />} label="Trash" active={is("/trash")} />
      <div className="mt-auto flex flex-col items-center gap-2 max-md:flex-row-reverse max-md:justify-between max-md:border-t max-md:border-white/10 max-md:px-2 max-md:pt-3">
        <Link href="/help" title="Help" aria-label="Help" className={clsx("flex size-8 items-center justify-center rounded-lg hover:bg-white/10 hover:text-white", is("/help") ? "text-white" : "text-rail-text")}>
          <CircleHelp className="size-[18px]" />
        </Link>
        <UserMenu />
      </div>
    </nav>
    </>
  );
}
