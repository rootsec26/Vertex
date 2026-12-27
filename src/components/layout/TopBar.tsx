"use client";

import { Bell, Maximize, Minimize, Moon, Search, Sun, Timer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/ui/Logo";
import { useApp } from "@/lib/store";

/** Dashboard top navigation: brand + badge, global search pill, quick actions. */
export function TopBar() {
  const { query, setQuery, theme, setTheme, channels, forums, openSheet } = useApp();
  const [fs, setFs] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const searching = query.trim().length > 0;
  const unread =
    channels.filter((c) => !c.muted).reduce((n, c) => n + c.unread, 0) +
    forums.filter((f) => !f.muted).reduce((n, f) => n + f.unread, 0);

  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // "/" focuses the global search from anywhere (Linear-style quick search).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleFs = () => {
    try {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen();
    } catch {
      /* fullscreen unavailable */
    }
  };

  const iconBtn =
    "flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-white/[0.06] hover:text-fg";

  return (
    <header className="hidden h-14 shrink-0 items-center gap-4 border-b border-line bg-side/70 px-5 backdrop-blur-xl md:flex">
      <div className="flex shrink-0 items-center gap-2.5">
        <LogoMark size={32} />
        <span dir="ltr" className="text-[15px] font-bold tracking-tight text-fg">
          Vertex
        </span>
        <span className="hidden rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-emerald-300/90 2xl:inline">
          Enterprise AI Platform
        </span>
      </div>

      <div className="mx-auto flex w-full max-w-md items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 transition focus-within:border-emerald-500/40 focus-within:bg-emerald-500/[0.06]">
        <Search size={16} className="shrink-0 text-muted" />
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث في القنوات والمجموعات..."
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
        {searching ? (
          <button onClick={() => setQuery("")} aria-label="مسح" className="text-muted transition hover:text-fg">
            <X size={15} />
          </button>
        ) : (
          <kbd className="hidden shrink-0 rounded-md border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted sm:block">
            /
          </kbd>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button onClick={() => openSheet("focus")} aria-label="غرفة التركيز" className={iconBtn}>
          <Timer size={19} />
        </button>
        <button onClick={() => openSheet("settings")} aria-label="الإشعارات" className={`relative ${iconBtn}`}>
          <Bell size={19} />
          {unread > 0 && (
            <span className="absolute end-2 top-2 h-2 w-2 rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.9)] ring-2 ring-side" />
          )}
        </button>
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label="تبديل المظهر"
          className={iconBtn}
        >
          {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
        </button>
        <button onClick={toggleFs} aria-label="ملء الشاشة" className={iconBtn}>
          {fs ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      </div>
    </header>
  );
}
