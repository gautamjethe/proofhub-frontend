"use client";
import { useEffect, useState } from "react";
import { Menu, Plus, Search } from "lucide-react";
import { LeftRail } from "./LeftRail";
import { RightDock } from "./RightDock";
import { CommandPalette } from "./CommandPalette";
import { QuickAddMenu } from "./QuickAdd";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [palette, setPalette] = useState(false);
  const [nav, setNav] = useState(false);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setPalette((p) => !p); }
    };
    const open = () => setPalette(true);
    window.addEventListener("keydown", fn);
    window.addEventListener("wh:open-palette", open);
    return () => { window.removeEventListener("keydown", fn); window.removeEventListener("wh:open-palette", open); };
  }, []);

  const barBtn = "flex size-9 items-center justify-center rounded-lg text-rail-text hover:bg-white/10 hover:text-white";
  return (
    <div className="flex h-dvh flex-col overflow-hidden md:flex-row">
      {/* Phone top bar. The right-hand dock buttons are rendered by RightDock in the reserved space. */}
      <header className="flex shrink-0 items-center gap-1 bg-rail px-1.5 pr-[7.5rem] pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-12 items-center gap-1">
          <button onClick={() => setNav(true)} className={barBtn} aria-label="Open menu"><Menu className="size-5" /></button>
          <span className="px-1 text-[15px] font-semibold text-white">Workhub</span>
        </div>
        <div className="ml-auto flex items-center">
          <button onClick={() => setPalette(true)} className={barBtn} aria-label="Search"><Search className="size-[18px]" /></button>
          <QuickAddMenu trigger={({ toggle }) => <button onClick={toggle} className={barBtn} aria-label="Quick add"><Plus className="size-5" /></button>} />
        </div>
      </header>
      <LeftRail open={nav} onClose={() => setNav(false)} onSearch={() => setPalette(true)} />
      <main className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</main>
      <RightDock />
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}
