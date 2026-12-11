"use client";
import clsx from "clsx";
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Avatar } from "./Avatar";
import type { UserLite } from "@/lib/types";

const TOKEN_RE = /@\[([^\]\n]{1,160})\]\(([0-9a-f-]{36})\)/g;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "@Priya Nair" → "@[Priya Nair](id)" for every known person named in the text (longest names first). */
export function encodeMentions(text: string, users: UserLite[]) {
  const sorted = [...users].sort((a, b) => b.full_name.length - a.full_name.length);
  let out = text;
  for (const u of sorted) {
    const re = new RegExp(`(^|[^\\w\\[])@${escapeRe(u.full_name)}(?![\\w])`, "g");
    out = out.replace(re, (_m, pre) => `${pre}@[${u.full_name}](${u.id})`);
  }
  return out;
}

/** "@[Priya Nair](id)" → "@Priya Nair", for editing existing text. */
export const decodeMentions = (body: string) => body.replace(TOKEN_RE, "@$1");

type Props = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
  users: UserLite[];
  /** Where the suggestion list opens. */
  placement?: "above" | "below";
};

/**
 * A textarea with @mention suggestions. The text keeps plain "@Full Name"; call encodeMentions()
 * with the same users before sending, so the server gets mention tokens.
 */
export const MentionTextarea = forwardRef<HTMLTextAreaElement, Props>(function MentionTextarea(
  { value, onChange, users, placement = "above", onKeyDown, className, ...rest }, ref,
) {
  const inner = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLTextAreaElement);
  const [query, setQuery] = useState<{ text: string; start: number } | null>(null);
  const [index, setIndex] = useState(0);

  const matches = useMemo(() => {
    if (!query) return [];
    const q = query.text.toLowerCase();
    return users
      .filter((u) => !q || u.full_name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || u.full_name.toLowerCase().startsWith(q))
      .slice(0, 6);
  }, [query, users]);

  const detect = (text: string, caret: number) => {
    const before = text.slice(0, caret);
    const m = /(^|\s)@([^\s@]{0,30}(?: [^\s@]{0,30})?)$/.exec(before);
    if (m && users.length) { setQuery({ text: m[2], start: caret - m[2].length - 1 }); setIndex(0); } else setQuery(null);
  };

  const pick = (u: UserLite) => {
    if (!query || !inner.current) return;
    const caret = inner.current.selectionStart;
    const next = `${value.slice(0, query.start)}@${u.full_name} ${value.slice(caret)}`;
    onChange(next);
    setQuery(null);
    const pos = query.start + u.full_name.length + 2;
    requestAnimationFrame(() => { inner.current?.focus(); inner.current?.setSelectionRange(pos, pos); });
  };

  const open = !!query && matches.length > 0;
  return (
    <div className="relative min-w-0 flex-1">
      <textarea
        ref={inner}
        value={value}
        className={className}
        onChange={(e) => { onChange(e.target.value); detect(e.target.value, e.target.selectionStart); }}
        onClick={(e) => detect(value, (e.target as HTMLTextAreaElement).selectionStart)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        onKeyDown={(e) => {
          if (open) {
            if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => (i + 1) % matches.length); return; }
            if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => (i - 1 + matches.length) % matches.length); return; }
            if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(matches[index]); return; }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setQuery(null); return; }
          }
          onKeyDown?.(e);
        }}
        aria-autocomplete="list"
        {...rest}
      />
      {open && (
        <div role="listbox" className={clsx("absolute left-0 z-40 w-64 max-w-full overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg", placement === "above" ? "bottom-full mb-1" : "top-full mt-1")}>
          <div className="px-2.5 pb-1 pt-0.5 text-[11px] text-subtle">Mention someone</div>
          {matches.map((u, i) => (
            <button key={u.id} type="button" role="option" aria-selected={i === index}
              onMouseDown={(e) => { e.preventDefault(); pick(u); }}
              className={clsx("flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px]", i === index ? "bg-primary-soft" : "hover:bg-surface-3")}>
              <Avatar user={u} size="xs" /><span className="truncate">{u.full_name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
