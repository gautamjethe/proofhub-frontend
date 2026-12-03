"use client";
import clsx from "clsx";
import { X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

function useEscape(onClose: () => void) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);
}

export function Modal({
  title, onClose, children, footer, width = "max-w-lg", headerExtra,
}: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; width?: string; headerExtra?: React.ReactNode }) {
  useEscape(onClose);
  return createPortal(
    <div className="anim-fade fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-[8vh] max-md:items-end max-md:overflow-hidden max-md:p-0" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className={clsx("anim-pop anim-sheet w-full rounded-xl bg-surface shadow-2xl max-md:flex max-md:max-h-[92dvh] max-md:max-w-none max-md:flex-col max-md:rounded-b-none", width)}>
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3.5 max-md:px-4">
          <h2 className="min-w-0 truncate text-[15px] font-semibold">{title}</h2>
          <div className="ml-auto flex items-center gap-2">
            {headerExtra}
            <button onClick={onClose} className="rounded p-1 text-muted hover:bg-surface-3" aria-label="Close"><X className="size-4" /></button>
          </div>
        </div>
        <div className="px-5 py-4 max-md:min-h-0 max-md:overflow-y-auto max-md:px-4">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border px-5 py-3 max-md:px-4 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ onClose, children, width = "max-w-2xl" }: { onClose: () => void; children: React.ReactNode; width?: string }) {
  useEscape(onClose);
  return createPortal(
    <div className="anim-fade fixed inset-0 z-40 flex justify-end bg-black/25" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={clsx("anim-drawer flex h-full w-full flex-col bg-surface shadow-2xl", width)}>{children}</div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({ title, body, confirmLabel = "Delete", onConfirm, onClose, loading }: { title: string; body: React.ReactNode; confirmLabel?: string; onConfirm: () => void; onClose: () => void; loading?: boolean }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      width="max-w-sm"
      footer={
        <>
          <button className="h-8 rounded-md px-3 text-[13px] hover:bg-surface-3" onClick={onClose}>Cancel</button>
          <button className="h-8 rounded-md bg-danger px-3 text-[13px] font-medium text-white disabled:opacity-60" disabled={loading} onClick={onConfirm}>{confirmLabel}</button>
        </>
      }
    >
      <div className="text-[13px] text-muted">{body}</div>
    </Modal>
  );
}
