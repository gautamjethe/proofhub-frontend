"use client";
/* eslint-disable @next/next/no-img-element -- uploads are permission-checked via the session cookie, so they bypass the Next image optimizer */
import clsx from "clsx";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Bookmark, Download, Hash, MessageSquareReply, MessagesSquare, MoreHorizontal, Paperclip, Pencil, Pin, PinOff, Plus, Reply, Search, Send, SmilePlus, Trash2, X } from "lucide-react";
import { api, fileUrl } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { dayHeading, formatBytes, relTime, timeOfDay } from "@/lib/format";
import { mentionPlain, renderMessage } from "@/lib/markdown";
import { MentionTextarea, decodeMentions, encodeMentions } from "@/components/ui/MentionTextarea";
import { useUser } from "@/components/providers/AuthProvider";
import { useRealtime, useSocketEvent } from "@/components/providers/RealtimeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, IconButton } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { MenuItem, Popover } from "@/components/ui/Popover";
import { PREVIEWABLE, fileIcon } from "@/components/files/fileIcon";
import { CountBadge, EmptyState, Spinner } from "@/components/ui/misc";
import { UserPicker } from "@/components/ui/UserPicker";
import type { Attachment, ChatChannel, ChatMessage, ChatSearchResult, Reaction, UserRow } from "@/lib/types";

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
  // A message to show when a conversation opens (from search or a notification link).
  const [focus, setFocus] = useState<Focus | null>(params.get("thread") ? { messageId: params.get("thread")!, threadRootId: params.get("thread") } : null);
  const found = useChatSearch(q);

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
    if (m.thread_root_id) return; // thread replies don't move the conversation list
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
          <div className="relative"><Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" /><input className="input pl-7" placeholder="Search people and messages…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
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
                {c.last_body && <span className="block truncate text-xs text-subtle">{mentionPlain(c.last_body)}</span>}
              </span>
              {c.unread > 0 ? <CountBadge n={c.unread} /> : c.last_message_at && <span className="text-[10px] text-subtle">{relTime(c.last_message_at)}</span>}
            </button>
          ))}
          {q.trim().length >= 2 && (
            <>
              <div className="px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-subtle">Messages</div>
              <SearchResults state={found} query={q} showChannel onPick={(r) => { setFocus({ messageId: r.id, threadRootId: r.thread_root_id }); setActive(r.channel_id); }} />
            </>
          )}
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
        {current ? <Conversation key={current.id} channel={current} isOnline={isOnline} focus={focus} onFocused={() => setFocus(null)} onBack={() => setShowConvo(false)} onRead={() => channels.setData((d) => d && { ...d, channels: d.channels.map((c) => (c.id === current.id ? { ...c, unread: 0 } : c)) })} />
          : <EmptyState icon={<MessagesSquare />} title="Collaborate with teams and clients" body="Start one-on-one and group chats with people in your company." />}
      </section>
      {groupModal && <NewGroupModal users={(people.data?.users || []).filter((u) => u.id !== me.id)} onClose={() => { setGroupModal(false); router.replace("/chat"); }}
        onCreated={async (id) => { setGroupModal(false); await channels.reload(); setActive(id); }} />}
    </div>
  );
}

type Focus = { messageId: string; threadRootId: string | null };

function Conversation({ channel, isOnline, onRead, onBack, focus, onFocused }: {
  channel: ChatChannel; isOnline: (id: string) => boolean; onRead: () => void; onBack: () => void; focus: Focus | null; onFocused: () => void;
}) {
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
  const [panel, setPanel] = useState<{ kind: "thread"; rootId: string } | { kind: "pins" } | { kind: "search" } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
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
    if (m.channel_id !== channel.id || m.thread_root_id) return;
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

  // Jump to a searched-for message, or open its thread.
  useEffect(() => {
    if (!focus || !messages) return;
    if (focus.threadRootId) setPanel({ kind: "thread", rootId: focus.threadRootId });
    else showMessage(focus.messageId);
    onFocused();
  }, [focus, messages]); // eslint-disable-line react-hooks/exhaustive-deps

  const showMessage = (id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) { toast.error(new Error("That message is further back. Use “Load earlier messages” to find it.")); return; }
    atBottom.current = false;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setHighlight(id);
    setTimeout(() => setHighlight((h) => (h === id ? null : h)), 2000);
  };

  const replace = (m: ChatMessage) => setMessages((cur) => cur && cur.map((x) => (x.id === m.id ? { ...x, ...m } : x)));
  useSocketEvent<ChatMessage>("chat:updated", (m) => { if (m.channel_id === channel.id && !m.thread_root_id) replace(m); });

  const saveEdit = async (m: ChatMessage, text: string) => {
    const others = channel.type === "group" ? channel.members.filter((u) => u.id !== me.id) : [];
    const next = encodeMentions(text.trim(), others);
    setEditing(null);
    if (!next || next === m.body) return;
    try { const { message } = await api.patch<{ message: ChatMessage }>(`/chat/messages/${m.id}`, { body: next }); replace(message); }
    catch (e) { toast.error(e); }
  };
  const doDelete = async () => {
    if (!deleting) return;
    try { const { message } = await api.del<{ message: ChatMessage }>(`/chat/messages/${deleting.id}`); replace(message); setDeleting(null); }
    catch (e) { toast.error(e); }
  };
  const togglePin = async (m: ChatMessage) => {
    try {
      const { message } = m.pinned ? await api.del<{ message: ChatMessage }>(`/chat/messages/${m.id}/pin`) : await api.post<{ message: ChatMessage }>(`/chat/messages/${m.id}/pin`);
      replace(message);
      toast.success(message.pinned ? "Pinned for everyone in this conversation" : "Unpinned");
    } catch (e) { toast.error(e); }
  };
  const canDelete = (m: ChatMessage) => m.user_id === me.id || (channel.type === "group" && channel.created_by === me.id);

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
    const others = channel.type === "group" ? channel.members.filter((u) => u.id !== me.id) : [];
    const text = encodeMentions(body.trim(), others);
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
        <div className="ml-auto flex items-center gap-0.5">
          <IconButton label="Pinned messages" active={panel?.kind === "pins"} onClick={() => setPanel(panel?.kind === "pins" ? null : { kind: "pins" })}><Pin className="size-4" /></IconButton>
          <IconButton label="Search this conversation" active={panel?.kind === "search"} onClick={() => setPanel(panel?.kind === "search" ? null : { kind: "search" })}><Search className="size-4" /></IconButton>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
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
                  <MessageRow m={m} grouped={!!grouped} channel={channel} tapped={tapped === m.id} highlighted={highlight === m.id}
                    onTap={() => setTapped((t) => (t === m.id ? null : m.id))} onReact={(e) => toggleReaction(m, e)} onPreview={setLightbox}
                    onReply={() => setReplyTo(m)} onThread={() => setPanel({ kind: "thread", rootId: m.id })} onPin={() => togglePin(m)}
                    editing={editing === m.id} onEdit={() => setEditing(m.id)} onCancelEdit={() => setEditing(null)} onSaveEdit={(t) => saveEdit(m, t)}
                    onDelete={canDelete(m) ? () => setDeleting(m) : undefined} />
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
            <Reply className="size-3.5 text-muted" /><span className="text-muted">Replying to <b>{replyTo.full_name}</b>:</span><span className="truncate">{mentionPlain(replyTo.body)}</span>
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
          <MentionTextarea users={channel.type === "group" ? channel.members.filter((u) => u.id !== me.id) : []}
            onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }} value={body} rows={1} placeholder={`Message ${channel.type === "saved" ? "yourself" : channel.name}${channel.type === "group" ? " · @ to mention" : ""}`} className="input field-sizing-content max-h-40 min-h-9 py-2"
            onChange={(value) => {
              setBody(value);
              if (socket && Date.now() - lastTyping.current > 2000) { lastTyping.current = Date.now(); socket.emit("channel:typing", channel.id); }
            }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <Button onClick={send} disabled={(!body.trim() && !files.length) || progress !== null} className="h-9" aria-label="Send"><Send className="size-4" /></Button>
        </div>
        <div className="mt-1 text-[11px] text-subtle max-md:hidden">**bold**, _italic_, `code`, ```code block``` · Shift+Enter for a new line · drop or paste files to attach</div>
      </div>
      </div>
      {panel?.kind === "thread" && <ThreadPanel key={panel.rootId} channel={channel} rootId={panel.rootId} onClose={() => setPanel(null)} onPreview={setLightbox} canDelete={canDelete} />}
      {panel?.kind === "pins" && <PinsPanel channel={channel} onClose={() => setPanel(null)} onShow={(m) => showMessage(m.id)} onUnpin={togglePin} />}
      {panel?.kind === "search" && <ConversationSearch channel={channel} onClose={() => setPanel(null)}
        onPick={(r) => (r.thread_root_id ? setPanel({ kind: "thread", rootId: r.thread_root_id }) : showMessage(r.id))} />}
      </div>
      {deleting && <ConfirmDialog title="Delete message?" body="The message and its attachments are removed for everyone. Replies in its thread stay." onClose={() => setDeleting(null)} onConfirm={doDelete} />}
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

/** One message: author line, quote, body (or a deleted placeholder), files, reactions, thread link and actions. */
function MessageRow({ m, grouped, channel, tapped, highlighted, onTap, onReact, onPreview, onReply, onThread, onPin, editing, onEdit, onCancelEdit, onSaveEdit, onDelete, inThread }: {
  m: ChatMessage; grouped: boolean; channel: ChatChannel; tapped: boolean; highlighted?: boolean; onTap: () => void;
  onReact: (emoji: string) => void; onPreview: (a: Attachment) => void; onReply?: () => void; onThread?: () => void; onPin?: () => void;
  editing: boolean; onEdit: () => void; onCancelEdit: () => void; onSaveEdit: (text: string) => void; onDelete?: () => void; inThread?: boolean;
}) {
  const me = useUser();
  const [draft, setDraft] = useState("");
  useEffect(() => { if (editing) setDraft(decodeMentions(m.body)); }, [editing, m.body]);
  const mention = channel.type === "group" ? channel.members.filter((u) => u.id !== me.id) : [];
  return (
    <div id={`msg-${m.id}`} onClick={(e) => { if (!(e.target as HTMLElement).closest("button,a,img,textarea")) onTap(); }}
      className={clsx("group relative -mx-2 flex gap-2.5 rounded-md px-2 transition-colors hover:bg-surface-2", grouped ? "py-0.5" : "mt-2 py-1", m.pending && "opacity-60",
        tapped && "bg-surface-2", highlighted && "bg-amber-100 dark:bg-amber-500/15", m.pinned && !inThread && "border-l-2 border-amber-400")}>
      <div className="w-8 shrink-0">{!grouped && <Avatar user={m} size="md" />}</div>
      <div className="min-w-0 flex-1">
        {!grouped && <div className="text-[13px]"><span className="font-semibold">{m.full_name}</span><span className="ml-2 text-xs text-subtle">{timeOfDay(m.created_at)}</span></div>}
        {m.pinned && !inThread && <div className="flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400"><Pin className="size-3" />Pinned{m.pinned_by_name ? ` by ${m.pinned_by_name}` : ""}</div>}
        {m.reply_to_id && !m.deleted && <div className="mb-1 mt-0.5 border-l-2 border-primary/50 pl-2 text-xs text-muted"><span className="font-medium">{m.reply_name}</span>: <span className="line-clamp-1">{m.reply_body ? mentionPlain(m.reply_body) : <i>deleted message</i>}</span></div>}
        {m.deleted ? <div className="text-[13px] italic text-subtle">This message was deleted</div>
          : editing ? (
            <div className="mt-0.5">
              <MentionTextarea users={mention} value={draft} onChange={setDraft} rows={2} className="input" autoFocus
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSaveEdit(draft); } if (e.key === "Escape") onCancelEdit(); }} />
              <div className="mt-1 flex items-center gap-2 text-[11px] text-subtle">Enter to save · Esc to cancel
                <Button size="sm" variant="ghost" className="ml-auto" onClick={onCancelEdit}>Cancel</Button><Button size="sm" onClick={() => onSaveEdit(draft)} disabled={!draft.trim()}>Save</Button></div>
            </div>
          ) : m.body && <div className="chat-body break-words text-[13px]">{renderMessage(m.body)}{m.edited_at && <span className="ml-1 text-[11px] text-subtle" title={new Date(m.edited_at).toLocaleString()}>(edited)</span>}</div>}
        {!m.deleted && !!m.attachments?.length && <Attachments items={m.attachments} pending={m.pending} onPreview={onPreview} />}
        {!m.deleted && !!m.reactions?.length && (
          <div className="mt-1 flex flex-wrap gap-1">
            {m.reactions.map((r) => {
              const mine = r.user_ids.includes(me.id);
              const names = r.user_ids.map((id) => (id === me.id ? "You" : channel.members.find((u) => u.id === id)?.full_name || "Someone")).join(", ");
              return (
                <button key={r.emoji} onClick={() => onReact(r.emoji)} title={`${names} reacted with ${r.emoji}`}
                  className={clsx("flex h-6 items-center gap-1 rounded-full border px-2 text-xs", mine ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface hover:bg-surface-3")}>
                  <span>{r.emoji}</span><span className="font-medium">{r.user_ids.length}</span>
                </button>
              );
            })}
          </div>
        )}
        {!inThread && !!m.thread_count && (
          <button onClick={onThread} className="mt-1 flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-medium text-primary hover:bg-primary-soft">
            <MessageSquareReply className="size-3.5" />{m.thread_count} {m.thread_count === 1 ? "reply" : "replies"}
            {m.thread_last_at && <span className="font-normal text-subtle">· last {relTime(m.thread_last_at)}</span>}
          </button>
        )}
      </div>
      {!m.pending && !m.deleted && !editing && (
        <div className={clsx("absolute right-2 top-1 items-center rounded border border-border bg-surface shadow-sm group-focus-within:flex group-hover:flex [&_button]:max-md:p-2", tapped ? "flex" : "hidden")}>
          <Popover align="right" trigger={({ toggle }) => <button onClick={toggle} className="p-1 text-muted hover:text-text" aria-label="Add reaction"><SmilePlus className="size-3.5" /></button>}>
            {(close) => (
              <div className="flex gap-0.5">
                {REACTIONS.map((e) => <button key={e} onClick={() => { close(); onReact(e); }} className="rounded p-1 text-lg leading-none hover:bg-surface-3" aria-label={`React ${e}`}>{e}</button>)}
              </div>
            )}
          </Popover>
          {onReply && <button onClick={onReply} className="p-1 text-muted hover:text-text" aria-label="Quote reply" title="Quote reply"><Reply className="size-3.5" /></button>}
          {onThread && <button onClick={onThread} className="p-1 text-muted hover:text-text" aria-label="Reply in thread" title="Reply in thread"><MessageSquareReply className="size-3.5" /></button>}
          <Popover align="right" trigger={({ toggle }) => <button onClick={toggle} className="p-1 text-muted hover:text-text" aria-label="More actions"><MoreHorizontal className="size-3.5" /></button>}>
            {(close) => <>
              {onPin && <MenuItem icon={m.pinned ? <PinOff /> : <Pin />} onClick={() => { close(); onPin(); }}>{m.pinned ? "Unpin" : "Pin to conversation"}</MenuItem>}
              {m.user_id === me.id && m.body && <MenuItem icon={<Pencil />} onClick={() => { close(); onEdit(); }}>Edit</MenuItem>}
              {onDelete && <MenuItem icon={<Trash2 />} danger onClick={() => { close(); onDelete(); }}>Delete</MenuItem>}
            </>}
          </Popover>
        </div>
      )}
    </div>
  );
}

function SidePanel({ title, icon, onClose, children, footer }: { title: string; icon: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <aside className="flex w-96 shrink-0 flex-col border-l border-border bg-surface max-lg:w-80 max-md:fixed max-md:inset-0 max-md:z-40 max-md:w-full">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
        <span className="text-muted [&>svg]:size-4">{icon}</span><span className="font-semibold">{title}</span>
        <button onClick={onClose} className="ml-auto rounded p-1 text-muted hover:bg-surface-3" aria-label={`Close ${title.toLowerCase()}`}><X className="size-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">{children}</div>
      {footer}
    </aside>
  );
}

/** A message's thread: the root, its replies and a composer. */
function ThreadPanel({ channel, rootId, onClose, onPreview, canDelete }: { channel: ChatChannel; rootId: string; onClose: () => void; onPreview: (a: Attachment) => void; canDelete: (m: ChatMessage) => boolean }) {
  const me = useUser();
  const toast = useToast();
  const [data, setData] = useState<{ root: ChatMessage; replies: ChatMessage[] } | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [tapped, setTapped] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const others = channel.type === "group" ? channel.members.filter((u) => u.id !== me.id) : [];

  useEffect(() => {
    api.get<{ root: ChatMessage; replies: ChatMessage[] }>(`/chat/messages/${rootId}/thread`).then(setData).catch((e) => { toast.error(e); onClose(); });
  }, [rootId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [data?.replies.length]);
  useSocketEvent<ChatMessage>("chat:message", (m) => {
    if (m.thread_root_id === rootId) setData((d) => d && (d.replies.some((x) => x.id === m.id) ? d : { ...d, replies: [...d.replies, m] }));
  });
  const update = (m: ChatMessage) => setData((d) => d && (m.id === rootId ? { ...d, root: { ...d.root, ...m } } : { ...d, replies: d.replies.map((x) => (x.id === m.id ? { ...x, ...m } : x)) }));
  useSocketEvent<ChatMessage>("chat:updated", (m) => { if (m.id === rootId || m.thread_root_id === rootId) update(m); });
  useSocketEvent<{ messageId: string; reactions: Reaction[] }>("chat:reaction", (e) => {
    setData((d) => d && { root: d.root.id === e.messageId ? { ...d.root, reactions: e.reactions } : d.root, replies: d.replies.map((x) => (x.id === e.messageId ? { ...x, reactions: e.reactions } : x)) });
  });

  const send = async () => {
    const text = encodeMentions(body.trim(), others);
    if (!text || sending) return;
    setSending(true);
    try {
      const { message } = await api.post<{ message: ChatMessage }>(`/chat/channels/${channel.id}/messages`, { body: text, thread_root_id: rootId });
      setData((d) => d && (d.replies.some((x) => x.id === message.id) ? d : { ...d, replies: [...d.replies, message] }));
      setBody("");
    } catch (e) { toast.error(e); } finally { setSending(false); }
  };
  const react = async (m: ChatMessage, emoji: string) => {
    try { const { reactions } = await api.post<{ reactions: Reaction[] }>(`/chat/messages/${m.id}/reactions`, { emoji }); update({ ...m, reactions }); } catch (e) { toast.error(e); }
  };
  const edit = async (m: ChatMessage, text: string) => {
    setEditing(null);
    const next = encodeMentions(text.trim(), others);
    if (!next || next === m.body) return;
    try { const { message } = await api.patch<{ message: ChatMessage }>(`/chat/messages/${m.id}`, { body: next }); update(message); } catch (e) { toast.error(e); }
  };
  const remove = async (m: ChatMessage) => {
    if (!window.confirm("Delete this reply for everyone?")) return;
    try { const { message } = await api.del<{ message: ChatMessage }>(`/chat/messages/${m.id}`); update(message); } catch (e) { toast.error(e); }
  };
  const row = (m: ChatMessage, grouped = false) => (
    <MessageRow key={m.id} m={m} grouped={grouped} channel={channel} inThread tapped={tapped === m.id} onTap={() => setTapped((t) => (t === m.id ? null : m.id))}
      onReact={(e) => react(m, e)} onPreview={onPreview} editing={editing === m.id} onEdit={() => setEditing(m.id)} onCancelEdit={() => setEditing(null)}
      onSaveEdit={(t) => edit(m, t)} onDelete={canDelete(m) ? () => remove(m) : undefined} />
  );

  return (
    <SidePanel title="Thread" icon={<MessageSquareReply />} onClose={onClose} footer={
      <div className="border-t border-border p-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-end gap-2">
          <MentionTextarea users={others} value={body} onChange={setBody} rows={1} placeholder="Reply in thread…" className="input field-sizing-content max-h-32 min-h-9 py-2"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <Button onClick={send} disabled={!body.trim() || !data || data.root.deleted} loading={sending} className="h-9" aria-label="Send reply"><Send className="size-4" /></Button>
        </div>
      </div>
    }>
      {!data ? <div className="p-6 text-center"><Spinner /></div> : (
        <>
          {row(data.root)}
          <div className="my-3 flex items-center gap-3 text-[11px] text-subtle"><div className="h-px flex-1 bg-border" />{data.replies.length} {data.replies.length === 1 ? "reply" : "replies"}<div className="h-px flex-1 bg-border" /></div>
          {data.replies.map((m, i) => row(m, i > 0 && data.replies[i - 1].user_id === m.user_id && new Date(m.created_at).getTime() - new Date(data.replies[i - 1].created_at).getTime() < 5 * 60_000))}
          <div ref={end} />
        </>
      )}
    </SidePanel>
  );
}

function PinsPanel({ channel, onClose, onShow, onUnpin }: { channel: ChatChannel; onClose: () => void; onShow: (m: ChatMessage) => void; onUnpin: (m: ChatMessage) => Promise<void> }) {
  const q = useApi<{ messages: ChatMessage[] }>(`/chat/channels/${channel.id}/pins`);
  useSocketEvent<ChatMessage>("chat:updated", (m) => { if (m.channel_id === channel.id) q.reload(); });
  return (
    <SidePanel title="Pinned messages" icon={<Pin />} onClose={onClose}>
      {!q.data ? <div className="p-6 text-center"><Spinner /></div> : !q.data.messages.length ? (
        <EmptyState icon={<Pin />} title="Nothing pinned yet" body="Pin important messages from a message’s ⋯ menu so everyone can find them here." />
      ) : (
        <ul className="space-y-2 py-1">
          {q.data.messages.map((m) => (
            <li key={m.id} className="rounded-lg border border-border p-2.5">
              <div className="flex items-center gap-2 text-xs"><Avatar user={m} size="xs" /><span className="font-semibold">{m.full_name}</span><span className="text-subtle">{relTime(m.created_at)}</span>
                <button onClick={() => onUnpin(m).then(q.reload)} className="ml-auto rounded p-0.5 text-subtle hover:bg-surface-3 hover:text-text" aria-label="Unpin"><PinOff className="size-3.5" /></button></div>
              <div className="mt-1 line-clamp-4 break-words text-[13px]">{m.body ? renderMessage(m.body) : <span className="text-subtle">📎 {m.attachments?.length} attachment(s)</span>}</div>
              <div className="mt-1.5 flex items-center text-[11px] text-subtle">Pinned by {m.pinned_by_name || "someone"}
                {!m.thread_root_id && <button onClick={() => onShow(m)} className="ml-auto font-medium text-primary hover:underline">Show in chat</button>}</div>
            </li>
          ))}
        </ul>
      )}
    </SidePanel>
  );
}

type SearchState = { loading: boolean; results: ChatSearchResult[] | null };

/** Debounced message search across my conversations, or within one. */
function useChatSearch(q: string, channelId?: string): SearchState {
  const [state, setState] = useState<SearchState>({ loading: false, results: null });
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setState({ loading: false, results: null }); return; }
    setState((s) => ({ ...s, loading: true }));
    let cancelled = false;
    const t = setTimeout(() => {
      api.get<{ results: ChatSearchResult[] }>(`/chat/search?q=${encodeURIComponent(term)}${channelId ? `&channel_id=${channelId}` : ""}`)
        .then((r) => { if (!cancelled) setState({ loading: false, results: r.results }); })
        .catch(() => { if (!cancelled) setState({ loading: false, results: [] }); });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, channelId]);
  return state;
}

/** Highlight the search term inside plain text. */
function highlightTerm(text: string, term: string) {
  const plain = mentionPlain(text);
  const i = plain.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0 || !term) return plain.slice(0, 160);
  const start = Math.max(0, i - 50);
  return <>{start > 0 && "…"}{plain.slice(start, i)}<mark className="rounded bg-amber-200 px-0.5 text-inherit dark:bg-amber-500/30">{plain.slice(i, i + term.length)}</mark>{plain.slice(i + term.length, i + term.length + 110)}</>;
}

function SearchResults({ state, query, onPick, showChannel }: { state: SearchState; query: string; onPick: (r: ChatSearchResult) => void; showChannel?: boolean }) {
  if (state.loading && !state.results) return <div className="p-3 text-center"><Spinner /></div>;
  if (!state.results?.length) return <div className="px-2 py-2 text-xs text-subtle">{state.loading ? "Searching…" : "No messages found"}</div>;
  return (
    <ul>
      {state.results.map((r) => (
        <li key={r.id}>
          <button onClick={() => onPick(r)} className="flex w-full gap-2 rounded-md px-2 py-1.5 text-left hover:bg-surface-3">
            <Avatar user={r} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-xs"><span className="truncate font-semibold">{r.full_name}</span>
                {showChannel && <span className="truncate text-subtle">in {r.channel_name}</span>}
                {r.thread_root_id && <span className="shrink-0 text-subtle">· thread</span>}
                <span className="ml-auto shrink-0 text-[10px] text-subtle">{relTime(r.created_at)}</span></span>
              <span className="line-clamp-2 break-words text-[12.5px] text-muted">{highlightTerm(r.body, query.trim())}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ConversationSearch({ channel, onClose, onPick }: { channel: ChatChannel; onClose: () => void; onPick: (r: ChatSearchResult) => void }) {
  const [q, setQ] = useState("");
  const state = useChatSearch(q, channel.id);
  return (
    <SidePanel title={`Search ${channel.type === "direct" ? "conversation" : channel.name}`} icon={<Search />} onClose={onClose}>
      <div className="sticky top-0 -mx-4 bg-surface px-4 pb-2 pt-1">
        <div className="relative"><Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
          <input autoFocus className="input pl-7" placeholder="Search messages…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {q.trim().length < 2 ? <p className="px-1 py-2 text-xs text-subtle">Type at least 2 characters.</p> : <SearchResults state={state} query={q} onPick={onPick} />}
    </SidePanel>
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
