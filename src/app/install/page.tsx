"use client";

import {
  BadgeCheck,
  Download,
  Laptop,
  MonitorSmartphone,
  Share,
  Smartphone,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/ui/Logo";
import {
  canNativeInstall,
  detectPwaPlatform,
  getPwaInstallPrompt,
  isStandaloneDisplay,
  onPwaInstallChange,
  promptPwaInstall,
  type PwaPlatform,
} from "@/lib/pwa";

export default function InstallPage() {
  const [platform, setPlatform] = useState<PwaPlatform>("other");
  const [nativeReady, setNativeReady] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installResult, setInstallResult] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setPlatform(detectPwaPlatform());
      setNativeReady(canNativeInstall());
      setStandalone(isStandaloneDisplay());
    };
    sync();
    return onPwaInstallChange(sync);
  }, []);

  const doInstall = async () => {
    setInstalling(true);
    setInstallResult(null);
    const res = await promptPwaInstall();
    setInstalling(false);
    if (res === "accepted") setInstallResult("accepted");
    else if (res === "dismissed") setInstallResult("dismissed");
  };

  return (
    <div className="relative flex min-h-dvh flex-col items-center overflow-hidden px-4 py-10">
      <div className="bg-grid pointer-events-none absolute inset-0" />
      <div className="relative mx-auto flex w-full max-w-lg flex-col items-center">
        <Link href="/" className="mb-8">
          <LogoMark size={56} />
        </Link>

        <h1 className="text-2xl font-bold">حمّل تطبيق Vertex</h1>
        <p className="mt-2 max-w-md text-center text-sm leading-7 text-muted">
          ثبّت Vertex على جهازك عشان يفتح بسرعة كتطبيق مستقل، يوصلك إشعارات أسرع،
          وتفضل محادثاتك ومجموعاتك في متناول إيدك.
        </p>

        {standalone ? (
          <div className="mt-8 flex w-full items-center gap-3 rounded-2xl border border-ok/30 bg-ok/10 p-4 text-sm font-semibold text-ok">
            <BadgeCheck size={22} className="shrink-0" />
            أنت تستخدم Vertex كتطبيق مستقل الآن — من غير متصفح.
          </div>
        ) : (
          <>
            {/* Native install banner */}
            {nativeReady && getPwaInstallPrompt() && (
              <button
                onClick={doInstall}
                disabled={installing}
                className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-accent/25 transition hover:bg-accent-strong disabled:opacity-60"
              >
                <Download size={18} />
                {installing ? "جاري التحميل…" : "تثبيت التطبيق الآن"}
              </button>
            )}
            {installResult === "dismissed" && (
              <p className="mt-3 text-xs text-muted">المتصفح رفض نافذة التثبيت — جرّب الطريقة اليدوية بالأسفل.</p>
            )}
            {installResult === "accepted" && (
              <p className="mt-3 text-xs font-semibold text-ok">تم التثبيت بنجاح — هيلاقي التطبيق في قائمة تطبيقاتك.</p>
            )}

            <div className="mt-8 flex w-full flex-col gap-4">
              <PlatformCard
                icon={<Smartphone size={22} />}
                title="Android"
                tint="bg-emerald-500/15 text-emerald-400"
                highlight={platform === "android"}
              >
                {nativeReady ? (
                  <p className="text-xs leading-6 text-muted">
                    جهازك يدعم التثبيت المباشر — دوس الزرار فوق أو من بطاقة Android هنا.
                  </p>
                ) : (
                  <ol className="flex flex-col gap-2 text-xs leading-6 text-muted">
                    <Step n={1}>افتح Vertex في متصفح <b className="text-fg">Chrome</b></Step>
                    <Step n={2}>اضغط أيقونة <b className="text-fg">⋮</b> (القائمة) في أعلى المتصفح</Step>
                    <Step n={3}>اختار <b className="text-fg">«تثبيت التطبيق»</b> أو <b className="text-fg">«Add to Home screen»</b> ثم أكّد</Step>
                  </ol>
                )}
              </PlatformCard>

              <PlatformCard
                icon={<Laptop size={22} />}
                title="Windows / الكمبيوتر"
                tint="bg-sky-500/15 text-sky-400"
                highlight={platform === "desktop"}
              >
                {nativeReady ? (
                  <p className="text-xs leading-6 text-muted">
                    متصفحك بيدعم التثبيت — دوس «تثبيت التطبيق الآن» فوق، أو من قائمة ⋯ ← «تثبيت Vertex».
                  </p>
                ) : (
                  <ol className="flex flex-col gap-2 text-xs leading-6 text-muted">
                    <Step n={1}>دوس أيقونة <b className="text-fg">التثبيت</b> (مربع بسهم لأعلى) في شريط العنوان — أو من قائمة ⋯</Step>
                    <Step n={2}>اختار <b className="text-fg">«تثبيت Vertex»</b> أو <b className="text-fg">«Install this site as an app»</b></Step>
                    <Step n={3}>هيتفتح Vertex في نافذة مستقلة زي أي برنامج</Step>
                  </ol>
                )}
                <p className="mt-2 text-[11px] leading-5 text-muted/80">
                  مدعوم في Chrome و Edge و Brave — متاح على Windows و macOS و Linux.
                </p>
              </PlatformCard>

              <PlatformCard
                icon={<MonitorSmartphone size={22} />}
                title="iPhone / iPad"
                tint="bg-violet-500/15 text-violet-400"
                highlight={platform === "ios"}
              >
                <p className="mb-2 text-[11px] font-semibold text-amber-400">
                  لازم تفتح الموقع في متصفح Safari — Chrome على iOS مش بيدعم التثبيت.
                </p>
                <ol className="flex flex-col gap-2 text-xs leading-6 text-muted">
                  <Step n={1} icon={<Share size={14} className="mt-0.5 inline text-fg" />}>
                    افتح Vertex في <b className="text-fg">Safari</b>، ثم اضغط زر <b className="text-fg">المشاركة</b> (مربع وفيه سهم لفوق) تحت في الوسط
                  </Step>
                  <Step n={2}>انزل تحت واختر <b className="text-fg">«إضافة إلى الشاشة الرئيسية»</b> — Add to Home Screen</Step>
                  <Step n={3}>اضغط <b className="text-fg">«إضافة»</b> فوق يمين — هيظهر أيقونة Vertex على الشاشة الرئيسية</Step>
                </ol>
              </PlatformCard>
            </div>
          </>
        )}

        <p className="mt-8 flex items-center gap-1.5 text-[11px] text-muted">
          <Sparkles size={12} className="text-accent" />
          يعمل كتطبيق مستقل (PWA) — بلا متجر تطبيقات، تحديثات فورية.
        </p>
        <Link href="/" className="mt-4 text-xs font-semibold text-accent hover:underline">
          ← رجوع للتطبيق
        </Link>
      </div>
    </div>
  );
}

function PlatformCard({
  icon,
  title,
  tint,
  highlight,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  tint: string;
  highlight: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`rounded-2xl border bg-surface/70 p-4 transition ${
        highlight ? "border-accent/50 shadow-lg shadow-accent/10" : "border-line"
      }`}
    >
      <header className="mb-3 flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tint}`}>{icon}</span>
        <h2 className="flex-1 text-sm font-bold">{title}</h2>
        {highlight && (
          <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-bold text-accent">
            جهازك
          </span>
        )}
      </header>
      {children}
    </section>
  );
}

function Step({ n, icon, children }: { n: number; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-elev text-[10px] font-bold text-fg">
        {icon ?? n}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </li>
  );
}
