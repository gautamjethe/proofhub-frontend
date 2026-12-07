"use client";
/* eslint-disable @next/next/no-img-element -- uploads are permission-checked via the session cookie, so they bypass the Next image optimizer */
import clsx from "clsx";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Bookmark, Download, Hash, MessagesSquare, Paperclip, Plus, Reply, Search, Send, SmilePlus, X } from "lucide-react";
import { api, fileUrl } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { dayHeading, formatBytes, relTime, timeOfDay } from "@/lib/format";
import { renderMessage } from "@/lib/markdown";
import { useUser } from "@/components/providers/AuthProvider";
import { useRealtime, useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Popover } from "@/components/ui/Popover";
import { PREVIEWABLE, fileIcon } from "@/components/files/fileIcon";
import { CountBadge, EmptyState, Spinner } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import type { Attachment, ChatChannel, ChatMessage, Reaction, UserRow } from "@/lib/types";

const REACTIONS = ["👍", "❤️", "😂", "🎉", "😮", "😢", "🙏", "✅"];
const MAX_FILES = 10;

function ChatInner() {
  const me = useUser();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { online, presenceReady } = useRealtime();
  const channels = useApi<{ channels: ChatChannel[]; online: string[] }>("/chat/channels");
  const people = useApi<{ users: UserRow[] }>("/users");
  const [active, setActiveState] = useState<string | null>(params.get("c"));
  // Phones show either the channel list or one conversation.
  const [showConvo, setShowConvo] = useState(!!params.get("c"));
  const setActive = useCallback((id: string) => { setActiveState(id); setShowConvo(true); }, []);
  const [q, setQ] = useState("");
  const [groupModal, setGroupModal] = useState(params.get("new") === "group");

  const initialOnline = useMemo(() => new Set(channels.data?.online || []), [channels.data]);
  // Live presence wins once the socket has its snapshot; the page-load list only fills the gap before that.
  const isOnline = (id: string) => (presenceReady ? online.has(id) : initialOnline.has(id));

  const openDirect = useCallback(async (userId: string) => {
    try {
      const { channel_id } = await api.post<{ channel_id: string }>("/chat/direct", { user_id: userId });
      await channels.reload();
      setActive(channel_id);
    } catch (e) { toast.error(e); }
  }, [channels, toast, setActive]);

  // Deep link from the command palette: /chat?user=<id>
  const deepUser = params.get("user");
  useEffect(() => { if (deepUser) { openDirect(deepUser); router.replace("/chat"); } }, [deepUser]); // eslint-disable-line react-hooks/exhaustive-deps

  // Default to Saved messages / first channel.
  useEffect(() => { if (!active && channels.data?.channels.length) setActiveState(channels.data.channels.find((c) => c.type !== "saved")?.id || channels.data.channels[0].id); }, [channels.data, active]);

  useSocketEvent<ChatMessage>("chat:message", (m) => {
    channels.setData((d) => {
      if (!d) return d;
      if (!d.channels.some((c) => c.id === m.channel_id)) { channels.reload(); return d; }
      const list = d.channels.map((c) => (c.id === m.channel_id ? { ...c, last_body: m.body || (m.attachments?.length ? "📎 Attachment" : ""), last_message_at: m.created_at, unread: c.id === active || m.user_id === me.id ? 0 : c.unread + 1 } : c));
      const saved = list.filter((c) => c.type === "saved");
      const rest = list.filter((c) => c.type !== "saved").sort((a, b) => (b.last_message_at || "").localeCompare(a.last_message_at || ""));
      return { ...d, channels: [...saved, ...rest] };
    });
  });
  useSocketEvent("chat:channel", () => channels.reload());

  const list = (channels.data?.channels || []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));
  const dmUserIds = new Set((channels.data?.channels || []).filter((c) => c.type === "direct").map((c) => c.other?.id));
  const others = (people.data?.users || []).filter((u) => u.id !== me.id && !dmUserIds.has(u.id) && u.full_name.toLowerCase().includes(q.toLowerCase()));
  const current = channels.data?.channels.find((c) => c.id === active) || null;

  return (
    <div className="flex h-full bg-surface">
      <aside className={clsx("flex w-72 shrink-0 flex-col border-r border-border max-md:w-full max-md:border-r-0", showConvo && "max-md:hidden")}>
        <div className="flex h-12 items-center gap-2 px-4">
          <h1 className="text-[15px] font-semibold">Chat</h1>
          <IconButton label="New group" className="ml-auto" onClick={() => setGroupModal(true)}><Plus className="size-4" /></IconButton>
        </div>
        <div className="px-3 pb-2">
          <div className="relative"><Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" /><input className="input pl-7" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {!channels.data && <div className="p-6 text-center"><Spinner /></div>}
          {list.map((c) => (
            <button key={c.id} onClick={() => setActive(c.id)} className={clsx("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left", c.id === active ? "bg-primary-soft" : "hover:bg-surface-3")}>
              {c.type === "saved" ? <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-primary"><Bookmark className="size-4" /></span>
                : c.type === "group" ? <span className="flex size-8 items-center justify-center rounded-full bg-surface-3 text-muted"><Hash className="size-4" /></span>
                : <Avatar user={c.other} size="md" online={c.other ? isOnline(c.other.id) : undefined} />}
              <span className="min-w-0 flex-1">
                <span className={clsx("block truncate", c.unread ? "font-semibold" : "")}>{c.name}</span>
                {c.last_body && <span className="block truncate text-xs text-subtle">{c.last_body}</span>}
              </span>
              {c.unread > 0 ? <CountBadge n={c.unread} /> : c.last_message_at && <span className="text-[10px] text-subtle">{relTime(c.last_message_at)}</span>}
            </button>
          ))}
          {others.length > 0 && <div className="px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-subtle">People</div>}
          {others.map((u) => (
            <button key={u.id} onClick={() => openDirect(u.id)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-surface-3">
              <Avatar user={u} size="md" online={isOnline(u.id)} />
              <span className="min-w-0 flex-1 truncate">{u.full_name}</span>
            </button>
          ))}
        </div>
      </aside>
      <section className={clsx("flex min-w-0 flex-1 flex-col", !showConvo && "max-md:hidden")}>
        {current ? <Conversation key={current.id} channel={current} isOnline={isOnline} onBack={() => setShowConvo(false)} onRead={() => channels.setData((d) => d && { ...d, channels: d.channels.map((c) => (c.id === current.id ? { ...c, unread: 0 } : c)) })} />
          : <EmptyState icon={<MessagesSquare />} title="Collaborate with teams and clients" body="Start one-on-one and group chats with people in your company." />}
      </section>
      {groupModal && <NewGroupModal users={(people.data?.users || []).filter((u) => u.id !== me.id)} onClose={() => { setGroupModal(false); router.replace("/chat"); }}
        onCreated={async (id) => { setGroupModal(false); await channels.reload(); setActive(id); }} />}
    </div>
  );
}

function Conversation({ channel, isOnline, onRead, onBack }: { channel: ChatChannel; isOnline: (id: string) => boolean; onRead: () => void; onBack: () => void }) {
  const me = useUser();
  const toast = useToast();
  const { socket } = useRealtime();
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [readState, setReadState] = useState<{ user_id: string; last_read_at: string | null }[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [lightbox, setLightbox] = useState<Attachment | null>(null);
  const [tapped, setTapped] = useState<string | null>(null); // touch screens: tap a message to show its actions
  const fileInput = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const lastTyping = useRef(0);

  const markRead = useCallback(() => { api.post(`/chat/channels/${channel.id}/read`).catch(() => {}); onRead(); }, [channel.id, onRead]);

  useEffect(() => {
    api.get<{ messages: ChatMessage[]; read_state: typeof readState; has_more: boolean }>(`/chat/channels/${channel.id}/messages`)
      .then((r) => { setMessages(r.messages); setReadState(r.read_state); setHasMore(r.has_more); markRead(); })
      .catch((e) => toast.error(e));
  }, [channel.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!socket) return;
    const join = () => socket.emit("channel:join", channel.id);
    join();
    socket.on("connect", join);
    return () => { socket.off("connect", join); };
  }, [socket, channel.id]);

  useSocketEvent<ChatMessage>("chat:message", (m) => {
    if (m.channel_id !== channel.id) return;
    setMessages((cur) => (cur && !cur.some((x) => x.id === m.id) ? [...cur.filter((x) => !(x.pending && x.body === m.body && m.user_id === me.id && !x.attachments?.length === !m.attachments?.length)), m] : cur));
    setTyping(null);
    if (m.user_id !== me.id) markRead();
  });
  useSocketEvent<{ messageId: string; channelId: string; reactions: Reaction[] }>("chat:reaction", (e) => {
    if (e.channelId === channel.id) setMessages((cur) => cur && cur.map((m) => (m.id === e.messageId ? { ...m, reactions: e.reactions } : m)));
  });
  useSocketEvent<{ channelId: string; userId: string; at: string }>("chat:read", (e) => {
    if (e.channelId === channel.id) setReadState((rs) => rs.map((r) => (r.user_id === e.userId ? { ...r, last_read_at: e.at } : r)));
  });
  useSocketEvent<{ channelId: string; userId: string; name: string }>("channel:typing", (e) => {
    if (e.channelId !== channel.id || e.userId === me.id) return;
    setTyping(e.name);
    setTimeout(() => setTyping((t) => (t === e.name ? null : t)), 3000);
  });

  useEffect(() => {
    const el = scroller.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);

  const loadOlder = async () => {
    if (!messages?.length) return;
    const el = scroller.current!;
    const prevHeight = el.scrollHeight;
    const r = await api.get<{ messages: ChatMessage[]; has_more: boolean }>(`/chat/channels/${channel.id}/messages?before=${encodeURIComponent(messages[0].created_at)}`);
    setMessages((cur) => [...r.messages, ...(cur || [])]);
    setHasMore(r.has_more);
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - prevHeight; });
  };

  const addFiles = (list: FileList | File[] | null) => {
    if (!list) return;
    const arr = Array.from(list);
    if (!arr.length) return;
    setFiles((cur) => {
      const next = [...cur, ...arr];
      if (next.length > MAX_FILES) toast.error(new Error(`You can attach up to ${MAX_FILES} files per message`));
      return next.slice(0, MAX_FILES);
    });
  };

  const toggleReaction = async (m: ChatMessage, emoji: string) => {
    const before = m.reactions || [];
    const mine = before.find((r) => r.emoji === emoji)?.user_ids.includes(me.id);
    const optimistic = mine
      ? before.map((r) => (r.emoji === emoji ? { ...r, user_ids: r.user_ids.filter((u) => u !== me.id) } : r)).filter((r) => r.user_ids.length)
      : before.some((r) => r.emoji === emoji) ? before.map((r) => (r.emoji === emoji ? { ...r, user_ids: [...r.user_ids, me.id] } : r)) : [...before, { emoji, user_ids: [me.id] }];
    setMessages((cur) => cur && cur.map((x) => (x.id === m.id ? { ...x, reactions: optimistic } : x)));
    try {
      const { reactions } = await api.post<{ reactions: Reaction[] }>(`/chat/messages/${m.id}/reactions`, { emoji });
      setMessages((cur) => cur && cur.map((x) => (x.id === m.id ? { ...x, reactions } : x)));
    } catch (e) {
      toast.error(e);
      setMessages((cur) => cur && cur.map((x) => (x.id === m.id ? { ...x, reactions: before } : x)));
    }
  };

  const send = async () => {
    const text = body.trim();
    if (!text && !files.length) return;
    if (progress !== null) return;
    const attach = files;
    const temp: ChatMessage = { id: `tmp-${Date.now()}`, channel_id: channel.id, user_id: me.id, body: text, reply_to_id: replyTo?.id || null, reply_body: replyTo?.body, reply_name: replyTo?.full_name, created_at: new Date().toISOString(), full_name: me.full_name, avatar_color: me.avatar_color, pending: true,
      attachments: attach.map((f, i) => ({ id: `tmp${i}`, original_name: f.name, mime_type: "", size_bytes: f.size })) };
    atBottom.current = true;
    setMessages((cur) => [...(cur || []), temp]);
    setBody("");
    setReplyTo(null);
    setFiles([]);
    try {
      let message: ChatMessage;
      if (attach.length) {
        const fd = new FormData();
        attach.forEach((f) => fd.append("files", f));
        fd.append("body", text);
        if (temp.reply_to_id) fd.append("reply_to_id", temp.reply_to_id);
        setProgress(0);
        ({ message } = await api.upload<{ message: ChatMessage }>(`/chat/channels/${channel.id}/messages/upload`, fd, setProgress));
      } else {
        ({ message } = await api.post<{ message: ChatMessage }>(`/chat/channels/${channel.id}/messages`, { body: text, reply_to_id: temp.reply_to_id }));
      }
      setMessages((cur) => (cur || []).filter((m) => m.id !== temp.id && m.id !== message.id).concat(message));
    } catch (e) {
      toast.error(e);
      setMessages((cur) => (cur || []).filter((m) => m.id !== temp.id));
      setBody(text);
      setFiles(attach);
    } finally { setProgress(null); }
  };

  const otherRead = channel.type === "direct" ? readState[0]?.last_read_at : null;
  const lastMine = [...(messages || [])].reverse().find((m) => m.user_id === me.id && !m.pending);
  const seen = !!(lastMine && otherRead && new Date(otherRead) >= new Date(lastMine.created_at));

  return (
    <div className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
      onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}>
      <header className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border px-4 max-md:px-2">
        <IconButton label="Back to chats" className="size-9 md:hidden" onClick={onBack}><ArrowLeft className="size-5" /></IconButton>
        {channel.type === "direct" && channel.other ? <Avatar user={channel.other} size="sm" online={isOnline(channel.other.id)} /> : channel.type === "group" ? <Hash className="size-4 text-muted" /> : <Bookmark className="size-4 text-primary" />}
        <div className="min-w-0">
          <div className="truncate font-semibold leading-tight">{channel.name}</div>
          <div className="text-xs text-muted">
            {channel.type === "direct" && channel.other ? (isOnline(channel.other.id) ? "Online" : "Offline") : channel.type === "group" ? `${channel.members.length} members` : "Notes, links and drafts for yourself"}
          </div>
        </div>
      </header>
      <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 max-md:px-3">
        {!messages ? <div className="p-8 text-center"><Spinner /></div> : (
          <>
            {hasMore && <div className="mb-3 text-center"><Button size="sm" variant="ghost" onClick={loadOlder}>Load earlier messages</Button></div>}
            {!messages.length && <EmptyState icon={<MessagesSquare />} title={channel.type === "saved" ? "Your saved messages" : "Say hello 👋"} body={channel.type === "saved" ? "Jot down notes, links and snippets. Only you can see them." : undefined} />}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
              const grouped = !newDay && prev && prev.user_id === m.user_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000 && !m.reply_to_id;
              const d = new Date(m.created_at);
              return (
                <div key={m.id}>
                  {newDay && <div className="my-3 flex items-center gap-3 text-[11px] font-medium text-subtle"><div className="h-px flex-1 bg-border" />{dayHeading(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)}<div className="h-px flex-1 bg-border" /></div>}
                  <div onClick={(e) => { if (!(e.target as HTMLElement).closest("button,a,img")) setTapped((t) => (t === m.id ? null : m.id)); }}
                    className={clsx("group relative -mx-2 flex gap-2.5 rounded-md px-2 hover:bg-surface-2", grouped ? "py-0.5" : "mt-2 py-1", m.pending && "opacity-60", tapped === m.id && "bg-surface-2")}>
                    <div className="w-8 shrink-0">{!grouped && <Avatar user={m} size="md" />}</div>
                    <div className="min-w-0 flex-1">
                      {!grouped && <div className="text-[13px]"><span className="font-semibold">{m.full_name}</span><span className="ml-2 text-xs text-subtle">{timeOfDay(m.created_at)}</span></div>}
                      {m.reply_to_id && <div className="mb-1 mt-0.5 border-l-2 border-primary/50 pl-2 text-xs text-muted"><span className="font-medium">{m.reply_name}</span>: <span className="line-clamp-1">{m.reply_body}</span></div>}
                      {m.body && <div className="chat-body break-words text-[13px]">{renderMessage(m.body)}</div>}
                      {!!m.attachments?.length && <Attachments items={m.attachments} pending={m.pending} onPreview={setLightbox} />}
                      {!!m.reactions?.length && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {m.reactions.map((r) => {
                            const mine = r.user_ids.includes(me.id);
                            const names = r.user_ids.map((id) => (id === me.id ? "You" : channel.members.find((u) => u.id === id)?.full_name || "Someone")).join(", ");
                            return (
                              <button key={r.emoji} onClick={() => toggleReaction(m, r.emoji)} title={`${names} reacted with ${r.emoji}`}
                                className={clsx("flex h-6 items-center gap-1 rounded-full border px-2 text-xs", mine ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface hover:bg-surface-3")}>
                                <span>{r.emoji}</span><span className="font-medium">{r.user_ids.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {!m.pending && (
                      <div className={clsx("absolute right-2 top-1 items-center rounded border border-border bg-surface shadow-sm group-focus-within:flex group-hover:flex [&_button]:max-md:p-2", tapped === m.id ? "flex" : "hidden")}>
                        <Popover align="right" trigger={({ toggle }) => <button onClick={toggle} className="p-1 text-muted hover:text-text" aria-label="Add reaction"><SmilePlus className="size-3.5" /></button>}>
                          {(close) => (
                            <div className="flex gap-0.5">
                              {REACTIONS.map((e) => <button key={e} onClick={() => { close(); toggleReaction(m, e); }} className="rounded p-1 text-lg leading-none hover:bg-surface-3" aria-label={`React ${e}`}>{e}</button>)}
                            </div>
                          )}
                        </Popover>
                        <button onClick={() => setReplyTo(m)} className="p-1 text-muted hover:text-text" aria-label="Reply"><Reply className="size-3.5" /></button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {seen && <div className="mt-1 text-right text-[11px] text-subtle">Seen</div>}
          </>
        )}
      </div>
      <div className="border-t border-border p-3 max-md:p-2 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {typing && <div className="mb-1 text-xs italic text-muted">{typing} is typing…</div>}
        {replyTo && (
          <div className="mb-2 flex items-center gap-2 rounded-md bg-surface-2 px-2.5 py-1.5 text-xs">
            <Reply className="size-3.5 text-muted" /><span className="text-muted">Replying to <b>{replyTo.full_name}</b>:</span><span className="truncate">{replyTo.body}</span>
            <button onClick={() => setReplyTo(null)} className="ml-auto text-muted" aria-label="Cancel reply"><X className="size-3.5" /></button>
          </div>
        )}
        {files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {files.map((f, i) => {
              const Icon = fileIcon(f.type, f.name);
              return (
                <span key={`${f.name}${i}`} className="flex max-w-56 items-center gap-1.5 rounded-md border border-border bg-surface-2 py-1 pl-2 pr-1 text-xs">
                  <Icon className="size-3.5 shrink-0 text-muted" /><span className="truncate">{f.name}</span><span className="shrink-0 text-subtle">{formatBytes(f.size)}</span>
                  <button onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} className="rounded p-0.5 text-muted hover:bg-surface-3" aria-label={`Remove ${f.name}`}><X className="size-3" /></button>
                </span>
              );
            })}
          </div>
        )}
        {progress !== null && <div className="mb-2 h-1 overflow-hidden rounded-full bg-surface-3"><div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>}
        <div className="flex items-end gap-2">
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          <IconButton label="Attach files" className="size-9" onClick={() => fileInput.current?.click()}><Paperclip className="size-4" /></IconButton>
          <textarea onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }} value={body} rows={1} placeholder={`Message ${channel.type === "saved" ? "yourself" : channel.name}`} className="input field-sizing-content max-h-40 min-h-9 py-2"
            onChange={(e) => {
              setBody(e.target.value);
              if (socket && Date.now() - lastTyping.current > 2000) { lastTyping.current = Date.now(); socket.emit("channel:typing", channel.id); }
            }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <Button onClick={send} disabled={(!body.trim() && !files.length) || progress !== null} className="h-9" aria-label="Send"><Send className="size-4" /></Button>
        </div>
        <div className="mt-1 text-[11px] text-subtle max-md:hidden">**bold**, _italic_, `code`, ```code block``` · Shift+Enter for a new line · drop or paste files to attach</div>
      </div>
      {dragging && <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary-soft/80 text-sm font-medium text-primary">Drop files to attach</div>}
      {lightbox && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/85" onClick={() => setLightbox(null)}>
          <div className="flex items-center gap-3 p-3 text-white" onClick={(e) => e.stopPropagation()}>
            <span className="truncate font-medium">{lightbox.original_name}</span>
            <a href={fileUrl(lightbox.id, true)} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-white/10"><Download className="size-4" />Download</a>
            <button onClick={() => setLightbox(null)} className="rounded-md p-1 hover:bg-white/10" aria-label="Close preview"><X className="size-5" /></button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-6"><img src={fileUrl(lightbox.id)} alt={lightbox.original_name} className="max-h-full max-w-full rounded object-contain" onClick={(e) => e.stopPropagation()} /></div>
        </div>
      )}
    </div>
  );
}

function Attachments({ items, pending, onPreview }: { items: Attachment[]; pending?: boolean; onPreview: (a: Attachment) => void }) {
  const images = items.filter((a) => PREVIEWABLE.includes(a.mime_type));
  const others = items.filter((a) => !PREVIEWABLE.includes(a.mime_type));
  return (
    <div className="mt-1 space-y-1.5">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {images.map((a) => (
            <button key={a.id} onClick={() => onPreview(a)} className="overflow-hidden rounded-md border border-border" aria-label={`Preview ${a.original_name}`}>
              <img src={fileUrl(a.id)} alt={a.original_name} loading="lazy" className="max-h-48 max-w-[min(16rem,60vw)] object-cover" />
            </button>
          ))}
        </div>
      )}
      {others.map((a) => {
        const Icon = fileIcon(a.mime_type, a.original_name);
        const inner = <><span className="flex size-8 shrink-0 items-center justify-center rounded bg-surface-3"><Icon className="size-4 text-muted" /></span>
          <span className="min-w-0"><span className="block truncate text-[13px] font-medium">{a.original_name}</span><span className="text-[11px] text-subtle">{pending ? "Uploading…" : formatBytes(Number(a.size_bytes))}</span></span>
          {!pending && <Download className="ml-auto size-4 shrink-0 text-muted" />}</>;
        return pending
          ? <div key={a.id} className="flex w-72 max-w-full items-center gap-2.5 rounded-md border border-border bg-surface p-2">{inner}</div>
          : <a key={a.id} href={fileUrl(a.id, true)} className="flex w-72 max-w-full items-center gap-2.5 rounded-md border border-border bg-surface p-2 hover:bg-surface-3">{inner}</a>;
      })}
    </div>
  );
}

function NewGroupModal({ users, onClose, onCreated }: { users: UserRow[]; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const create = async () => {
    if (!name.trim() || !ids.length) return;
    setSaving(true);
    try { const { channel_id } = await api.post<{ channel_id: string }>("/chat/groups", { name: name.trim(), member_ids: ids }); onCreated(channel_id); }
    catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  return (
    <Modal title="New group chat" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={create} loading={saving} disabled={!name.trim() || !ids.length}>Create group</Button></>}>
      <div className="space-y-3">
        <input className="input" placeholder="Group name, e.g. design-team" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <UserPicker users={users} value={ids} onChange={setIds} max={300} />
      </div>
    </Modal>
  );
}

export default function ChatPage() { return <Suspense><ChatInner /></Suspense>; }
