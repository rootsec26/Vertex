"use client";

import { Crown, Medal, Sparkles, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/Badges";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/store";
import type { XpLeaderRow } from "@/lib/types";

function rankIcon(i: number) {
  if (i === 0) return <Crown size={16} className="text-amber-300" />;
  if (i === 1) return <Medal size={16} className="text-slate-300" />;
  if (i === 2) return <Medal size={16} className="text-amber-600" />;
  return <span className="w-4 text-center text-xs font-bold text-muted">{i + 1}</span>;
}

function avatarFor(row: XpLeaderRow) {
  let h = 0;
  for (const ch of row.userId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { gradient: h % 8, glyph: "initial" as const };
}

export function LeaderboardSheet({ onClose }: { onClose: () => void }) {
  const { xpLeaderboard, refreshXpLeaderboard, getUser, openProfile } = useApp();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => setLoading(true));
    void refreshXpLeaderboard().finally(() => {
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [refreshXpLeaderboard]);

  return (
    <Sheet title="لوحة المتصدرين" onClose={onClose}>
      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/15 text-emerald-300">
          <Trophy size={22} />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-bold text-emerald-100">أكثر الطلاب تفاعلاً</div>
          <div className="text-xs text-emerald-200/70">
            +10 XP لتفاعل «💡 مفيد» و+5 XP لتفاعل «✅ حل صحيح»
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-2xl bg-elev/60" />
          ))}
        </div>
      ) : xpLeaderboard.length === 0 ? (
        <div className="rounded-2xl border border-line bg-elev/40 p-6 text-center text-sm text-muted">
          لسه مفيش نقاط — ساعد زمايلك بتفاعل «💡 مفيد» أو «✅ حل صحيح» وابدأ السجل!
        </div>
      ) : (
        <div className="space-y-1.5">
          {xpLeaderboard.map((row, i) => {
            const known = getUser(row.userId);
            return (
              <button
                key={row.userId}
                onClick={() => {
                  onClose();
                  openProfile(row.userId);
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-line bg-elev/40 p-3 text-start transition hover:border-emerald-400/40 hover:bg-elev"
              >
                <span className="flex w-6 shrink-0 justify-center">{rankIcon(i)}</span>
                <Avatar
                  avatar={known?.avatar ?? avatarFor(row)}
                  name={row.name}
                  size={42}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold">{row.name}</span>
                    <RoleBadge role={row.role} />
                  </span>
                  <span dir="ltr" className="block truncate text-start text-[11px] text-muted">
                    @{row.username}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-1 font-bold text-emerald-300">
                    <Sparkles size={12} />
                    {row.xp.toLocaleString("ar-EG")} XP
                  </span>
                  <span className="hidden text-muted sm:inline">
                    {row.helpfulCount.toLocaleString("ar-EG")} مساعدة
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
