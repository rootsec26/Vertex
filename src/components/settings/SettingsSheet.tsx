"use client";

import {
  Bell,
  BellRing,
  ChevronLeft,
  Download,
  Flag,
  LogOut,
  Moon,
  Palette,
  Sun,
  Timer,
  Volume2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Sheet } from "@/components/ui/Sheet";
import { Toggle } from "@/components/ui/Toggle";
import {
  disablePushNotifications,
  enablePushNotifications,
  hasPushSubscription,
  isPushSupported,
} from "@/lib/pushNotifications";
import { useApp } from "@/lib/store";

export function SettingsSheet() {
  const {
    me,
    closeSheet,
    openSheet,
    soundOn,
    setSoundOn,
    theme,
    setTheme,
    notifPermission,
    logout,
  } = useApp();
  const router = useRouter();
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (!isPushSupported()) return;
    void hasPushSubscription().then(setPushOn);
  }, []);

  const togglePush = async () => {
    setPushBusy(true);
    try {
      if (pushOn) {
        await disablePushNotifications();
        setPushOn(false);
      } else {
        const res = await enablePushNotifications();
        setPushOn(res.ok);
      }
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <Sheet title="الإعدادات والإشعارات" onClose={closeSheet}>
      <button
        onClick={() => openSheet("myProfile")}
        className="flex w-full items-center gap-3 rounded-2xl border border-line bg-elev/40 p-3.5 text-start transition hover:bg-elev"
      >
        <Avatar avatar={me.avatar} name={me.name} size={52} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{me.name}</div>
          <div className="text-xs text-muted">تعديل النبذة والحالة والأفاتار</div>
        </div>
        <ChevronLeft size={18} className="text-muted" />
      </button>

      <h3 className="mb-2 mt-6 text-xs font-bold text-muted">التطبيق</h3>
      <div className="divide-y divide-line rounded-2xl border border-line">
        <button
          onClick={() => {
            closeSheet();
            router.push("/install");
          }}
          className="flex w-full items-center gap-3 p-3.5 text-start transition hover:bg-elev/60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <Download size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">تحميل تطبيق Vertex</div>
            <div className="text-xs text-muted">ثبّته على Android و iPhone والكمبيوتر</div>
          </div>
          <ChevronLeft size={18} className="text-muted" />
        </button>
        <button
          onClick={() => openSheet("focus")}
          className="flex w-full items-center gap-3 p-3.5 text-start transition hover:bg-elev/60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
            <Timer size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">غرفة التركيز</div>
            <div className="text-xs text-muted">Pomodoro مع كتم الإشعارات أثناء المذاكرة</div>
          </div>
          <ChevronLeft size={18} className="text-muted" />
        </button>
        <button
          onClick={() => openSheet("report")}
          className="flex w-full items-center gap-3 p-3.5 text-start transition hover:bg-elev/60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <Flag size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">إبلاغ عن مشكلة</div>
            <div className="text-xs text-muted">بلّغ عن خطأ أو اقترح تحسين — فريق الدعم هيطّلع</div>
          </div>
          <ChevronLeft size={18} className="text-muted" />
        </button>
      </div>

      <h3 className="mb-2 mt-6 text-xs font-bold text-muted">الإشعارات</h3>
      <div className="divide-y divide-line rounded-2xl border border-line">
        <Row icon={<Volume2 size={18} />} title="صوت الإشعارات" desc="تنبيه صوتي عند وصول رسالة جديدة">
          <Toggle checked={soundOn} onChange={setSoundOn} label="صوت الإشعارات" />
        </Row>
        <Row
          icon={<BellRing size={18} />}
          title="إشعارات الجهاز"
          desc="إشعارات فورية حتى والتطبيق مغلق — على Android وWindows وiPhone"
        >
          <span className={pushBusy || !isPushSupported() ? "pointer-events-none opacity-50" : ""}>
            <Toggle
              checked={pushOn}
              onChange={() => void togglePush()}
              label="إشعارات الجهاز"
            />
          </span>
        </Row>
      </div>

      <div className="mt-3 rounded-2xl border border-line bg-elev/40 p-4">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              pushOn ? "bg-ok/15 text-ok" : "bg-accent/15 text-accent"
            }`}
          >
            {pushOn ? <BellRing size={19} /> : <Bell size={19} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">إشعارات Web Push</div>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              {pushOn && "مفعّلة على هذا الجهاز. هيوصلك إشعار فوري حتى لو التطبيق مقفول."}
              {!pushOn && notifPermission === "denied" &&
                "إشعارات المتصفح محظورة — فعّلها من إعدادات المتصفح أو إعدادات iOS للتطبيق المثبّت."}
              {!pushOn && notifPermission !== "denied" &&
                "فعّل الإشعارات لتصلك الرسائل والردود والإعلانات حتى والتطبيق مغلق تماماً."}
              {!isPushSupported() && "متصفحك لا يدعم إشعارات الويب — ثبّت التطبيق كـ PWA أولاً."}
            </p>
            {!pushOn && isPushSupported() && (
              <button
                onClick={() => void togglePush()}
                disabled={pushBusy}
                className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition hover:bg-accent-strong disabled:opacity-50"
              >
                {pushBusy ? "جارٍ التفعيل..." : "تفعيل إشعارات الجهاز"}
              </button>
            )}
          </div>
        </div>
      </div>

      <h3 className="mb-2 mt-6 flex items-center gap-1.5 text-xs font-bold text-muted">
        <Palette size={14} />
        المظهر
      </h3>
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-elev/40 p-1">
        {(
          [
            ["dark", "داكن", Moon],
            ["light", "فاتح", Sun],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTheme(key)}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition ${
              theme === key ? "bg-accent text-on-accent shadow" : "text-muted hover:text-fg"
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      <button
        onClick={() => {
          logout();
          router.replace("/login");
        }}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/30 py-3 text-sm font-semibold text-rose-400 transition hover:bg-rose-500/10"
      >
        <LogOut size={16} />
        تسجيل الخروج
      </button>
      <p className="mt-4 text-center text-[11px] text-muted">Vertex · الإصدار التجريبي ٠٫١</p>
    </Sheet>
  );
}

function Row({
  icon,
  title,
  desc,
  children,
}: {
  icon: ReactNode;
  title: string;
  desc: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 p-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-elev text-muted">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs text-muted">{desc}</div>
      </div>
      {children}
    </div>
  );
}
