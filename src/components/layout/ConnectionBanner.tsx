"use client";

import { useEffect, useState } from "react";
import { WifiOff, Wifi } from "lucide-react";

/** Thin, quiet connectivity banner — obsidian/emerald themed. */
export function ConnectionBanner() {
  const [online, setOnline] = useState(true);
  const [justBack, setJustBack] = useState(false);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    const onOffline = () => {
      setOnline(false);
      setJustBack(false);
    };
    const onOnline = () => {
      setOnline(true);
      setJustBack(true);
      const t = setTimeout(() => setJustBack(false), 3500);
      return () => clearTimeout(t);
    };
    sync();
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  if (online && !justBack) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center px-4 pt-2 transition-all duration-300"
    >
      <div
        className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-[12px] font-semibold shadow-xl backdrop-blur-xl ${
          online
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
            : "border-amber-500/30 bg-[#1a1408]/90 text-amber-200"
        }`}
      >
        {online ? <Wifi size={14} /> : <WifiOff size={14} />}
        {online
          ? "تم الاتصال — جاري المزامنة..."
          : "أنت غير متصل بالإنترنت — يمكنك قراءة الرسائل المحفوظة"}
      </div>
    </div>
  );
}
