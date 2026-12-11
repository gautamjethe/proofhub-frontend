"use client";
/* eslint-disable @next/next/no-img-element -- uploads are permission-checked via the session cookie, so they bypass the Next image optimizer */
import clsx from "clsx";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { fileUrl } from "@/lib/api";
import { Spinner } from "@/components/ui/misc";
import type { MarkupShape, ProofComment, ProofKind } from "@/lib/types";

export type Tool = "select" | "pin" | "box" | "draw";
export type Draft = { shape: Exclude<MarkupShape, "none">; x: number; y: number; w?: number; h?: number; path?: string; page: number | null; time_sec: number | null; color: string };
export type StageHandle = { seek: (t: number) => void; pause: () => void };

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const formatTime = fmtTime;

/**
 * The file with its markup layer. Coordinates are stored as fractions (0..1) of the media's
 * width and height, so markup stays in place at any zoom or screen size.
 */
export const MarkupStage = forwardRef<StageHandle, {
  kind: ProofKind; fileId: string; zoom: number; page: number; onPageCount: (n: number) => void;
  tool: Tool; color: string; markups: ProofComment[]; numbers: Map<string, number>; activeId: string | null; onSelect: (id: string) => void;
  draft: Draft | null; onDraft: (d: Draft | null) => void; onTime: (t: number) => void; children?: React.ReactNode;
}>(function MarkupStage({ kind, fileId, zoom, page, onPageCount, tool, color, markups, numbers, activeId, onSelect, draft, onDraft, onTime, children }, ref) {
  const overlay = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const drawing = useRef<{ start: { x: number; y: number }; points: [number, number][] } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useImperativeHandle(ref, () => ({
    seek: (t) => { if (video.current) { video.current.currentTime = t; video.current.pause(); } },
    pause: () => video.current?.pause(),
  }), []);

  const pos = (e: React.PointerEvent) => {
    const r = overlay.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const base = () => ({ page: kind === "pdf" ? page : null, time_sec: kind === "video" ? Math.round((video.current?.currentTime || 0) * 100) / 100 : null, color });

  const down = (e: React.PointerEvent) => {
    if (tool === "select" || e.button !== 0) return;
    e.preventDefault();
    video.current?.pause();
    const p = pos(e);
    if (tool === "pin") { onDraft({ shape: "pin", ...p, ...base() }); return; }
    overlay.current!.setPointerCapture(e.pointerId);
    drawing.current = { start: p, points: [[p.x, p.y]] };
    onDraft(tool === "box" ? { shape: "box", ...p, w: 0, h: 0, ...base() } : { shape: "draw", ...p, path: `${p.x.toFixed(4)},${p.y.toFixed(4)}`, ...base() });
  };
  const move = (e: React.PointerEvent) => {
    const d = drawing.current;
    if (!d || !draft) return;
    const p = pos(e);
    if (tool === "box") {
      onDraft({ ...draft, x: Math.min(d.start.x, p.x), y: Math.min(d.start.y, p.y), w: Math.abs(p.x - d.start.x), h: Math.abs(p.y - d.start.y) });
    } else if (tool === "draw") {
      const last = d.points[d.points.length - 1];
      if (Math.hypot(p.x - last[0], p.y - last[1]) < 0.004 || d.points.length > 800) return;
      d.points.push([p.x, p.y]);
      onDraft({ ...draft, path: d.points.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(" ") });
    }
  };
  const up = () => {
    const d = drawing.current;
    drawing.current = null;
    if (!d || !draft) return;
    // A click with the box or pen tool becomes a pin.
    if (draft.shape === "box" && ((draft.w || 0) < 0.01 || (draft.h || 0) < 0.01)) onDraft({ shape: "pin", x: d.start.x, y: d.start.y, page: draft.page, time_sec: draft.time_sec, color: draft.color });
    if (draft.shape === "draw" && d.points.length < 3) onDraft({ shape: "pin", x: d.start.x, y: d.start.y, page: draft.page, time_sec: draft.time_sec, color: draft.color });
  };

  const shapes = [...markups.map((m) => ({ id: m.id, shape: m.shape, x: m.x ?? 0, y: m.y ?? 0, w: m.w ?? 0, h: m.h ?? 0, path: m.path, color: m.color || "#ef4444", resolved: m.resolved })),
    ...(draft ? [{ id: "draft", ...draft, w: draft.w ?? 0, h: draft.h ?? 0, path: draft.path ?? null, resolved: false }] : [])];

  return (
    <div className="mx-auto" style={{ width: `${zoom * 100}%`, maxWidth: kind === "image" ? undefined : "1600px" }}>
      <div className="relative select-none shadow-lg">
        {kind === "image" && <img src={fileUrl(fileId)} alt="" draggable={false} className="block h-auto w-full bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#fff_0%_50%)] [background-size:16px_16px]" />}
        {kind === "pdf" && <PdfPage fileId={fileId} page={page} zoom={zoom} onPageCount={onPageCount} />}
        {kind === "video" && (
          <video ref={video} src={fileUrl(fileId)} className="block w-full bg-black" preload="metadata" playsInline
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime); onTime(e.currentTarget.currentTime); }}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
        )}
        <div ref={overlay} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          className={clsx("absolute inset-0 touch-none", tool === "select" ? "pointer-events-none" : tool === "pin" ? "cursor-crosshair" : "cursor-crosshair")}>
          <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" viewBox="0 0 1 1" preserveAspectRatio="none">
            {shapes.map((s) => s.shape === "box" ? (
              <rect key={s.id} x={s.x} y={s.y} width={s.w} height={s.h} fill={`${s.color}14`} stroke={s.color} strokeWidth={activeId === s.id ? 3 : 2}
                vectorEffect="non-scaling-stroke" strokeDasharray={s.resolved ? "4 3" : undefined} opacity={s.resolved ? 0.5 : 1} />
            ) : s.shape === "draw" && s.path ? (
              <polyline key={s.id} points={s.path} fill="none" stroke={s.color} strokeWidth={activeId === s.id ? 4 : 2.5} strokeLinecap="round" strokeLinejoin="round"
                vectorEffect="non-scaling-stroke" opacity={s.resolved ? 0.5 : 1} />
            ) : null)}
          </svg>
          {shapes.map((s) => {
            const n = s.id === "draft" ? "+" : numbers.get(s.id) ?? "";
            return (
              <button key={`n-${s.id}`} type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => s.id !== "draft" && onSelect(s.id)}
                aria-label={s.id === "draft" ? "New markup" : `Markup ${n}`}
                className={clsx("pointer-events-auto absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white shadow-md transition",
                  activeId === s.id && "z-10 scale-125 ring-2 ring-offset-1", s.resolved && "opacity-60")}
                style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, background: s.color, ["--tw-ring-color" as string]: s.color }}>
                {n}
              </button>
            );
          })}
        </div>
        {children}
      </div>
      {kind === "video" && (
        <div className="mt-2 flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2">
          <button onClick={() => (video.current?.paused ? video.current.play() : video.current?.pause())} className="rounded p-1 hover:bg-surface-3" aria-label={playing ? "Pause" : "Play"}>
            {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
          <div className="relative flex-1">
            <input type="range" min={0} max={duration || 0} step={0.05} value={time} aria-label="Seek" className="w-full accent-[var(--color-primary)]"
              onChange={(e) => { if (video.current) video.current.currentTime = Number(e.target.value); }} />
            {duration > 0 && markups.filter((m) => m.time_sec !== null).map((m) => (
              <button key={m.id} onClick={() => onSelect(m.id)} title={`Markup ${numbers.get(m.id)} at ${fmtTime(m.time_sec!)}`}
                className="absolute top-0 size-2 -translate-x-1/2 rounded-full" style={{ left: `${(m.time_sec! / duration) * 100}%`, background: m.color || "#ef4444" }} />
            ))}
          </div>
          <span className="w-24 text-right font-mono text-xs tabular-nums text-muted">{fmtTime(time)} / {fmtTime(duration)}</span>
        </div>
      )}
    </div>
  );
});

type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPageProxy>; destroy: () => Promise<void> };
type PdfPageProxy = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvas: HTMLCanvasElement; viewport: unknown }) => { promise: Promise<void>; cancel: () => void } };

/** Renders one PDF page with pdf.js, sharp at the current zoom and screen density. */
function PdfPage({ fileId, page, zoom, onPageCount }: { fileId: string; page: number; zoom: number; onPageCount: (n: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const [aspect, setAspect] = useState(1.294);

  useEffect(() => {
    let cancelled = false;
    let loaded: PdfDoc | null = null;
    setDoc(null); setError(null);
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const res = await fetch(fileUrl(fileId), { credentials: "include" });
        if (!res.ok) throw new Error(`Could not load the PDF (${res.status})`);
        const data = new Uint8Array(await res.arrayBuffer());
        loaded = (await pdfjs.getDocument({ data }).promise) as unknown as PdfDoc;
        if (cancelled) { void loaded.destroy(); return; }
        setDoc(loaded);
        onPageCount(loaded.numPages);
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "Could not open this PDF"); }
    })();
    return () => { cancelled = true; if (loaded) void loaded.destroy(); };
  }, [fileId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!doc || !width || !canvas.current) return;
    let task: { promise: Promise<void>; cancel: () => void } | null = null;
    let cancelled = false;
    (async () => {
      const p = await doc.getPage(Math.min(page, doc.numPages));
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const scale = (width / base.width) * Math.min(window.devicePixelRatio || 1, 2);
      const viewport = p.getViewport({ scale });
      const c = canvas.current!;
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      setAspect(base.height / base.width);
      task = p.render({ canvas: c, viewport });
      await task.promise.catch(() => {});
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, page, width, zoom]);

  return (
    <div ref={wrap} className="relative w-full bg-white" style={{ aspectRatio: `1 / ${aspect}` }}>
      <canvas ref={canvas} className="block size-full" />
      {!doc && !error && <div className="absolute inset-0 flex items-center justify-center"><Spinner /></div>}
      {error && <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-danger">{error}</div>}
    </div>
  );
}
