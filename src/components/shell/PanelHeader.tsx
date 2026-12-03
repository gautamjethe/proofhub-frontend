"use client";
import { X } from "lucide-react";

export function PanelHeader({ title, onClose, actions }: { title: string; onClose: () => void; actions?: React.ReactNode }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
      <h3 className="font-semibold">{title}</h3>
      <div className="ml-auto flex items-center gap-1">
        {actions}
        <button onClick={onClose} className="rounded p-1 text-muted hover:bg-surface-3" aria-label="Close"><X className="size-4" /></button>
      </div>
    </div>
  );
}
