"use client";

import {
  Download,
  Ellipsis,
  LogOut,
  Megaphone,
  MessageSquare,
  Settings,
  UserRound,
  Users,
  Bell,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useApp } from "@/lib/store";

/** Right-side slim icon rail (desktop, lg+): icons only with hover tooltips. */
export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { channels, forums, openSheet, logout } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const official = channels.find((c) => c.kind === "official");
  const community = channels.find((c) => c.kind === "community");
  const unread =
    channels.filter((c) => !c.muted).reduce((n, c) => n + c.unread, 0) +
    forums.filter((f) => !f.muted).reduce((n, f) => n + f.unread, 0);

  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: MouseEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [moreOpen]);

  const itemCls = (active: boolean) =>
    `relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-150 ${
      active
        ? "bg-emerald-500/10 text-white shadow-[inset_0_0_0_1px_rgba(16,185,129,0.45),0_0_20px_-8px_rgba(16,185,129,0.55)]"
        : "text-muted hover:bg-white/[0.04] hover:text-fg"
    }`;

  const go = (fn: () => void) => () => {
    setMoreOpen(false);
    fn();
  };

  const Tip = ({ label, children, hide }: { label: string; children: ReactNode; hide?: boolean }) => (
    <span className="group relative flex">
      {children}
      {!hide && (
        <span className="pointer-events-none absolute right-full top-1/2 z-[100] mr-2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-[#0B0F0D] px-2.5 py-1 text-[11px] font-medium text-fg opacity-0 shadow-2xl transition-opacity duration-150 group-hover:opacity-100">
          {label}
        </span>
      )}
    </span>
  );

  return (
    <aside className="relative z-50 hidden w-[64px] shrink-0 flex-col items-center gap-2 overflow-visible border-line bg-side/80 py-4 backdrop-blur-xl lg:flex">
      <nav className="flex min-h-0 flex-1 flex-col items-center gap-2">
        <Tip label="المحادثات">
          <Link href="/" className={itemCls(pathname === "/")}>
            <MessageSquare size={20} />
          </Link>
        </Tip>
        <Tip label="القنوات الرسمية">
          <Link
            href={official ? `/chat/${official.id}` : "/"}
            className={itemCls(!!official && pathname === `/chat/${official.id}`)}
          >
            <Megaphone size={20} />
          </Link>
        </Tip>
        <Tip label="المجتمع العام">
          <Link
            href={community ? `/chat/${community.id}` : "/"}
            className={itemCls(!!community && pathname === `/chat/${community.id}`)}
          >
            <Users size={20} />
          </Link>
        </Tip>
        <Tip label="الإشعارات">
          <button onClick={() => openSheet("settings")} className={itemCls(false)}>
            <span className="relative">
              <Bell size={20} />
              {unread > 0 && (
                <span className="absolute -end-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#10B981] px-1 text-[9px] font-bold text-[#03130b]">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </span>
          </button>
        </Tip>
        <Tip label="الإعدادات">
          <button onClick={() => openSheet("settings")} className={itemCls(false)}>
            <Settings size={20} />
          </button>
        </Tip>
      </nav>

      <div className="flex flex-col items-center gap-2">
        <Tip label="تحميل تطبيق Vertex">
          <Link href="/install" className={itemCls(false)}>
            <Download size={20} />
          </Link>
        </Tip>
        <div ref={moreRef} className="relative">
          <Tip label="المزيد" hide={moreOpen}>
            <button onClick={() => setMoreOpen((v) => !v)} className={itemCls(moreOpen)}>
              <Ellipsis size={20} />
            </button>
          </Tip>
          {moreOpen && (
            <div className="animate-fade absolute bottom-0 right-full z-[200] mr-2 w-52 overflow-hidden rounded-2xl border border-white/10 bg-[#0B0F0D] shadow-2xl shadow-black/70">
              <button
                onClick={go(() => openSheet("myProfile"))}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-start text-sm font-medium text-fg transition hover:bg-surface"
              >
                <UserRound size={16} className="text-muted" />
                ملفي الشخصي
              </button>
              <button
                onClick={go(() => router.push("/install"))}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-start text-sm font-medium text-fg transition hover:bg-surface"
              >
                <Download size={16} className="text-muted" />
                تحميل تطبيق Vertex
              </button>
              <div className="my-1 border-t border-line" />
              <button
                onClick={go(() => {
                  logout();
                  router.replace("/login");
                })}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-start text-sm font-medium text-rose-400 transition hover:bg-surface"
              >
                <LogOut size={16} />
                تسجيل الخروج
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
