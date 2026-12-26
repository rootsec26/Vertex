"use client";

import {
  Bell,
  BellRing,
  ChevronLeft,
  Download,
  LogOut,
  Moon,
  Palette,
  Sun,
  Volume2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Sheet } from "@/components/ui/Sheet";
import { Toggle } from "@/components/ui/Toggle";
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
    requestNotifications,
    logout,
  } = useApp();
  const router = useRouter();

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
      </div>

      <h3 className="mb-2 mt-6 text-xs font-bold text-muted">الإشعارات</h3>
      <div className="divide-y divide-line rounded-2xl border border-line">
        <Row icon={<Volume2 size={18} />} title="صوت الإشعارات" desc="تنبيه صوتي عند وصول رسالة جديدة">
          <Toggle checked={soundOn} onChange={setSoundOn} label="صوت الإشعارات" />
        </Row>
      </div>

      <div className="mt-3 rounded-2xl border border-line bg-elev/40 p-4">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              notifPermission === "granted" ? "bg-ok/15 text-ok" : "bg-accent/15 text-accent"
            }`}
          >
            {notifPermission === "granted" ? <BellRing size={19} /> : <Bell size={19} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">إشعارات المتصفح</div>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              {notifPermission === "granted" && "مفعّلة. سنُنبّهك بالرسائل المهمة والإجابات الجديدة."}
              {notifPermission === "default" && "فعّل الإشعارات لتصلك الإعلانات والردود حتى والتطبيق مغلق."}
              {notifPermission === "denied" && "تم حظر الإشعارات. يمكنك السماح بها من إعدادات المتصفح للموقع."}
              {notifPermission === "unsupported" && "متصفحك لا يدعم إشعارات الويب."}
            </p>
            {notifPermission === "default" && (
              <button
                onClick={requestNotifications}
                className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-on-accent transition hover:bg-accent-strong"
              >
                السماح بالإشعارات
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
