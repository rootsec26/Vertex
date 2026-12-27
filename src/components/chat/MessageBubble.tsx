"use client";

import {
  Check,
  CheckCheck,
  Clock,
  Copy,
  CornerUpLeft,
  Download,
  FileText,
  Flag,
  MoreHorizontal,
  Pencil,
  MessageSquareText,
  Pin,
  Reply,
  Star,
  Trash2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge, XpBadge } from "@/components/ui/Badges";
import { UserName } from "@/components/ui/UserName";
import { useApp } from "@/lib/store";
import type { Message } from "@/lib/types";
import { PollCard } from "./PollCard";
import { RichText } from "./RichText";
import { SaveToVaultDialog } from "./SaveToVaultDialog";
import { VoicePlayer } from "./VoicePlayer";

// Must match the server whitelist in toggle_community_reaction.
const QUICK_EMOJIS = ["❤️", "👍", "✅", "💡"];

export function MessageBubble({
  message,
  replyTarget,
  showHeader,
  isLastInGroup,
  canReply,
  wide,
  onReply,
  onJump,
  channelId,
  animateIn,
  saved = false,
  onHashtag,
  threadCount = 0,
  onOpenThread,
}: {
  message: Message;
  replyTarget?: Message;
  showHeader: boolean;
  isLastInGroup: boolean;
  canReply: boolean;
  wide: boolean;
  onReply: (m: Message) => void;
  onJump: (id: string) => void;
  channelId: string;
  animateIn?: boolean;
  saved?: boolean;
  onHashtag?: (tag: string) => void;
  threadCount?: number;
  onOpenThread?: (m: Message) => void;
}) {
  const {
    me,
    getUser,
    openProfile,
    canModerate,
    getChannel,
    toggleReaction,
    pinMessage,
    deleteMessage,
    editMessage,
    muteMember,
    reportMessage,
    unsaveMessage,
    polls,
    getUserXp,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const author = getUser(message.authorId);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  if (message.deleted) {
    return (
      <div
        id={`msg-${message.id}`}
        className="mt-1 flex items-center gap-2 px-2 text-xs italic text-muted"
      >
        <Trash2 size={13} />
        رسالة محذوفة بواسطة فريق الإشراف
      </div>
    );
  }
  if (!author) return null;

  const own = author.id === me.id;
  // Per-group moderation rights come from the membership row; fall back to
  // the global admin/staff check for DM/mock channels.
  const channel = getChannel(channelId);
  const isMod = channel?.canModerateHere ?? canModerate(me);
  const replyAuthor = replyTarget ? getUser(replyTarget.authorId) : undefined;
  const reactions = Object.entries(message.reactions ?? {}).filter(([, ids]) => ids.length > 0);
  const authorXp = getUserXp(author.id)?.xp ?? 0;

  const isDm = channel?.kind === "dm";
  const canUseVault = !!channel && channel.kind !== "dm";
  const poll = polls[message.id];
  // Senders may edit/delete their own community messages; DMs have no edit RPC.
  // Voice notes can't be edited (the marker + media url must stay intact).
  const canEditOwn = own && !isDm && !message.deleted && !message.voice;

  const saveEdit = () => {
    const t = draft.trim();
    setEditing(false);
    if (t && t !== message.text) editMessage(message.id, t);
  };

  const corner = showHeader ? (own ? "rounded-se-md" : "rounded-ss-md") : "";

  const act = (fn: () => void) => () => {
    setMenuOpen(false);
    fn();
  };

  return (
    <div
      id={`msg-${message.id}`}
      className={`group flex items-end gap-2 ${own ? "justify-end" : "justify-start"} ${
        showHeader ? "mt-3" : "mt-0.5"
      } ${animateIn ? "animate-msg-in" : ""}`}
      onContextMenu={(e) => {
        // Long-press on mobile opens the same action menu.
        e.preventDefault();
        setMenuOpen(true);
      }}
    >
      {!own && (
        <div className="w-9 shrink-0">
          {isLastInGroup && (
            <button onClick={() => openProfile(author.id)} aria-label={author.name}>
              <Avatar avatar={author.avatar} name={author.name} size={36} />
            </button>
          )}
        </div>
      )}

      <div
        className={`flex min-w-0 flex-col ${own ? "items-end" : "items-start"} ${
          wide ? "max-w-[92%] md:max-w-[78%]" : "max-w-[85%] md:max-w-[68%]"
        }`}
      >
        <div className="flex items-center gap-1.5">
          <div
            className={`min-w-0 rounded-2xl px-3.5 py-2 shadow-sm ${corner} ${
              own
                ? "bg-bubble text-white"
                : "border border-line bg-surface text-fg"
            } ${message.pinned ? "ring-1 ring-amber-400/50" : ""}`}
          >
            {message.pinned && (
              <div
                className={`mb-1 flex items-center gap-1 text-[10.5px] font-bold ${
                  own ? "text-amber-200" : "text-amber-500"
                }`}
              >
                <Pin size={11} className="-rotate-45" />
                رسالة مثبتة
              </div>
            )}
            {!own && showHeader && (
              <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <UserName user={author} className="text-[13px] text-accent" />
                <RoleBadge role={author.role} />
                <XpBadge xp={authorXp} />
              </div>
            )}

            {replyTarget && replyAuthor && (
              <button
                type="button"
                onClick={() => onJump(replyTarget.id)}
                className={`mb-1.5 block w-full rounded-lg border-s-[3px] px-2.5 py-1.5 text-start ${
                  own
                    ? "border-white/70 bg-white/12"
                    : "border-accent bg-accent/10"
                }`}
              >
                <span className={`block text-[11px] font-bold ${own ? "text-white" : "text-accent"}`}>
                  {replyAuthor.name}
                </span>
                <span
                  className={`line-clamp-1 text-xs ${own ? "text-white/80" : "text-muted"}`}
                >
                  {replyTarget.deleted
                    ? "رسالة محذوفة"
                    : replyTarget.attachment
                      ? `📄 ${replyTarget.attachment.name}`
                      : replyTarget.voice
                        ? "🎤 رسالة صوتية"
                        : replyTarget.text}
                </span>
              </button>
            )}

            {editing ? (
              <div className="min-w-56">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      saveEdit();
                    }
                    if (e.key === "Escape") setEditing(false);
                  }}
                  rows={2}
                  autoFocus
                  className="w-full resize-none rounded-xl border border-white/30 bg-white/10 px-3 py-2 text-[14.5px] leading-6 text-white outline-none placeholder:text-white/60"
                />
                <div className="mt-1.5 flex justify-end gap-1.5">
                  <button
                    onClick={() => setEditing(false)}
                    className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white/80 transition hover:bg-white/15"
                  >
                    <X size={12} />
                    إلغاء
                  </button>
                  <button
                    onClick={saveEdit}
                    disabled={!draft.trim()}
                    className="flex items-center gap-1 rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-white/30 disabled:opacity-40"
                  >
                    <Check size={12} />
                    حفظ
                  </button>
                </div>
              </div>
            ) : message.voice ? (
              <VoicePlayer
                url={message.voice.url}
                duration={message.voice.duration}
                own={own}
              />
            ) : (
              <p className="whitespace-pre-wrap break-words text-[14.5px] leading-7">
                <RichText text={message.text} onAccent={own} onHashtag={onHashtag} />
              </p>
            )}

            {message.attachment && (
              <div
                className={`mt-2 flex items-center gap-3 rounded-xl border p-2.5 ${
                  own ? "border-white/25 bg-white/10" : "border-line bg-elev/60"
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                  <FileText size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-[13px] font-semibold">
                    {message.attachment.name}
                  </span>
                  <span className="text-[11px] text-muted">PDF · {message.attachment.size}</span>
                </span>
                <button
                  aria-label="تحميل"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/15 text-accent transition hover:bg-accent/25"
                >
                  <Download size={17} />
                </button>
              </div>
            )}

            {poll && <PollCard poll={poll} own={own} />}

            <div
              className={`mt-0.5 flex items-center justify-end gap-1 text-[10.5px] ${
                own ? "text-white/70" : "text-muted"
              }`}
            >
              {message.pinned && <Pin size={11} className="-rotate-45" />}
              {saved && (
                <Star
                  size={11}
                  className="fill-amber-400 text-amber-400"
                  aria-label="محفوظ في بنك الملخصات"
                />
              )}
              {message.edited && <span className="italic">(معدّلة)</span>}
              {message.pending && (
                <span title="في انتظار الاتصال — هتتبعت تلقائياً" className="inline-flex items-center gap-0.5 text-amber-400">
                  <Clock size={11} className="animate-pulse" />
                  معلّقة
                </span>
              )}
              {message.time}
              {own && !message.pending && (
                <CheckCheck
                  size={13}
                  className={isDm && message.isRead ? "text-emerald-400" : undefined}
                />
              )}
            </div>
          </div>

          <div className="relative flex flex-col gap-1">
            {canReply && (
              <button
                onClick={() => onReply(message)}
                aria-label="رد"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted opacity-40 transition hover:bg-elev hover:text-fg group-hover:opacity-100 md:opacity-0"
              >
                <Reply size={16} />
              </button>
            )}
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="خيارات الرسالة"
              aria-expanded={menuOpen}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
                menuOpen
                  ? "bg-elev text-fg opacity-100"
                  : "text-muted opacity-40 hover:bg-elev hover:text-fg group-hover:opacity-100 md:opacity-0"
              }`}
            >
              <MoreHorizontal size={16} />
            </button>

            {menuOpen && (
              <div
                ref={menuRef}
                className="animate-fade absolute bottom-full z-30 mb-1 w-52 overflow-hidden rounded-2xl border border-line bg-elev shadow-2xl"
                style={own ? { insetInlineEnd: 0 } : { insetInlineStart: 0 }}
              >
                {canReply && (
                  <MenuItem
                    icon={<CornerUpLeft size={15} />}
                    label="رد على الرسالة"
                    onClick={act(() => onReply(message))}
                  />
                )}
                {!isDm && onOpenThread && (
                  <MenuItem
                    icon={<MessageSquareText size={15} />}
                    label="مناقشة في Thread"
                    onClick={act(() => onOpenThread(message))}
                  />
                )}
                <MenuItem
                  icon={<Copy size={15} />}
                  label="نسخ النص"
                  onClick={act(() => {
                    void navigator.clipboard?.writeText(message.text).catch(() => {});
                  })}
                />
                {canEditOwn && (
                  <MenuItem
                    icon={<Pencil size={15} />}
                    label="تعديل الرسالة"
                    onClick={act(() => {
                      setDraft(message.text);
                      setEditing(true);
                    })}
                  />
                )}
                {canEditOwn && (
                  <MenuItem
                    icon={<Trash2 size={15} />}
                    label="حذف الرسالة"
                    danger
                    onClick={act(() => {
                      if (window.confirm("حذف الرسالة؟ مش هتقدر ترجعها.")) {
                        deleteMessage(message.id);
                      }
                    })}
                  />
                )}
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  {QUICK_EMOJIS.map((e) => (
                    <button
                      key={e}
                      onClick={act(() => toggleReaction(message.id, e))}
                      className={`rounded-lg px-1.5 py-1 text-lg transition hover:bg-surface ${
                        message.reactions?.[e]?.includes(me.id) ? "bg-accent/15" : ""
                      }`}
                      aria-label={`تفاعل ${e}`}
                    >
                      {e}
                    </button>
                  ))}
                </div>
                {!own && (
                  <MenuItem
                    icon={<Flag size={15} />}
                    label="إبلاغ عن الرسالة"
                    onClick={act(() => reportMessage(message.id))}
                  />
                )}
                {isMod && (
                  <>
                    <div className="my-1 border-t border-line" />
                    <div className="px-3 pb-1 pt-0.5 text-[10px] font-bold text-muted">
                      أدوات الإشراف
                    </div>
                    {canUseVault && (
                      saved ? (
                        <MenuItem
                          icon={<Star size={15} className="fill-amber-400 text-amber-400" />}
                          label="إزالة من بنك الملخصات"
                          onClick={act(() => {
                            void unsaveMessage(channelId, message.id);
                          })}
                        />
                      ) : (
                        <MenuItem
                          icon={<Star size={15} />}
                          label="تثبيت في بنك الملخصات ⭐"
                          onClick={act(() => setVaultOpen(true))}
                        />
                      )
                    )}
                    <MenuItem
                      icon={<Pin size={15} />}
                      label={message.pinned ? "إلغاء التثبيت" : "تثبيت الرسالة"}
                      onClick={act(() => pinMessage(message.id))}
                    />
                    {!own && (
                      <MenuItem
                        icon={<VolumeX size={15} />}
                        label="كتم العضو ٢٤ ساعة"
                        onClick={act(() => muteMember(channelId, author.id))}
                      />
                    )}
                    {!canEditOwn && (
                      <MenuItem
                        icon={<Trash2 size={15} />}
                        label="حذف الرسالة"
                        danger
                        onClick={act(() => {
                          if (window.confirm("حذف الرسالة؟")) deleteMessage(message.id);
                        })}
                      />
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {threadCount > 0 && onOpenThread && (
          <button
            type="button"
            onClick={() => onOpenThread(message)}
            className={`mt-1 flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-300 transition hover:bg-emerald-400/20 ${
              own ? "mr-1" : "ml-1"
            }`}
          >
            <MessageSquareText size={12} />
            {threadCount} {threadCount === 1 ? "رد" : "ردود"} • عرض المحادثة
          </button>
        )}
        {reactions.length > 0 && (
          <div className={`mt-1 flex flex-wrap gap-1 ${own ? "justify-end" : "justify-start"}`}>
            {reactions.map(([emoji, ids]) => {
              const mine = ids.includes(me.id);
              return (
                <button
                  key={emoji}
                  onClick={() => toggleReaction(message.id, emoji)}
                  className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
                    mine
                      ? "border-accent/50 bg-accent/15 text-fg"
                      : "border-line bg-surface text-muted hover:border-accent/40"
                  }`}
                >
                  <span>{emoji}</span>
                  {ids.length > 1 && <span className="text-[10px]">{ids.length}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {vaultOpen && canUseVault && (
        <SaveToVaultDialog
          channelId={channelId}
          message={message}
          onClose={() => setVaultOpen(false)}
        />
      )}
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-3 py-2 text-start text-[13px] font-medium transition hover:bg-surface ${
        danger ? "text-rose-400" : "text-fg"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
