"use client";

import { FileText, Megaphone, MessagesSquare } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useApp } from "@/lib/store";
import type { Channel } from "@/lib/types";

export function ChannelIcon({ channel, size = 48 }: { channel: Channel; size?: number }) {
  const { getUser } = useApp();

  if (channel.kind === "dm") {
    const peer = channel.peerId ? getUser(channel.peerId) : undefined;
    if (peer) return <Avatar avatar={peer.avatar} name={peer.name} size={size} />;
  }

  let bg = "linear-gradient(135deg,#34D399,#059669)";
  let content: React.ReactNode = null;
  if (channel.icon === "chat") {
    bg = "linear-gradient(135deg,#0F2E22,#0A1F19)";
    content = <MessagesSquare size={size * 0.46} className="text-emerald-300" />;
  } else if (channel.icon === "megaphone") {
    bg = "linear-gradient(135deg,#A7F3D0,#10B981)";
    content = <Megaphone size={size * 0.46} className="text-emerald-950" />;
  } else if (channel.icon === "file") {
    bg = "linear-gradient(135deg,#6EE7B7,#0D9488)";
    content = <FileText size={size * 0.46} className="text-emerald-950" />;
  } else {
    content = (
      <span className="font-bold leading-none" style={{ fontSize: size * 0.46 }}>
        {channel.badgeText}
      </span>
    );
  }

  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center text-emerald-950"
      style={{
        width: size,
        height: size,
        borderRadius: "32%",
        background: bg,
        boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.22), 0 0 0 1.5px var(--line)",
      }}
    >
      {content}
    </span>
  );
}
