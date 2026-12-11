import { Fragment, type ReactNode } from "react";

/**
 * Tiny, safe markdown subset for chat: ```blocks```, `code`, **bold**, _italic_/*italic*, and http(s) links.
 * Produces React nodes only (never HTML strings), so user content cannot inject markup.
 */
export function renderMessage(text: string): ReactNode {
  const parts = text.split(/```(?:[a-z]*\n)?([\s\S]*?)```/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <pre key={i} className="my-1 overflow-x-auto rounded-md bg-surface-3 p-2 font-mono text-xs">{part.replace(/\n$/, "")}</pre>
    ) : (
      <Fragment key={i}>{part.split("\n").map((line, j, arr) => <Fragment key={j}>{inline(line)}{j < arr.length - 1 && <br />}</Fragment>)}</Fragment>
    ),
  );
}

const TOKEN = /(@\[[^\]\n]{1,160}\]\([0-9a-f-]{36}\)|`[^`]+`|\*\*[^*]+\*\*|_[^_]+_|\*[^*]+\*|https?:\/\/[^\s<]+)/g;

function inline(line: string): ReactNode[] {
  return line.split(TOKEN).filter(Boolean).map((tok, k) => {
    const mention = /^@\[([^\]\n]{1,160})\]\(([0-9a-f-]{36})\)$/.exec(tok);
    if (mention) return <span key={k} data-user={mention[2]} className="mention rounded bg-primary-soft px-0.5 font-medium text-primary">@{mention[1]}</span>;
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) return <code key={k} className="rounded bg-surface-3 px-1 font-mono text-[12px]">{tok.slice(1, -1)}</code>;
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) return <strong key={k}>{tok.slice(2, -2)}</strong>;
    if ((tok.startsWith("_") && tok.endsWith("_")) || (tok.startsWith("*") && tok.endsWith("*"))) if (tok.length > 2) return <em key={k}>{tok.slice(1, -1)}</em>;
    if (/^https?:\/\//.test(tok)) return <a key={k} href={tok} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline">{tok}</a>;
    return <Fragment key={k}>{tok}</Fragment>;
  });
}

/** Block-level markdown for notes/discussions: headings, lists, quotes, code blocks, paragraphs. Safe (React nodes only). */
export function renderMarkdown(text: string): ReactNode {
  const out: ReactNode[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      i++;
      out.push(<pre key={key++} className="my-2 overflow-x-auto rounded-md bg-surface-3 p-3 font-mono text-xs">{buf.join("\n")}</pre>);
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      const cls = h[1].length === 1 ? "mt-4 mb-2 text-xl font-semibold" : h[1].length === 2 ? "mt-4 mb-1.5 text-base font-semibold" : "mt-3 mb-1 text-sm font-semibold";
      out.push(<div key={key++} role="heading" aria-level={h[1].length} className={cls}>{inline(h[2])}</div>);
      i++;
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ""));
      const List = ordered ? "ol" : "ul";
      out.push(<List key={key++} className={`my-2 space-y-0.5 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>{items.map((it, j) => <li key={j}>{taskItem(it)}</li>)}</List>);
      continue;
    }
    if (line.startsWith(">")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) buf.push(lines[i++].replace(/^>\s?/, ""));
      out.push(<blockquote key={key++} className="my-2 border-l-2 border-border-strong pl-3 text-muted">{buf.map((b, j) => <div key={j}>{inline(b)}</div>)}</blockquote>);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|>|\s*([-*]|\d+\.)\s)/.test(lines[i])) buf.push(lines[i++]);
    out.push(<p key={key++} className="my-2 leading-relaxed">{buf.map((b, j) => <Fragment key={j}>{inline(b)}{j < buf.length - 1 && <br />}</Fragment>)}</p>);
  }
  return out;
}

function taskItem(t: string) {
  const m = /^\[( |x)\]\s+(.*)$/i.exec(t);
  if (!m) return inline(t);
  return <span className="inline-flex items-center gap-1.5"><input type="checkbox" checked={m[1].toLowerCase() === "x"} readOnly className="accent-[var(--success)]" />{inline(m[2])}</span>;
}

/** Mention tokens to plain "@Name", for previews and one-line summaries. */
export const mentionPlain = (text: string | null | undefined) => (text || "").replace(/@\[([^\]\n]{1,160})\]\([0-9a-f-]{36}\)/g, "@$1");
