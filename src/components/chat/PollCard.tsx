"use client";

import { BarChart3, Check } from "lucide-react";
import { useApp } from "@/lib/store";
import type { Poll } from "@/lib/types";

/** Live poll card rendered inside the anchor message bubble. */
export function PollCard({ poll, own }: { poll: Poll; own?: boolean }) {
  const { me, votePoll } = useApp();
  const counts = poll.options.map((_, i) => poll.votes[i]?.length ?? 0);
  const total = counts.reduce((a, b) => a + b, 0);
  const border = own ? "border-white/20" : "border-line";
  const panel = own ? "bg-white/10" : "bg-elev/70";
  const qColor = own ? "text-white" : "text-fg";
  const subColor = own ? "text-white/70" : "text-muted";
  const barTrack = own ? "bg-white/20" : "bg-elev";
  const barFill = own ? "bg-white" : "bg-accent";
  const optBase = own
    ? "border-white/15 bg-white/5 hover:bg-white/10"
    : "border-line bg-surface hover:border-accent/40";
  const optMine = own ? "border-white/50 bg-white/15" : "border-accent/60 bg-accent/15";

  return (
    <div className={`mt-2 w-full min-w-56 rounded-xl border p-3 ${border} ${panel}`}>
      <div className={`mb-1 flex items-center gap-1.5 text-[10.5px] font-bold ${subColor}`}>
        <BarChart3 size={12} className={own ? "text-white/80" : "text-accent"} />
        استطلاع رأي{poll.allowMultiple ? " · اختيار متعدد" : ""}
      </div>
      <p className={`mb-2.5 text-[13.5px] font-bold leading-6 ${qColor}`}>
        {poll.question}
      </p>
      <div className="flex flex-col gap-1.5">
        {poll.options.map((opt, i) => {
          const count = counts[i];
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const mine = !!poll.votes[i]?.includes(me.id);
          return (
            <button
              key={i}
              onClick={() => votePoll(poll.id, i)}
              className={`relative overflow-hidden rounded-lg border px-3 py-2 text-start transition ${
                mine ? optMine : optBase
              }`}
            >
              <span
                className={`absolute inset-y-0 start-0 transition-[width] duration-500 ease-out ${barTrack}`}
                style={{ width: `${pct}%` }}
                aria-hidden
              />
              <span className="relative flex items-center justify-between gap-2">
                <span className={`flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold ${qColor}`}>
                  {mine && <Check size={13} className={own ? "text-white" : "text-accent"} />}
                  <span className="truncate">{opt}</span>
                </span>
                <span className={`shrink-0 text-[11px] font-bold tabular-nums ${subColor}`}>
                  {pct}% · {count}
                </span>
              </span>
              <span
                className={`absolute inset-y-0 start-0 transition-[width] duration-500 ease-out ${barFill}`}
                style={{ width: `${pct}%`, opacity: 0.35 }}
                aria-hidden
              />
            </button>
          );
        })}
      </div>
      <div className={`mt-2 text-[10.5px] ${subColor}`}>
        {total === 0 ? "كن أول من يصوّت" : `${total} صوت`}
      </div>
    </div>
  );
}
