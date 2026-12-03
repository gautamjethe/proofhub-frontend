import clsx from "clsx";
import { initials } from "@/lib/format";
import type { UserLite } from "@/lib/types";

const SIZES = { xs: "size-5 text-[9px]", sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-10 text-sm", xl: "size-14 text-xl" };

export function Avatar({
  user, size = "sm", ring, online, className,
}: { user: Pick<UserLite, "full_name" | "avatar_color"> | null | undefined; size?: keyof typeof SIZES; ring?: boolean; online?: boolean; className?: string }) {
  return (
    <span
      title={user?.full_name}
      className={clsx("relative inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white", SIZES[size], ring && "ring-2 ring-surface", className)}
      style={{ background: user?.avatar_color || "#94a3b8" }}
    >
      {initials(user?.full_name)}
      {online !== undefined && (
        <span className={clsx("absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-surface", online ? "bg-green-500" : "bg-gray-400")} />
      )}
    </span>
  );
}

/** Overlapping avatars with "+N" overflow, as in the projects directory. */
export function AvatarStack({ users, max = 3, size = "sm", onClick }: { users: UserLite[]; max?: number; size?: keyof typeof SIZES; onClick?: () => void }) {
  if (!users.length) return <span className="text-subtle">—</span>;
  const shown = users.slice(0, max);
  const rest = users.length - shown.length;
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className="flex items-center -space-x-1.5 disabled:cursor-default" title={users.map((u) => u.full_name).join(", ")}>
      {shown.map((u) => <Avatar key={u.id} user={u} size={size} ring />)}
      {rest > 0 && (
        <span className={clsx("inline-flex items-center justify-center rounded-full bg-surface-3 font-semibold text-muted ring-2 ring-surface", SIZES[size])}>+{rest}</span>
      )}
    </button>
  );
}
