"use client";

import { BellOff, Lock, Pin } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  const { messages, getUser, me } = useApp();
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
      {/* Active indicator: thin glowing indigo bar on the inline-start edge */}
      <span
        className={`absolute inset-y-2.5 start-0 w-[3px] rounded-full bg-accent shadow-[0_0_10px_rgba(99,102,241,0.9)] transition-opacity duration-150 ${
          active ? "opacity-100" : "opacity-0"
        }`}
      />
      <ChannelIcon channel={channel} size={46} />
      <div className="min-w-0 flex-1">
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
    </Link>
  );
}
