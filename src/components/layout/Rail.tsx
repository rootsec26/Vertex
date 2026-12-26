"use client";

import { HelpCircle, MessageSquare, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/ui/Avatar";
import { useApp } from "@/lib/store";

/** Desktop-only slim navigation rail. */
export function Rail() {
  const pathname = usePathname();
  const { me, openSheet } = useApp();
  const inForum = pathname.startsWith("/forum");

  const itemCls = (active: boolean) =>
    `relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-150 ${
      active
        ? "bg-accent/12 text-accent shadow-[inset_0_0_0_1px_rgba(16,185,129,0.4)]"
        : "text-muted hover:bg-white/[0.04] hover:text-fg"
    }`;

  return (
    <nav className="hidden w-[64px] shrink-0 flex-col items-center gap-2 border-e border-line bg-bg py-4 md:flex lg:hidden">
      <Link href="/" title="الرسائل" className={itemCls(!inForum)}>
        <MessageSquare size={21} />
      </Link>
      <Link href="/forum/all" title="الأسئلة والمنتديات" className={itemCls(inForum)}>
        <HelpCircle size={21} />
      </Link>
      <div className="flex-1" />
      <button
        title="ملفي الشخصي"
        onClick={() => openSheet("myProfile")}
        className="rounded-2xl p-1 transition hover:bg-elev"
      >
        <Avatar avatar={me.avatar} name={me.name} size={36} />
      </button>
      <button
        title="الإعدادات"
        onClick={() => openSheet("settings")}
        className={itemCls(false)}
      >
        <Settings size={21} />
      </button>
    </nav>
  );
}
