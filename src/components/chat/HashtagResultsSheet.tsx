"use client";

import { Hash, Loader2 } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Avatar } from "@/components/ui/Avatar";
import { useApp } from "@/lib/store";
import type { Channel, Message } from "@/lib/types";
import { formatCount, messageTime } from "@/lib/utils";

function preview(m: Message): string {
  if (m.voice) return "🎤 رسالة صوتية";
  if (m.attachment) return `📎 ${m.attachment.name}`;
  return m.text;
}

/** Search results for one #hashtag inside the current community channel. */
export function HashtagResultsSheet({
  channel,
  tag,
  results,
  loading,
  onClose,
  onJump,
}: {
  channel: Channel;
  tag: string;
  results: Message[];
  loading: boolean;
  onClose: () => void;
  onJump: (messageId: string) => void;
}) {
  const { getUser } = useApp();

  return (
    <Sheet title={`رسائل #${tag}`} onClose={onClose} size="lg">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2.5 text-xs font-bold text-emerald-300">
          <Hash size={15} />
          <span>
            {loading
              ? "جارٍ البحث في الجروب…"
              : `${formatCount(results.length)} رسالة بالهاشتاق ده`}
          </span>
        </div>

        {loading ? (
          <div className="space-y-2 py-4" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-16 rounded-2xl" />
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
            <Hash size={26} className="text-emerald-400/70" />
            <p className="text-sm font-semibold">مفيش رسائل بالهاشتاق ده</p>
            <p className="text-xs text-muted">جرّب هاشتاق تاني أو ابحث من الشريط العلوي</p>
          </div>
        ) : (
          <ul className="space-y-2 pb-2">
            {results.map((m) => {
              const author = getUser(m.authorId);
              return (
                <li key={m.id}>
                  <button
                    onClick={() => {
                      onJump(m.id);
                      onClose();
                    }}
                    className="flex w-full items-start gap-3 rounded-2xl border border-line bg-elev/40 px-3 py-2.5 text-start transition hover:border-emerald-400/35 hover:bg-elev/70"
                  >
                    <Avatar
                      avatar={author?.avatar ?? { gradient: 0, glyph: "initial" }}
                      name={author?.name ?? "عضو"}
                      size={36}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate text-[13px] font-bold">
                          {author?.name ?? "عضو"}
                        </span>
                        <span className="text-[10.5px] text-muted">
                          {messageTime(m.createdAt ?? "") || m.time}
                        </span>
                      </span>
                      <span className="mt-1 line-clamp-2 block text-[13px] leading-6 text-muted">
                        {preview(m)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {loading && results.length > 0 && (
          <div className="flex items-center justify-center gap-2 pb-1 text-xs text-muted">
            <Loader2 size={14} className="animate-spin" />
            بيتم تحديث النتائج…
          </div>
        )}
      </div>
    </Sheet>
  );
}
