import type { Milestone, Task, Tasklist } from "@/lib/types";

/** Inputs for drawing a Gantt chart as a standalone image. */
export interface GanttImageInput {
  title: string;
  lists: Tasklist[];
  tasks: Task[];
  milestones: Milestone[];
  dependencies: { predecessor_id: string; successor_id: string }[];
  critical: Set<string>;
  baseline: Record<string, { start_date: string | null; due_date: string | null }> | null;
  today: string;
}

const DAY = 86400000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const add = (iso: string, n: number) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const span = (t: { start_date: string | null; due_date: string | null }) => {
  const s = t.start_date || t.due_date;
  const e = t.due_date || t.start_date;
  return s && e ? { s, e } : null;
};

/** Build the chart as SVG markup (fixed light theme so it prints well). */
export function ganttSvg(input: GanttImageInput) {
  const LEFT = 280;
  const ROW = 28;
  const HEAD = 70;
  const all = input.tasks.filter((t) => !t.parent_id);
  const dates = [input.today, ...all.flatMap((t) => [t.start_date, t.due_date]), ...input.milestones.map((m) => m.due_date)].filter(Boolean) as string[];
  const from = add(dates.reduce((a, b) => (a < b ? a : b)), -3);
  const to = add(dates.reduce((a, b) => (a > b ? a : b)), 7);
  const days = Math.round((ms(to) - ms(from)) / DAY) + 1;
  const px = days > 240 ? 4 : days > 120 ? 8 : 18;
  const x = (iso: string) => LEFT + Math.round((ms(iso) - ms(from)) / DAY) * px;
  const width = LEFT + days * px;

  const rows: string[] = [];
  const pos = new Map<string, { y: number; x1: number; x2: number }>();
  let y = HEAD;
  if (input.milestones.length) {
    rows.push(`<rect x="0" y="${y}" width="${width}" height="${ROW}" fill="#f8fafc"/><text x="10" y="${y + 18}" font-weight="600">Milestones</text>`);
    for (const m of input.milestones) {
      const cx = x(m.due_date) + px / 2;
      rows.push(`<rect x="${cx - 5}" y="${y + ROW / 2 - 5}" width="10" height="10" transform="rotate(45 ${cx} ${y + ROW / 2})" fill="${m.completed ? "#16a34a" : "#f59e0b"}"/><text x="${cx + 10}" y="${y + 18}" font-size="10" fill="#64748b">${esc(m.title)}</text>`);
    }
    y += ROW;
  }
  for (const l of input.lists) {
    const tasks = all.filter((t) => t.tasklist_id === l.id);
    if (!tasks.length) continue;
    rows.push(`<rect x="0" y="${y}" width="${width}" height="24" fill="#f1f5f9"/><text x="10" y="${y + 16}" font-weight="600">${esc(l.name)} (${tasks.length})</text>`);
    y += 24;
    for (const t of tasks) {
      const crit = input.critical.has(t.id);
      rows.push(`<line x1="0" x2="${width}" y1="${y + ROW}" y2="${y + ROW}" stroke="#e2e8f0"/>`);
      const label = t.title.length > 38 ? `${t.title.slice(0, 37)}…` : t.title;
      rows.push(`<text x="10" y="${y + 18}" fill="${crit ? "#b91c1c" : t.completed ? "#94a3b8" : "#0f172a"}"${t.completed ? ' text-decoration="line-through"' : ""}>${esc(label)}</text>`);
      const b = input.baseline?.[t.id] && span(input.baseline[t.id]);
      if (b) rows.push(`<rect x="${x(b.s)}" y="${y + ROW - 7}" width="${Math.max(px, x(b.e) - x(b.s) + px)}" height="4" rx="2" fill="#94a3b8" opacity="0.7"/>`);
      const s = span(t);
      if (s) {
        const bx = x(s.s);
        const bw = Math.max(px, x(s.e) - bx + px);
        const color = t.completed ? "#16a34a" : crit ? "#dc2626" : t.stage_color || "#6366f1";
        const top = y + 5;
        const h = b ? 14 : 18;
        rows.push(`<rect x="${bx}" y="${top}" width="${bw}" height="${h}" rx="4" fill="${color}" opacity="0.3"/>`);
        rows.push(`<rect x="${bx}" y="${top}" width="${(bw * t.progress) / 100}" height="${h}" rx="4" fill="${color}"/>`);
        if (crit) rows.push(`<rect x="${bx}" y="${top}" width="${bw}" height="${h}" rx="4" fill="none" stroke="#dc2626" stroke-width="1.5"/>`);
        pos.set(t.id, { y: top + h / 2, x1: bx, x2: bx + bw });
      }
      y += ROW;
    }
  }
  const height = y + 10;

  // Header: months and day/week ticks.
  const head: string[] = [`<rect x="0" y="0" width="${width}" height="${HEAD}" fill="#fff"/>`, `<text x="10" y="24" font-size="15" font-weight="700">${esc(input.title)}</text>`];
  let lastMonth = "";
  for (let i = 0; i < days; i++) {
    const d = add(from, i);
    const dt = new Date(ms(d));
    const month = dt.toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
    if (month !== lastMonth) { head.push(`<line x1="${x(d)}" x2="${x(d)}" y1="34" y2="${height}" stroke="#e2e8f0"/><text x="${x(d) + 4}" y="48" font-size="11" font-weight="600">${month}</text>`); lastMonth = month; }
    const day = dt.getUTCDay();
    if (px >= 18) {
      if (day === 0 || day === 6) head.push(`<rect x="${x(d)}" y="${HEAD}" width="${px}" height="${height - HEAD}" fill="#f1f5f9" opacity="0.6"/>`);
      head.push(`<text x="${x(d) + px / 2}" y="64" font-size="9" text-anchor="middle" fill="#64748b">${dt.getUTCDate()}</text>`);
    } else if (day === 1 && px >= 8) head.push(`<text x="${x(d) + 2}" y="64" font-size="9" fill="#64748b">${dt.getUTCDate()}</text>`);
  }
  head.push(`<line x1="0" x2="${width}" y1="${HEAD}" y2="${HEAD}" stroke="#cbd5e1"/><line x1="${LEFT}" x2="${LEFT}" y1="34" y2="${height}" stroke="#cbd5e1"/>`);

  const arrows = input.dependencies.map((d) => {
    const a = pos.get(d.predecessor_id);
    const b = pos.get(d.successor_id);
    if (!a || !b) return "";
    const crit = input.critical.has(d.predecessor_id) && input.critical.has(d.successor_id);
    const mid = a.x2 + 6;
    const path = b.x1 - 6 >= mid ? `M${a.x2},${a.y} H${mid} V${b.y} H${b.x1 - 2}` : `M${a.x2},${a.y} h6 V${(a.y + b.y) / 2} H${b.x1 - 8} V${b.y} H${b.x1 - 2}`;
    return `<path d="${path}" fill="none" stroke="${crit ? "#dc2626" : "#64748b"}" stroke-width="1.3" marker-end="url(#${crit ? "ac" : "a"})"/>`;
  }).join("");
  const todayX = x(input.today) + px / 2;
  return {
    width, height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter, -apple-system, Segoe UI, Roboto, sans-serif" font-size="12">
<defs><marker id="a" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#64748b"/></marker><marker id="ac" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#dc2626"/></marker></defs>
<rect width="100%" height="100%" fill="#fff"/>${head.join("")}${rows.join("")}${arrows}
<line x1="${todayX}" x2="${todayX}" y1="${HEAD}" y2="${height}" stroke="#2563eb" stroke-width="1.5"/></svg>`,
  };
}

/** Render the SVG to a PNG and download it. */
export async function downloadGanttPng(input: GanttImageInput, filename: string) {
  const { svg, width, height } = ganttSvg(input);
  const scale = Math.min(2, 16000 / width, 16000 / height);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error("Could not draw the chart")); img.src = url; });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not draw the chart");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("Could not create the image");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } finally {
    URL.revokeObjectURL(url);
  }
}
