"use client";

import { Loader2, Search, Star, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/store";
import type { Channel } from "@/lib/types";
import { formatCount, messageTime } from "@/lib/utils";

const SUBJECT_FILTERS = [
  "الكل",
  "فيزياء",
  "كيمياء",
  "أحياء",
  "رياضيات",
  "عربي",
  "إنجليزي",
  "تاريخ",
  "جغرافيا",
  "مراجعة",
];

/** Smart Vault drawer/sheet: pinned summaries + important messages. */
export function SavedVaultSheet({
  channel,
  onClose,
  onOpenMessage,
}: {
  channel: Channel;
  onClose: () => void;
  onOpenMessage: (messageId: string) => void;
}) {
  const {
    savedItems,
    messages,
    loadSavedItems,
    unsaveMessage,
    getUser,
  } = useApp();
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("الكل");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void loadSavedItems(channel.id, true).finally(() => {
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [channel.id, loadSavedItems]);

  const items = useMemo(
    () => savedItems[channel.id] ?? [],
    [savedItems, channel.id],
  );
  const subjectOptions = useMemo(() => {
    const custom = items
      .map((i) => i.subjectTag?.trim())
      .filter((s): s is string => !!s);
    return [...new Set([...SUBJECT_FILTERS.slice(1), ...custom])];
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tag = subject === "الكل" ? "" : subject.trim().toLowerCase();
    return items.filter((item) => {
      if (tag && (item.subjectTag ?? "").trim().toLowerCase() !== tag) return false;
      if (!q) return true;
      const local = messages[channel.id]?.find((m) => m.id === item.messageId);
      const haystack = [
        item.title,
        item.subjectTag ?? "",
        item.snippet ?? "",
        local?.text ?? "",
        item.messageId,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, query, subject, messages, channel.id]);

  const remove = (messageId: string) => {
    if (window.confirm("إزالة هذا العنصر من بنك الملخصات؟")) {
      void unsaveMessage(channel.id, messageId);
    }
  };

  return (
    <Sheet title="بنك الملخصات" onClose={onClose} size="lg">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-2xl border border-line bg-elev/50 px-3 py-2.5">
          <Search size={16} className="shrink-0 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في الملخصات والرسائل المثبتة…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          {query && (
            <span className="shrink-0 text-[11px] text-muted">
              {formatCount(filtered.length)}
            </span>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {["الكل", ...subjectOptions].map((s) => (
            <button
              key={s}
              onClick={() => setSubject(s)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                subject === s
                  ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-300"
                  : "border-line bg-elev/50 text-muted hover:text-fg"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-2 py-4" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-20 rounded-2xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
            <Star size={26} className="text-emerald-400/70" />
            <p className="text-sm font-semibold">
              {items.length ? "مفيش نتائج مطابقة" : "مفيش ملخصات مثبتة لسه"}
            </p>
            <p className="text-xs leading-5 text-muted">
              {items.length
                ? "جرّب كلمة بحث أو مادة تانية"
                : "المشرفون يقدروا يثبّتوا الرسائل المهمة من قائمة ⋯"}
            </p>
          </div>
        ) : (
          <ul className="space-y-2 pb-2">
            {filtered.map((item) => {
              const local = messages[channel.id]?.find((m) => m.id === item.messageId);
              const snippet =
                item.snippet ??
                (local?.voice
                  ? "🎤 رسالة صوتية"
                  : local?.attachment
                    ? `📎 ${local.attachment.name}`
                    : local?.text) ??
                "";
              const saver = item.createdBy ? getUser(item.createdBy) : undefined;
              return (
                <li
                  key={item.id}
                  className="flex items-stretch gap-1 rounded-2xl border border-line bg-elev/40 transition hover:border-emerald-400/35 hover:bg-elev/70"
                >
                  <button
                    onClick={() => {
                      onOpenMessage(item.messageId);
                      onClose();
                    }}
                    className="min-w-0 flex-1 px-3.5 py-3 text-start"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold">{item.title}</span>
                      {item.subjectTag && (
                        <span className="rounded-full bg-emerald-400/12 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          {item.subjectTag}
                        </span>
                      )}
                    </div>
                    {snippet && (
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">
                        {snippet}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-muted">
                      <span className="inline-flex items-center gap-1 text-amber-400">
                        <Star size={10} className="fill-current" />
                        مثبت
                      </span>
                      <span>{messageTime(item.createdAt)}</span>
                      {saver && <span>بواسطة {saver.name}</span>}
                    </div>
                  </button>
                  {channel.canModerateHere && (
                    <button
                      onClick={() => remove(item.messageId)}
                      aria-label="إزالة من بنك الملخصات"
                      className="flex w-10 shrink-0 items-center justify-center self-center rounded-xl text-muted transition hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {items.length > 0 && (
          <p className="pb-1 text-center text-[11px] text-muted">
            {formatCount(items.length)} عنصر في البنك
          </p>
        )}
      </div>
    </Sheet>
  );
}
