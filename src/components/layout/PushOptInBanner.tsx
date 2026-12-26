"use client";

import { BellRing, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  enablePushNotifications,
  hasPushSubscription,
  isPushSupported,
} from "@/lib/pushNotifications";
import { useApp } from "@/lib/store";

const LS_KEY = "vertex.pushPrompted";

/** One-time quiet banner prompting the user to enable device push. */
export function PushOptInBanner() {
  const { authed } = useApp();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!authed || !isPushSupported()) return;
    if (Notification.permission !== "default") return;
    try {
      if (localStorage.getItem(LS_KEY)) return;
    } catch {
      return;
    }
    let alive = true;
    void hasPushSubscription().then((has) => {
      if (alive && !has) setVisible(true);
    });
    return () => {
      alive = false;
    };
  }, [authed]);

  if (!visible) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(LS_KEY, "1");
    } catch {}
    setVisible(false);
  };

  const enable = async () => {
    setBusy(true);
    const res = await enablePushNotifications();
    setBusy(false);
    if (res.ok) dismiss();
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 md:bottom-6">
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-emerald-500/25 bg-[#0b120e]/95 px-4 py-3 shadow-2xl shadow-black/50 backdrop-blur-xl">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
          <BellRing size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold text-fg">فعّل إشعارات الجهاز</div>
          <div className="truncate text-[11px] text-muted">
            وصلك إشعار فوري حتى والتطبيق مغلق
          </div>
        </div>
        <button
          onClick={() => void enable()}
          disabled={busy}
          className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-bold text-on-accent transition hover:bg-accent-strong disabled:opacity-50"
        >
          {busy ? "..." : "تفعيل"}
        </button>
        <button
          onClick={dismiss}
          aria-label="إغلاق"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-white/[0.06] hover:text-fg"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
