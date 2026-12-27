"use client";

import { Flag, HelpCircle, MessageSquare, MoreHorizontal, Settings, Timer } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { useApp } from "@/lib/store";

/** Desktop-only slim navigation rail. */
export function Rail() {
  const pathname = usePathname();
  const { me, openSheet } = useApp();
  const inForum = pathname.startsWith("/forum");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [moreOpen]);

  const itemCls = (active: boolean) =>
    `relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-150 ${
      active
        ? "bg-accent/12 text-accent shadow-[inset_0_0_0_1px_rgba(16,185,129,0.4)]"
        : "text-muted hover:bg-white/[0.04] hover:text-fg"
    }`;

  const menuItemCls =
    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-fg transition hover:bg-elev";

  return (
    <nav className="hidden w-[64px] shrink-0 flex-col items-center gap-2 border-e border-line bg-bg py-4 md:flex lg:hidden">
      <Link href="/" title="الرسائل" className={itemCls(!inForum)}>
        <MessageSquare size={21} />
      </Link>
      <Link href="/forum/all" title="الأسئلة والمنتديات" className={itemCls(inForum)}>
        <HelpCircle size={21} />
      </Link>
      <div className="flex-1" />
      <button title="غرفة التركيز" onClick={() => openSheet("focus")} className={itemCls(false)}>
        <Timer size={21} />
      </button>
      <button
        title="ملفي الشخصي"
        onClick={() => openSheet("myProfile")}
        className="rounded-2xl p-1 transition hover:bg-elev"
      >
        <Avatar avatar={me.avatar} name={me.name} size={36} />
      </button>
      <div ref={moreRef} className="relative">
        {moreOpen && (
          <div className="absolute bottom-12 end-0 z-50 w-44 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-2xl">
            <button
              onClick={() => {
                setMoreOpen(false);
                openSheet("report");
              }}
              className={menuItemCls}
            >
              <Flag size={16} className="text-muted" />
              إبلاغ عن مشكلة
            </button>
            <button
              onClick={() => {
                setMoreOpen(false);
                openSheet("settings");
              }}
              className={menuItemCls}
            >
              <Settings size={16} className="text-muted" />
              الإعدادات
            </button>
          </div>
        )}
        <button
          title="المزيد"
          aria-label="المزيد"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((v) => !v)}
          className={itemCls(moreOpen)}
        >
          <MoreHorizontal size={21} />
        </button>
      </div>
    </nav>
  );
}
