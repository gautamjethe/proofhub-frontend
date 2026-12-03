"use client";
import clsx from "clsx";
import { useEffect, useRef, useState } from "react";

/** Click-to-open popover anchored to its trigger. Closes on outside click / Escape. */
export function Popover({
  trigger, children, align = "left", side = "bottom", className, open: controlled, onOpenChange,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
  align?: "left" | "right";
  /** "right" grows upward from the trigger (for menus at the bottom of the screen); "right-down" grows downward. */
  side?: "bottom" | "top" | "right" | "right-down";
  className?: string;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const setOpen = (o: boolean) => { setInner(o); onOpenChange?.(o); };
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  });

  const close = () => setOpen(false);
  return (
    <div ref={ref} className="relative inline-flex">
      {trigger({ open, toggle: () => setOpen(!open) })}
      {/* On phones the popover becomes a bottom sheet over a dimmed backdrop. */}
      {open && <div className="anim-fade fixed inset-0 z-[60] bg-black/30 md:hidden" onClick={close} aria-hidden />}
      {open && (
        <div
          className={clsx(
            "anim-pop anim-sheet absolute z-30 min-w-44 rounded-lg border border-border bg-surface p-1 shadow-xl",
            "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:z-[61] max-md:m-0 max-md:max-h-[75dvh] max-md:w-auto max-md:min-w-0 max-md:max-w-none max-md:overflow-y-auto max-md:rounded-b-none max-md:p-2 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))]",
            side === "bottom" && "top-full mt-1",
            side === "top" && "bottom-full mb-1",
            side === "right" && "left-full bottom-0 ml-2",
            side === "right-down" && "left-full top-0 ml-2",
            !side.startsWith("right") && (align === "right" ? "right-0" : "left-0"),
            className,
          )}
        >
          {typeof children === "function" ? children(close) : children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon, children, onClick, danger, active, hint }: { icon?: React.ReactNode; children: React.ReactNode; onClick?: () => void; danger?: boolean; active?: boolean; hint?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition hover:bg-surface-3",
        danger ? "text-danger" : "text-text",
        active && "bg-primary-soft text-primary",
      )}
    >
      {icon && <span className="flex size-4 items-center justify-center text-muted [&>svg]:size-4">{icon}</span>}
      <span className="flex-1">{children}</span>
      {hint && <span className="text-xs text-subtle">{hint}</span>}
    </button>
  );
}
