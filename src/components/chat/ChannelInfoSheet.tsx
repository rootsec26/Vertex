"use client";

import { Flag, Lock, ShieldCheck, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { ChannelIcon } from "@/components/inbox/ChannelIcon";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/Badges";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/store";
import type { Channel, Role } from "@/lib/types";
import { formatCount, messageTime } from "@/lib/utils";

interface GroupReport {
  id: string;
  reporter_id: string;
  reported_user_id: string;
  message_id: string | null;
  reason: string | null;
  details: string | null;
  status: string | null;
  created_at: string;
  reporter_username: string | null;
  reporter_display_name: string | null;
  reported_username: string | null;
  reported_display_name: string | null;
  message_content: string | null;
}

interface GroupMember {
  user_id: string;
  role: string | null;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  is_moderator: boolean | null;
  joined_at: string | null;
}

export function ChannelInfoSheet({ channel, onClose }: { channel: Channel; onClose: () => void }) {
  const { messages, getUser, openProfile, fetchGroupReports, fetchGroupMembers } = useApp();
  const [reports, setReports] = useState<{ for: string; list: GroupReport[] } | null>(null);
  const [roster, setRoster] = useState<{ for: string; list: GroupMember[] } | null>(null);

  useEffect(() => {
    if (!channel.canModerateHere || channel.kind === "dm") return;
    let alive = true;
    void fetchGroupReports(channel.id).then((r) => {
      if (alive) setReports({ for: channel.id, list: r });
    });
    return () => {
      alive = false;
    };
  }, [channel.id, channel.canModerateHere, channel.kind, fetchGroupReports]);

  const reportList =
    channel.canModerateHere && channel.kind !== "dm" && reports?.for === channel.id
      ? reports.list
      : null;

  // Real member roster for community channels.
  useEffect(() => {
    if (channel.kind === "dm") return;
    let alive = true;
    void fetchGroupMembers(channel.id).then((list) => {
      if (alive) setRoster({ for: channel.id, list });
    });
    return () => {
      alive = false;
    };
  }, [channel.id, channel.kind, fetchGroupMembers]);

  const memberList =
    channel.kind !== "dm" && roster?.for === channel.id ? roster.list : null;

  // People who have spoken here, privileged roles first (DM / fallback).
  const ids = Array.from(new Set((messages[channel.id] ?? []).map((m) => m.authorId)));
  const speakers = ids
    .map((id) => getUser(id))
    .filter((u): u is NonNullable<typeof u> => !!u)
    .sort((a, b) => Number(b.role !== "student") - Number(a.role !== "student"));
  const people = memberList ? [] : speakers;

  return (
    <Sheet title="معلومات القناة" onClose={onClose}>
      <div className="flex items-center gap-4">
        <ChannelIcon channel={channel} size={60} />
        <div className="min-w-0">
          <div className="truncate text-lg font-bold">{channel.name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
            <Users size={13} />
            {formatCount(channel.members)} عضو
            {channel.readOnly && (
              <>
                <span>·</span>
                <Lock size={12} />
                للقراءة فقط
              </>
            )}
          </div>
        </div>
      </div>
      <p className="mt-4 text-sm leading-7 text-muted">{channel.description}</p>

      <div className="mt-4 rounded-2xl border border-ok/25 bg-ok/8 p-3.5">
        <div className="flex items-center gap-2 text-sm font-bold text-ok">
          <ShieldCheck size={17} />
          قواعد المجتمع
        </div>
        <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] leading-6 text-muted">
          <li>لا صور شخصية ولا مشاركة صور.</li>
          <li>لا بيانات شخصية أو روابط خارجية.</li>
          <li>احترام الجميع، والتركيز على التعلم.</li>
        </ul>
      </div>

      {reportList !== null && (
        <>
          <h3 className="mb-2 mt-5 flex items-center gap-1.5 text-xs font-bold text-muted">
            <Flag size={13} />
            البلاغات ({reportList.length.toLocaleString("ar-EG")})
          </h3>
          {reportList.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
              مفيش بلاغات في الجروب ده
            </p>
          ) : (
            <ul className="space-y-2">
              {reportList.slice(0, 20).map((r) => (
                <li
                  key={r.id}
                  className="rounded-xl border border-line bg-elev/50 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                    <span>
                      {r.reporter_display_name || r.reporter_username || "عضو"} ←{" "}
                      {r.reported_display_name || r.reported_username || "عضو"}
                    </span>
                    <span>{messageTime(r.created_at)}</span>
                  </div>
                  <p className="mt-1 text-[13px] font-semibold">{r.reason || "بلاغ"}</p>
                  {r.details && (
                    <p className="mt-0.5 text-xs text-muted">{r.details}</p>
                  )}
                  {r.message_content && (
                    <p className="mt-1 line-clamp-2 rounded-lg bg-surface px-2 py-1 text-xs text-muted">
                      {r.message_content}
                    </p>
                  )}
                  {r.status && r.status !== "pending" && (
                    <span className="mt-1 inline-block rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-bold text-accent">
                      {r.status === "reviewed" ? "تمت المراجعة" : "مرفوض"}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {memberList !== null && (
        <>
          <h3 className="mb-2 mt-5 flex items-center gap-1.5 text-xs font-bold text-muted">
            <Users size={13} />
            الأعضاء ({memberList.length.toLocaleString("ar-EG")})
          </h3>
          {memberList.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
              مفيش أعضاء لسه
            </p>
          ) : (
            <ul className="space-y-1">
              {[...memberList]
                .sort((a, b) => memberRank(b) - memberRank(a))
                .map((m) => {
                  const u = getUser(m.user_id);
                  const name = u?.name ?? m.display_name ?? m.username ?? "عضو";
                  const username = u?.username ?? m.username ?? "";
                  const role = u?.role ?? memberRole(m);
                  const avatar = u?.avatar ?? { gradient: 0, glyph: "initial" as const };
                  return (
                    <li key={m.user_id}>
                      <button
                        onClick={() => openProfile(m.user_id)}
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-start transition hover:bg-elev"
                      >
                        <Avatar avatar={avatar} name={name} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{name}</span>
                          {username && (
                            <span dir="ltr" className="block truncate text-start text-[11px] text-muted">
                              @{username}
                            </span>
                          )}
                        </span>
                        <RoleBadge role={role} />
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}
        </>
      )}

      {people.length > 0 && (
        <>
          <h3 className="mb-2 mt-5 text-xs font-bold text-muted">المشاركون</h3>
          <ul className="space-y-1">
            {people.map((u) => (
              <li key={u.id}>
                <button
                  onClick={() => openProfile(u.id)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-start transition hover:bg-elev"
                >
                  <Avatar avatar={u.avatar} name={u.name} size={36} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{u.name}</span>
                  <RoleBadge role={u.role} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

function memberRole(m: GroupMember): Role {
  if (m.role === "admin" || m.role === "owner") return "staff";
  if (m.is_moderator) return "moderator";
  return "student";
}

function memberRank(m: GroupMember): number {
  const r = memberRole(m);
  return r === "staff" ? 2 : r === "moderator" || r === "teacher" ? 1 : 0;
}
