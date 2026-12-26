import { ArrowLeft, Hash, LockKeyhole, Megaphone } from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";

/** Desktop empty state (on mobile the inbox itself is the home screen). */
export default function HomePage() {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden p-8 text-center">
      <div className="bg-grid absolute inset-0" />
      <div
        className="pointer-events-none absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-accent/[0.07] blur-3xl"
        style={{ animation: "glow-pulse 4s ease-in-out infinite" }}
      />
      <div className="relative">
        <div className="mx-auto mb-5 w-fit">
          <LogoMark size={64} />
        </div>
        <h1 className="text-xl font-bold">اختر محادثة للبدء</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-7 text-muted">
          اختر قناة أو مجموعة أو منتدى من القائمة. كل شيء هنا نصي وآمن وبلا مشتتات.
        </p>

        <div className="mx-auto mt-6 flex max-w-sm flex-col gap-2">
          <Link
            href="/chat/al-nazir"
            className="group flex items-center gap-3 rounded-2xl border border-line bg-surface/70 px-4 py-3 text-start transition-all duration-150 hover:border-accent/40 hover:bg-accent/[0.06]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Hash size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">جروب المنصة</span>
              <span className="block truncate text-xs text-muted">دردشة عامة ومذاكرة جماعية</span>
            </span>
            <ArrowLeft size={16} className="shrink-0 text-muted transition-transform duration-150 group-hover:-translate-x-0.5" />
          </Link>
          <Link
            href="/chat/official-announcements"
            className="group flex items-center gap-3 rounded-2xl border border-line bg-surface/70 px-4 py-3 text-start transition-all duration-150 hover:border-accent/40 hover:bg-accent/[0.06]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Megaphone size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">القنوات الرسمية</span>
              <span className="block truncate text-xs text-muted">إعلانات وملخصات PDF</span>
            </span>
            <ArrowLeft size={16} className="shrink-0 text-muted transition-transform duration-150 group-hover:-translate-x-0.5" />
          </Link>
        </div>

        <p className="mt-6 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted">
          <LockKeyhole size={13} className="text-ok" />
          بلا صور شخصية · هويات محمية
        </p>
      </div>
    </div>
  );
}
