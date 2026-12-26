"use client";

import { EyeOff, MessagesSquare, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LogoMark } from "@/components/ui/Logo";
import { useApp } from "@/lib/store";

function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

export function WelcomeScreen() {
  const { ready, authed, login } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (ready && authed) router.replace("/");
  }, [ready, authed, router]);

  const start = () => {
    // Real Google OAuth via Supabase — the browser is redirected to Google and
    // back to this origin with a persisted session (handled in the app store).
    login();
  };

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-bg px-6 py-10">
      <div className="bg-grid absolute inset-0" />
      <div
        className="pointer-events-none absolute -top-40 start-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(16,185,129,0.35), transparent 70%)" }}
      />

      <main className="relative w-full max-w-sm text-center">
        <div className="mx-auto mb-6 w-fit">
          <LogoMark size={76} />
        </div>
        <h1 dir="ltr" className="text-4xl font-bold tracking-tight">
          Vertex
        </h1>
        <p className="mt-3 text-lg font-medium text-fg/90">مساحتك الآمنة للتعلم والتواصل</p>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-7 text-muted">
          مجتمع تعليمي هادئ وخالٍ من المشتتات، بقنوات رسمية ومجموعات صفوف ومنتدى أسئلة.
        </p>

        <button
          onClick={start}
          disabled={!ready}
          className="mt-9 flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-5 py-3.5 text-[15px] font-semibold text-slate-800 shadow-xl shadow-black/20 transition hover:bg-slate-100 active:scale-[0.99] disabled:opacity-60"
        >
          <GoogleG />
          المتابعة باستخدام Google
        </button>

        <ul className="mt-8 grid gap-3 text-start">
          {[
            [EyeOff, "بلا صور شخصية", "أفاتارات هندسية وألوان فقط، لحماية هويتك."],
            [ShieldCheck, "مجتمع موثّق", "مدرّسون ومشرفون بشارات توثيق واضحة."],
            [MessagesSquare, "محادثات بإذنك", "الرسائل الخاصة بكود دعوة أو بطلب تقبله."],
          ].map(([Icon, title, desc]) => {
            const I = Icon as typeof EyeOff;
            return (
              <li
                key={title as string}
                className="flex items-start gap-3 rounded-2xl border border-line bg-surface/70 p-3.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <I size={18} />
                </span>
                <span>
                  <span className="block text-sm font-bold">{title as string}</span>
                  <span className="block text-xs leading-5 text-muted">{desc as string}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <p className="mt-8 text-[11px] leading-5 text-muted">
          بالمتابعة، أنت توافق على شروط الاستخدام وسياسة الخصوصية.
        </p>
      </main>
    </div>
  );
}
