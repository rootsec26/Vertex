"use client";

import { MessageSquarePlus, Search, Settings, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { UnreadBadge } from "@/components/ui/Badges";
import { useApp } from "@/lib/store";
import { ChannelRow } from "./ChannelRow";
import { ForumRow } from "./ForumRow";
import { InboxSection } from "./InboxSection";

export function InboxPanel() {
  const { channels, forums, messages, query, setQuery, openSheet, dmRequests, getUser } = useApp();
  const pathname = usePathname();
  const searchRef = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();
  // The TopBar already provides the single global search on the home dashboard (md+);
  // keep this one only where the TopBar is absent (mobile, or non-home pages).
  const searchCls = pathname === "/" ? "md:hidden" : "";

  // "/" focuses search from anywhere (Linear-style quick search).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const searching = q.length > 0;

  const matchChannel = (c: (typeof channels)[number]) => {
    if (!searching) return true;
    const last = messages[c.id]?.at(-1)?.text ?? "";
    return c.name.toLowerCase().includes(q) || last.toLowerCase().includes(q);
  };

  const sortPinned = <T extends { pinned: boolean }>(a: T, b: T) =>
    Number(b.pinned) - Number(a.pinned);

  const official = channels.filter((c) => c.kind === "official" && matchChannel(c));
  const community = channels.filter((c) => c.kind === "community" && matchChannel(c));
  const grades = channels.filter((c) => c.kind === "grade" && matchChannel(c));
  const dms = channels
    .filter((c) => c.kind === "dm" && matchChannel(c))
    .sort(sortPinned);
  const fs = forums.filter((f) => !searching || f.name.toLowerCase().includes(q) || f.description.includes(q));

  const unreadOf = (list: { unread: number; muted: boolean }[]) =>
    list.filter((x) => !x.muted).reduce((n, x) => n + x.unread, 0);

  const nothing = !official.length && !community.length && !grades.length && !dms.length && !fs.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 space-y-3 px-4 pb-3 pt-4 md:pt-5">
        <div className="flex items-center justify-end">
          <button
            onClick={() => openSheet("settings")}
            aria-label="الإعدادات"
            className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-elev hover:text-fg"
          >
            <Settings size={21} />
          </button>
        </div>
        <label className={`${searchCls} flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2.5 backdrop-blur-xl transition focus-within:border-emerald-500/40 focus-within:bg-emerald-500/[0.06]`}>
          <Search size={17} className="shrink-0 text-muted" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في القنوات والمجموعات…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          {!searching && (
            <kbd className="hidden shrink-0 rounded-md border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted sm:block">
              /
            </kbd>
          )}
          {searching && (
            <button onClick={() => setQuery("")} aria-label="مسح" className="text-muted hover:text-fg">
              <X size={16} />
            </button>
          )}
        </label>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {official.length > 0 && (
          <InboxSection title="القنوات الرسمية" unread={unreadOf(official)} forceOpen={searching}>
            {official.sort(sortPinned).map((c) => (
              <ChannelRow key={c.id} channel={c} />
            ))}
          </InboxSection>
        )}

        {community.length > 0 && (
          <InboxSection title="المجتمع العام" unread={unreadOf(community)} forceOpen={searching}>
            {community.sort(sortPinned).map((c) => (
              <ChannelRow key={c.id} channel={c} />
            ))}
          </InboxSection>
        )}

        {grades.length > 0 && (
          <InboxSection title="مجموعات الدفعات" unread={unreadOf(grades)} forceOpen={searching}>
            {[...grades]
              .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
              .map((c) => (
                <ChannelRow key={c.id} channel={c} />
              ))}
          </InboxSection>
        )}

        {fs.length > 0 && (
          <InboxSection title="منتديات الأسئلة والأجوبة" unread={unreadOf(fs)} forceOpen={searching}>
            {fs.sort(sortPinned).map((f) => (
              <ForumRow key={f.id} forum={f} />
            ))}
          </InboxSection>
        )}

        {(dms.length > 0 || !searching) && (
          <InboxSection
            title="المحادثات الخاصة"
            unread={unreadOf(dms)}
            forceOpen={searching}
            action={
              <button
                onClick={() => openSheet("invite")}
                aria-label="طلبات المراسلة"
                className="relative flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-elev hover:text-accent"
              >
                <MessageSquarePlus size={16} />
                {dmRequests.length > 0 && (
                  <span className="absolute -end-0.5 -top-0.5">
                    <UnreadBadge count={dmRequests.length} />
                  </span>
                )}
              </button>
            }
          >
            {!searching && dmRequests.length > 0 && (
              <button
                onClick={() => openSheet("invite")}
                className="mb-1 flex items-center gap-3 rounded-2xl border border-dashed border-accent/40 bg-accent/8 px-3 py-2.5 text-start transition hover:bg-accent/12"
              >
                <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[32%] bg-accent/20 text-accent">
                  <MessageSquarePlus size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">طلبات المراسلة</span>
                  <span className="block truncate text-[13px] text-muted">
                    {dmRequests.map((r) => getUser(r.userId)?.name).join("، ")}
                  </span>
                </span>
                <UnreadBadge count={dmRequests.length} />
              </button>
            )}
            {dms.map((c) => (
              <ChannelRow key={c.id} channel={c} />
            ))}
            {!dms.length && (
              <p className="px-3 py-2 text-[13px] text-muted">
                لا توجد محادثات بعد. ابعت طلب مراسلة من ملف أي عضو.
              </p>
            )}
          </InboxSection>
        )}

        {nothing && (
          <div className="px-6 py-16 text-center text-sm text-muted">
            لا توجد نتائج مطابقة لـ «{query}»
          </div>
        )}
      </div>
    </div>
  );
}
