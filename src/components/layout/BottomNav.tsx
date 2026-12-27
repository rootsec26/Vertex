"use client";

import { HelpCircle, MessageSquare, Settings, Timer, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/lib/store";

/** Mobile-only native-style bottom navigation. */
export function BottomNav() {
  const pathname = usePathname();
  const { openSheet, channels, forums } = useApp();
  const inForum = pathname.startsWith("/forum");
  const unreadChats = channels.filter((c) => !c.muted).reduce((n, c) => n + c.unread, 0);
  const unreadForums = forums.filter((f) => !f.muted).reduce((n, f) => n + f.unread, 0);

  const base =
    "relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-all duration-150";
  const on = "text-accent";
  const off = "text-muted";
  const pill = (active: boolean) =>
    `pointer-events-none absolute inset-x-4 top-1 h-9 rounded-full transition-all duration-200 ${
      active ? "bg-accent/12 opacity-100" : "opacity-0"
    }`;

  return (
    <nav className="glass z-30 flex shrink-0 border-t border-line bg-side/95 pb-[env(safe-area-inset-bottom)] md:hidden">
      <Link href="/" className={`${base} ${!inForum ? on : off}`}>
        <span className={pill(!inForum)} />
        <span className="relative">
          <MessageSquare size={22} />
          {unreadChats > 0 && <span className="absolute -end-1 -top-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-side" />}
        </span>
        الرئيسية
      </Link>
      <Link href="/forum/all" className={`${base} ${inForum ? on : off}`}>
        <span className={pill(inForum)} />
        <span className="relative">
          <HelpCircle size={22} />
          {unreadForums > 0 && <span className="absolute -end-1 -top-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-side" />}
        </span>
        الأسئلة
      </Link>
      <button onClick={() => openSheet("focus")} className={`${base} ${off}`}>
        <Timer size={22} />
        تركيز
      </button>
      <button onClick={() => openSheet("myProfile")} className={`${base} ${off}`}>
        <UserRound size={22} />
        ملفي
      </button>
      <button onClick={() => openSheet("settings")} className={`${base} ${off}`}>
        <Settings size={22} />
        الإعدادات
      </button>
    </nav>
  );
}
