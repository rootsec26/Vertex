"use client";

import { BellOff, MessagesSquare, Pin } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UnreadBadge } from "@/components/ui/Badges";
import { useApp } from "@/lib/store";
import type { Forum } from "@/lib/types";

export function ForumRow({ forum }: { forum: Forum }) {
  const pathname = usePathname();
  const { questions } = useApp();
  const list = questions.filter((q) => q.forumId === forum.id);
  const open = list.filter((q) => !q.acceptedAnswerId).length;
  const active = pathname.startsWith(`/forum/${forum.id}`);

  return (
    <Link
      href={`/forum/${forum.id}`}
      className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 transition ${
        active ? "bg-accent/12" : "hover:bg-elev"
      }`}
    >
      <span
        aria-hidden
        className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center text-emerald-950"
        style={{
          borderRadius: "32%",
          background: "linear-gradient(135deg,#34D399,#059669)",
          boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.22), 0 0 0 1.5px var(--line)",
        }}
      >
        <MessagesSquare size={21} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold">{forum.name}</span>
          {forum.pinned && <Pin size={12} className="shrink-0 -rotate-45 text-accent" />}
        </div>
        <div className="mt-0.5 flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-[13px] text-muted">
            {list.length.toLocaleString("ar-EG")} سؤال · {open.toLocaleString("ar-EG")} بانتظار حل
          </p>
          {forum.muted && <BellOff size={14} className="shrink-0 text-muted" />}
          <UnreadBadge count={forum.unread} muted={forum.muted} />
        </div>
      </div>
    </Link>
  );
}
