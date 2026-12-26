"use client";

import { BellOff, Lock, Pin, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { UnreadBadge } from "@/components/ui/Badges";
import { useApp } from "@/lib/store";
import type { Channel } from "@/lib/types";
import { ChannelIcon } from "./ChannelIcon";

function firstName(name: string) {
  const tokens = name.split(/\s+/).filter((t) => t && !t.endsWith("."));
  return tokens[0] ?? name;
}

export function ChannelRow({ channel }: { channel: Channel }) {
  const pathname = usePathname();
  const router = useRouter();
  const { messages, getUser, me, deleteDm } = useApp();
  const last = messages[channel.id]?.at(-1);
  const author = last ? getUser(last.authorId) : undefined;
  const active = pathname === `/chat/${channel.id}`;

  let preview = "لا توجد رسائل بعد";
  if (last) {
    const text = last.attachment ? `📄 ${last.attachment.name}` : last.text.replace(/\s+/g, " ");
    if (channel.kind === "dm") preview = author?.id === me.id ? `أنت: ${text}` : text;
    else if (channel.readOnly) preview = text;
    else preview = `${author ? firstName(author.name) : ""}: ${text}`;
  }

  return (
    <Link
      href={`/chat/${channel.id}`}
      className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-150 ${
        active ? "bg-accent/[0.09]" : "hover:bg-white/[0.03]"
      }`}
    >
      {/* Active indicator: thin emerald bar on the inline-start edge */}
      <span
        className={`absolute inset-y-2.5 start-0 w-[3px] rounded-full bg-accent shadow-[0_0_12px_rgba(16,185,129,0.8)] transition-opacity duration-150 ${
          active ? "opacity-100" : "opacity-0"
        }`}
      />
      <ChannelIcon channel={channel} size={46} />
      <div className={`min-w-0 flex-1 ${channel.kind === "dm" ? "pe-9" : ""}`}>
        <div className="flex items-center gap-1.5">
          <span className={`truncate text-sm font-medium ${active ? "text-slate-100" : ""}`}>
            {channel.name}
          </span>
          {channel.readOnly && <Lock size={12} className="shrink-0 text-muted" />}
          {channel.pinned && <Pin size={12} className="shrink-0 -rotate-45 text-accent" />}
          <span className="ms-auto shrink-0 text-[11px] text-muted">{last?.time}</span>
        </div>
        <div className="mt-0.5 flex items-center gap-2">
          <p
            className={`min-w-0 flex-1 truncate text-xs ${
              channel.unread > 0 && !channel.muted ? "text-fg/80" : "text-slate-400/90"
            }`}
          >
            {preview}
          </p>
          {channel.muted && <BellOff size={14} className="shrink-0 text-muted" />}
          <UnreadBadge count={channel.unread} muted={channel.muted} />
        </div>
      </div>
      {channel.kind === "dm" && (
        <button
          type="button"
          aria-label="حذف المحادثة"
          title="حذف المحادثة"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!window.confirm("هل تريد حذف هذه المحادثة؟")) return;
            deleteDm(channel.id);
            if (active) router.push("/");
          }}
          className="absolute end-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted opacity-100 transition hover:bg-rose-500/10 hover:text-rose-400 md:opacity-0 md:group-hover:opacity-100"
        >
          <Trash2 size={15} />
        </button>
      )}
    </Link>
  );
}
