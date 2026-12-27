"use client";

import { MessageCircleMore, Pencil, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge, StatusChip, VerifiedMark, XpBadge } from "@/components/ui/Badges";
import { Sheet } from "@/components/ui/Sheet";
import { ROLE_META } from "@/lib/constants";
import { useApp } from "@/lib/store";

export function ProfileCard() {
  const { profileId, getUser, closeProfile, me, openSheet, channels, requestDm, getUserXp } = useApp();
  const user = profileId ? getUser(profileId) : undefined;
  const userXp = user ? (getUserXp(user.id)?.xp ?? 0) : 0;
  if (!user) return null;

  const isMe = user.id === me.id;
  const existingDm = channels.find((c) => c.kind === "dm" && c.peerId === user.id);

  return (
    <Sheet onClose={closeProfile}>
      <div className="relative -mx-5 -mt-2 mb-12 h-24 overflow-hidden rounded-t-3xl md:mt-0">
        <div
          className="absolute inset-0 opacity-90"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, rgba(16,185,129,0.45), transparent 60%), radial-gradient(circle at 85% 80%, rgba(255,255,255,0.14), transparent 55%)",
          }}
        />
        <div className="bg-grid absolute inset-0" />
        <div className="absolute -bottom-9 left-1/2 -translate-x-1/2">
          <div className="rounded-[34%] border-4 border-surface">
            <Avatar avatar={user.avatar} name={user.name} size={84} />
          </div>
        </div>
      </div>

      <div className="text-center">
        <div className="flex items-center justify-center gap-1.5">
          <h2 className="text-xl font-bold">{user.name}</h2>
          {ROLE_META[user.role].verified && <VerifiedMark size={19} />}
        </div>
        <div dir="ltr" className="mt-0.5 text-sm text-muted">
          @{user.username}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full border border-line bg-elev/60 px-2.5 py-1 text-xs font-medium">
            {user.grade}
          </span>
          <RoleBadge role={user.role} />
          <XpBadge xp={userXp} />
          {userXp > 0 && (
            <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              {userXp.toLocaleString("ar-EG")} XP
            </span>
          )}
        </div>

        {user.status && (
          <div className="mt-3">
            <StatusChip status={user.status} />
          </div>
        )}

        <div className="mt-5 rounded-2xl border border-line bg-elev/40 p-3.5 text-start">
          <div className="mb-1 text-[11px] font-bold text-muted">النبذة</div>
          <p className="text-sm leading-7">
            {user.bio || <span className="text-muted">لم يضف هذا العضو نبذة بعد.</span>}
          </p>
        </div>

        <div className="mt-5 flex gap-2">
          {isMe ? (
            <button
              onClick={() => {
                closeProfile();
                openSheet("myProfile");
              }}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-strong"
            >
              <Pencil size={16} />
              تعديل ملفي
            </button>
          ) : existingDm ? (
            <Link
              href={`/chat/${existingDm.id}`}
              onClick={closeProfile}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-strong"
            >
              <MessageCircleMore size={17} />
              فتح المحادثة
            </Link>
          ) : (
            <button
              onClick={() => {
                requestDm(user.id);
                closeProfile();
              }}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-strong"
            >
              <MessageCircleMore size={17} />
              طلب محادثة خاصة
            </button>
          )}
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-muted">
          <ShieldCheck size={13} className="text-ok" />
          ملفات Vertex بلا صور شخصية لحمايتك
        </p>
      </div>
    </Sheet>
  );
}
