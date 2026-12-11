"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { CircleCheck, TriangleAlert, X } from "lucide-react";

type ToastAction = { label: string; onClick: () => void };
type Toast = { id: number; kind: "success" | "error"; text: string; action?: ToastAction };
const Ctx = createContext<{ success: (t: string, action?: ToastAction) => void; error: (t: unknown) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string, action?: ToastAction) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" || action ? 7000 : 3000);
  }, []);
  const success = useCallback((t: string, action?: ToastAction) => push("success", t, action), [push]);
  const error = useCallback((e: unknown) => push("error", e instanceof Error ? e.message : String(e)), [push]);

  return (
    <Ctx.Provider value={{ success, error }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-[100] flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-col items-center gap-2 max-md:bottom-[max(1rem,env(safe-area-inset-bottom))]" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="anim-pop pointer-events-auto flex items-center gap-2 rounded-lg bg-[#1d2026] px-3.5 py-2.5 text-[13px] text-white shadow-lg">
            {t.kind === "success" ? <CircleCheck className="size-4 text-green-400" /> : <TriangleAlert className="size-4 text-red-400" />}
            <span>{t.text}</span>
            {t.action && (
              <button className="ml-1 rounded px-1.5 py-0.5 font-medium text-blue-300 hover:bg-white/10 hover:text-blue-200"
                onClick={() => { t.action!.onClick(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>{t.action.label}</button>
            )}
            <button className="ml-1 text-white/50 hover:text-white" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss">
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast outside ToastProvider");
  return c;
}
