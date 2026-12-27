"use client";

import { ArrowRight, Ban, Bell, BellOff, Info, Lock, MoreHorizontal, RefreshCw, Search, Star, TriangleAlert, Trophy, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChannelIcon } from "@/components/inbox/ChannelIcon";
import { StatusChip } from "@/components/ui/Badges";
import { getSupabase } from "@/lib/supabase";
import { useApp } from "@/lib/store";
import type { Message } from "@/lib/types";
import { formatCount } from "@/lib/utils";
import { ChannelInfoSheet } from "./ChannelInfoSheet";
import { Composer } from "./Composer";
import { HashtagResultsSheet } from "./HashtagResultsSheet";
import { LeaderboardSheet } from "./LeaderboardSheet";
import { MessageBubble } from "./MessageBubble";
import { SavedVaultSheet } from "./SavedVaultSheet";
import { ThreadDrawer } from "./ThreadDrawer";
import { normalizeHashtag } from "@/lib/hashtags";

export function ChatRoom() {
  const { id } = useParams<{ id: string }>();
  const { getChannel, messages, toggleMute, markRead, sendMessage, getUser, openProfile, notify, me, canModerate, openCommunityChannel, openDmChannel, requestJoin, dmConversations, acceptRequest, declineRequest, blockDm, messageErrors, retryChannelMessages, savedItems, loadSavedItems, ensureChannelMessage, searchChannelHashtag, threadCounts, openMessageThread, markDmRead } =
    useApp();
  const channel = getChannel(id);
  const list = channel ? (messages?.[channel.id] ?? []) : [];
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatQuery, setChatQuery] = useState("");
  const [vaultOpen, setVaultOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [hashtag, setHashtag] = useState<{
    tag: string;
    results: Message[];
    loading: boolean;
  } | null>(null);
  const [threadRoot, setThreadRoot] = useState<Message | null>(null);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const typingChannelRef = useRef<RealtimeChannel | null>(null);
  const typingTimers = useRef<Record<string, number>>({});
  const lastTypingSent = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!channel) return;
    const sb = getSupabase();
    const ch = sb.channel(`typing:${channel.id}`);
    typingChannelRef.current = ch;
    ch.on("broadcast", { event: "typing" }, ({ payload }) => {
      const p = payload as { userId?: string; name?: string; active?: boolean } | null;
      if (!p?.userId || p.userId === me.id) return;
      if (p.active && p.name) {
        setTypingUsers((prev) => ({ ...prev, [p.userId!]: p.name! }));
        window.clearTimeout(typingTimers.current[p.userId!]);
        typingTimers.current[p.userId!] = window.setTimeout(() => {
          setTypingUsers((prev) => {
            const next = { ...prev };
            delete next[p.userId!];
            return next;
          });
        }, 4000);
      } else {
        setTypingUsers((prev) => {
          const next = { ...prev };
          delete next[p.userId!];
          return next;
        });
      }
    }).subscribe();
    return () => {
      typingChannelRef.current = null;
      for (const t of Object.values(typingTimers.current)) window.clearTimeout(t);
      typingTimers.current = {};
      setTypingUsers({});
      void sb.removeChannel(ch);
    };
  }, [channel?.id, me.id]);

  const notifyTyping = useCallback(
    (active: boolean) => {
      const ch = typingChannelRef.current;
      if (!ch) return;
      const now = Date.now();
      if (active) {
        if (now - lastTypingSent.current < 2500) return;
        lastTypingSent.current = now;
      } else if (lastTypingSent.current === 0) {
        return;
      } else {
        lastTypingSent.current = 0;
      }
      void ch.send({
        type: "broadcast",
        event: "typing",
        payload: { userId: me.id, name: me.name, active },
      });
    },
    [me.id, me.name],
  );

  const typingNames = Object.values(typingUsers);
  const typingText =
    typingNames.length === 1
      ? `${typingNames[0]} يكتب الآن…`
      : typingNames.length === 2
        ? `${typingNames[0]} و${typingNames[1]} يكتبان الآن…`
        : typingNames.length > 2
          ? `${typingNames[0]} و${typingNames[1]} و${typingNames.length - 2} آخرون يكتبون الآن…`
          : "";

  useEffect(() => {
    if (channel) markRead(channel.id);
    if (channel?.kind === "dm") markDmRead(channel.id);
  }, [channel, markRead, markDmRead]);

  // Community channels: ensure membership + refresh permissions on open.
  // DM ids aren't in the group map, so this no-ops for them.
  useEffect(() => {
    openCommunityChannel(id);
    openDmChannel(id);
  }, [id, openCommunityChannel, openDmChannel]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [list.length, id]);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const jump = useCallback((mid: string) => {
    const el = document.getElementById(`msg-${mid}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("flash-msg");
    void el.offsetWidth;
    el.classList.add("flash-msg");
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setVaultOpen(false);
      setHashtag(null);
      setSearchOpen(false);
      setChatQuery("");
    }, 0);
    return () => window.clearTimeout(t);
  }, [id]);

  const openMessageById = useCallback(
    (messageId: string) => {
      setChatQuery("");
      setSearchOpen(false);
      void (async () => {
        const ok = await ensureChannelMessage(id, messageId);
        if (ok) window.setTimeout(() => jump(messageId), 80);
      })();
    },
    [ensureChannelMessage, id, jump],
  );

  const openHashtag = useCallback(
    (rawTag: string) => {
      const tag = normalizeHashtag(rawTag);
      if (!tag) return;
      setHashtag({ tag, results: [], loading: true });
      void searchChannelHashtag(id, tag)
        .then((results) =>
          setHashtag((prev) =>
            prev?.tag === tag ? { ...prev, results, loading: false } : prev,
          ),
        )
        .catch(() =>
          setHashtag((prev) =>
            prev?.tag === tag ? { ...prev, loading: false } : prev,
          ),
        );
    },
    [id, searchChannelHashtag],
  );

  if (!channel) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-muted">لم يتم العثور على هذه المحادثة.</p>
        <Link href="/" className="text-sm font-semibold text-accent">
          العودة للرئيسية
        </Link>
      </div>
    );
  }

  const peer = channel.peerId ? getUser(channel.peerId) : undefined;
  // Server-provided canSend wins; fall back to readOnly + moderator check.
  const canPost = channel.canSend ?? (!channel.readOnly || canModerate(me));
  const joinStatus = channel.memberStatus;
  const cq = chatQuery.trim();
  const visibleList = cq
    ? list.filter((m) => !m.deleted && m.text.toLowerCase().includes(cq.toLowerCase()))
    : list;
  const messagesLoaded = messages?.[channel.id] !== undefined;
  const loadError = messageErrors?.[channel.id];
  const needsJoin =
    !peer &&
    channel.kind !== "official" &&
    channel.kind !== "dm" &&
    (joinStatus === "none" ||
      joinStatus === "pending" ||
      joinStatus === "rejected" ||
      joinStatus === "banned");

  // DM conversation state (pending request / blocked / legacy code flow).
  const dmConv = channel.kind === "dm" ? dmConversations.find((c) => c.id === channel.id) : undefined;
  const dmInactive =
    channel.kind === "dm" && dmConv !== undefined && dmConv.status !== "active";
  const dmAwaitingMyAccept = dmConv?.status === "pending" && !dmConv.i_am_requester;
  const savedIds = new Set(
    ((channel && savedItems?.[channel.id]) ?? []).map((item) => item.messageId),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="glass z-20 flex shrink-0 items-center gap-2 border-b border-line px-2 py-2.5 md:px-4">
        <Link
          href="/"
          aria-label="رجوع"
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-elev hover:text-fg md:hidden"
        >
          <ArrowRight size={22} />
        </Link>
        <button
          onClick={() => (peer ? openProfile(peer.id) : setInfoOpen(true))}
          className="flex min-w-0 flex-1 items-center gap-3 text-start"
        >
          <ChannelIcon channel={channel} size={42} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-bold leading-5">{channel.name}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
              {peer ? (
                peer.status ? <StatusChip status={peer.status} /> : "محادثة خاصة"
              ) : (
                <>
                  <span className="text-slate-400/90">{formatCount(channel.members)} عضو</span>
                  {channel.readOnly && <Lock size={11} />}
                </>
              )}
            </span>
          </span>
        </button>
        <button
          onClick={() => setSearchOpen((v) => !v)}
          aria-label="بحث في المحادثة"
          aria-pressed={searchOpen}
          className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
            searchOpen ? "bg-accent/15 text-accent" : "text-muted hover:bg-elev hover:text-fg"
          }`}
        >
          <Search size={19} />
        </button>
        {channel.kind !== "dm" && (
          <button
            onClick={() => setLeaderboardOpen(true)}
            aria-label="لوحة المتصدرين"
            className="flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-muted transition hover:bg-elev hover:text-fg"
          >
            <Trophy size={18} className="text-amber-300" />
            <span className="hidden sm:inline">المتصدرين</span>
          </button>
        )}
        {channel.kind !== "dm" && (
          <button
            onClick={() => setVaultOpen(true)}
            aria-label="بنك الملخصات"
            aria-pressed={vaultOpen}
            className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition ${
              vaultOpen
                ? "bg-emerald-400/15 text-emerald-300"
                : "text-muted hover:bg-elev hover:text-fg"
            }`}
          >
            <Star size={18} className={vaultOpen ? "fill-current" : ""} />
            <span className="hidden sm:inline">الملخصات</span>
          </button>
        )}
        <button
          onClick={() => {
            toggleMute(channel.id);
            notify(channel.muted ? "تم تفعيل الإشعارات" : "تم كتم القناة 🔕");
          }}
          aria-pressed={channel.muted}
          aria-label={channel.muted ? "إلغاء الكتم" : "كتم"}
          className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition ${
            channel.muted ? "bg-accent/15 text-accent" : "text-muted hover:bg-elev hover:text-fg"
          }`}
        >
          {channel.muted ? <BellOff size={18} /> : <Bell size={18} />}
          <span className="hidden sm:inline">{channel.muted ? "مكتومة" : "كتم"}</span>
        </button>
        {channel.kind === "dm" && dmConv?.status !== "blocked" && (
          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="خيارات المحادثة"
              aria-expanded={menuOpen}
              className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
                menuOpen ? "bg-accent/15 text-accent" : "text-muted hover:bg-elev hover:text-fg"
              }`}
            >
              <MoreHorizontal size={20} />
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                <div className="absolute end-0 top-11 z-40 w-52 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl shadow-black/40">
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      if (
                        window.confirm(
                          `حظر ${peer?.name ?? "هذا المستخدم"}؟ لن يتمكن من مراسلتك أو إرسال طلبات جديدة.`,
                        )
                      ) {
                        blockDm(channel.id);
                      }
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-3 text-sm font-medium text-rose-400 transition hover:bg-elev"
                  >
                    <Ban size={16} />
                    حظر المستخدم
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        <button
          onClick={() => (peer ? openProfile(peer.id) : setInfoOpen(true))}
          aria-label="معلومات"
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-elev hover:text-fg"
        >
          <Info size={20} />
        </button>
      </header>

      {searchOpen && (
        <div className="glass animate-fade flex shrink-0 items-center gap-2 border-b border-line px-3 py-2 md:px-4">
          <Search size={16} className="shrink-0 text-muted" />
          <input
            ref={searchRef}
            value={chatQuery}
            onChange={(e) => setChatQuery(e.target.value)}
            placeholder="ابحث في الرسائل…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          {chatQuery && (
            <span className="shrink-0 text-[11px] text-muted">
              {visibleList.length.toLocaleString("ar-EG")} نتيجة
            </span>
          )}
          <button
            onClick={() => {
              setSearchOpen(false);
              setChatQuery("");
            }}
            aria-label="إغلاق البحث"
            className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-elev hover:text-fg"
          >
            <X size={15} />
          </button>
        </div>
      )}

      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 70% 45% at 50% 0%, rgba(16,185,129,0.04), transparent 70%), url(\"/patterns/vertex-chat-bg.svg\")",
          backgroundRepeat: "no-repeat, repeat",
          backgroundSize: "100% 100%, 240px 240px",
          backgroundAttachment: "scroll, scroll",
        }}
      >
        <div className="mx-auto max-w-3xl">
          <div className="mb-2 flex justify-center">
            <span className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-muted">
              اليوم
            </span>
          </div>
          {!messagesLoaded && !cq && loadError && (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-400">
                <TriangleAlert size={22} />
              </span>
              <p className="text-sm font-semibold">
                {loadError === "not_found" ? "المحادثة غير متاحة" : "تعذر تحميل الرسائل"}
              </p>
              <p className="max-w-xs text-xs text-muted">
                {loadError === "not_found"
                  ? "تأكد من الرابط أو إنك عضو في الجروب"
                  : "مشكلة مؤقتة في الاتصال — جرب تاني"}
              </p>
              {loadError !== "not_found" && (
                <button
                  onClick={() => retryChannelMessages(channel.id)}
                  className="flex items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-on-accent shadow-md shadow-accent/25 transition hover:bg-accent-strong"
                >
                  <RefreshCw size={15} />
                  إعادة المحاولة
                </button>
              )}
            </div>
          )}
          {!messagesLoaded && !cq && !loadError && <MessageSkeletons />}
          {messagesLoaded && visibleList.length === 0 && (
            <p className="py-16 text-center text-sm text-muted">
              {cq ? "مفيش نتائج مطابقة للبحث" : "ابدأ المحادثة بأول رسالة 👋"}
            </p>
          )}
          {visibleList.map((m, i) => {
            const prev = visibleList[i - 1];
            const next = visibleList[i + 1];
            const showHeader = !prev || prev.authorId !== m.authorId || !!m.replyTo;
            const isLastInGroup = !next || next.authorId !== m.authorId || !!next.replyTo;
            return (
              <MessageBubble
                key={m.id}
                message={m}
                replyTarget={m.replyTo ? list.find((x) => x.id === m.replyTo) : undefined}
                showHeader={showHeader}
                isLastInGroup={isLastInGroup}
                canReply={canPost}
                wide={channel.readOnly}
                onReply={setReplyTo}
                onJump={jump}
                channelId={channel.id}
                animateIn={i === visibleList.length - 1 && messagesLoaded}
                saved={savedIds.has(m.id)}
                onHashtag={channel.kind === "dm" ? undefined : openHashtag}
                threadCount={channel.kind === "dm" ? 0 : (threadCounts[m.id] ?? 0)}
                onOpenThread={channel.kind === "dm" ? undefined : (msg) => {
                  setThreadRoot(msg);
                  void openMessageThread(msg.id);
                }}
              />
            );
          })}
        </div>
      </div>

      {dmInactive ? (
        <div className="glass flex shrink-0 flex-col items-center gap-3 border-t border-line px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          {dmAwaitingMyAccept ? (
            <>
              <p className="text-sm font-semibold">{peer?.name ?? "العضو"} بيطلب محادثة معاك</p>
              <p className="text-xs text-muted">اقبل الطلب عشان تبدأوا المحادثة</p>
              <div className="flex gap-2">
                <button
                  onClick={() => acceptRequest(channel.id)}
                  className="rounded-full bg-ok px-6 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                >
                  قبول
                </button>
                <button
                  onClick={() => declineRequest(channel.id)}
                  className="rounded-full border border-line px-6 py-2.5 text-sm font-semibold text-muted transition hover:bg-elev"
                >
                  رفض
                </button>
              </div>
            </>
          ) : dmConv?.status === "pending" ? (
            <p className="text-sm font-medium text-muted">طلب المراسلة مستني موافقة {peer?.name ?? "الطرف الآخر"} ⏳</p>
          ) : dmConv?.status === "approved_waiting_code" ? (
            <p className="text-sm font-medium text-muted">المحادثة دي اتفتحت من المنصة الرئيسية — كمّل التفعيل من هناك</p>
          ) : dmConv?.status === "blocked" ? (
            <p className="text-sm font-medium text-muted">🔒 المحادثة محظورة — لا يمكن إرسال رسائل أو طلبات جديدة</p>
          ) : (
            <p className="text-sm font-medium text-muted">المحادثة دي مش متاحة</p>
          )}
        </div>
      ) : needsJoin ? (
        <div className="glass flex shrink-0 flex-col items-center gap-3 border-t border-line px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/12 text-accent">
            <UserPlus size={22} />
          </span>
          {joinStatus === "none" && (
            <>
              <p className="text-sm font-semibold">انضم إلى الجروب عشان تشارك في الشات</p>
              <button
                onClick={() => requestJoin(channel.id)}
                className="rounded-full bg-accent px-6 py-2.5 text-sm font-bold text-on-accent transition hover:brightness-110"
              >
                طلب انضمام
              </button>
            </>
          )}
          {joinStatus === "pending" && (
            <p className="text-sm font-medium text-muted">طلب انضمامك قيد المراجعة ⏳</p>
          )}
          {joinStatus === "rejected" && (
            <p className="text-sm font-medium text-muted">تم رفض طلب الانضمام — تواصل مع الإدارة</p>
          )}
          {joinStatus === "banned" && (
            <p className="text-sm font-medium text-muted">أنت محظور من هذا الجروب</p>
          )}
        </div>
      ) : !canPost ? (
        <div className="glass flex shrink-0 items-center justify-center gap-2.5 border-t border-line px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-sm font-medium text-muted">
          <Lock size={16} className="text-accent" />
          هذه القناة للإعلانات الرسمية فقط
        </div>
      ) : (
        <>
          {typingText && (
            <div className="glass flex shrink-0 items-center gap-2 border-t border-line px-4 py-1.5 text-[11.5px] font-medium text-emerald-300">
              <span className="flex items-end gap-0.5">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:240ms]" />
              </span>
              <span className="truncate">{typingText}</span>
            </div>
          )}
          <Composer
          key={channel.id}
          channelId={channel.id}
          allowPoll={channel.kind !== "dm"}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onTyping={notifyTyping}
          onSend={(text) => {
            sendMessage(channel.id, text, replyTo?.id);
            setReplyTo(null);
          }}
          placeholder={
            channel.readOnly
              ? "رسالة إشرافية ستظهر للجميع…"
              : peer
                ? `رسالة إلى ${peer.name}…`
                : "اكتب رسالة…"
          }
        />
        </>
      )}

      {leaderboardOpen && channel.kind !== "dm" && (
        <LeaderboardSheet onClose={() => setLeaderboardOpen(false)} />
      )}
      {vaultOpen && channel.kind !== "dm" && (
        <SavedVaultSheet
          channel={channel}
          onClose={() => setVaultOpen(false)}
          onOpenMessage={openMessageById}
        />
      )}
      {hashtag && channel.kind !== "dm" && (
        <HashtagResultsSheet
          channel={channel}
          tag={hashtag.tag}
          results={hashtag.results}
          loading={hashtag.loading}
          onClose={() => setHashtag(null)}
          onJump={openMessageById}
        />
      )}
      {infoOpen && <ChannelInfoSheet channel={channel} onClose={() => setInfoOpen(false)} />}
      {threadRoot && (
        <ThreadDrawer
          channelId={channel.id}
          rootId={threadRoot.id}
          onClose={() => setThreadRoot(null)}
        />
      )}
    </div>
  );
}

/** Skeleton bubbles shown while a conversation's messages are loading. */
function MessageSkeletons() {
  const rows = [
    { w: "w-2/3", own: false },
    { w: "w-1/2", own: false },
    { w: "w-3/5", own: true },
    { w: "w-2/5", own: true },
    { w: "w-1/2", own: false },
  ];
  return (
    <div className="space-y-3 py-2" aria-hidden>
      {rows.map((r, i) => (
        <div key={i} className={`flex items-end gap-2 ${r.own ? "justify-end" : "justify-start"}`}>
          {!r.own && <div className="skeleton h-9 w-9 shrink-0 rounded-full" />}
          <div className={`skeleton h-12 ${r.w} rounded-2xl`} />
        </div>
      ))}
    </div>
  );
}
