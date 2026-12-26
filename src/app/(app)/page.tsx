import { ArrowLeft, Megaphone, MessagesSquare } from "lucide-react";
import Link from "next/link";

/** Desktop dashboard hero (on mobile the inbox itself is the home screen). */
export default function HomePage() {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Futuristic artwork — anchored to the visual left, dissolving into the obsidian bg */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "url('/Vertex_%20Futuristic%20Arabic%20AI%20Dashboard.png')",
          backgroundSize: "cover",
          backgroundPosition: "left center",
          opacity: 0.6,
        }}
      />
      <div
        aria-hidden
        className="bg-emerald-glow pointer-events-none absolute inset-0"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(to right, rgba(5,7,6,0.1) 0%, rgba(5,7,6,0.55) 40%, #050706 82%)",
        }}
      />
      <div aria-hidden className="bg-grid pointer-events-none absolute inset-0 opacity-60" />

      {/* Content — hugs the inline-start (right in RTL) */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-center px-6 py-10 md:px-10 lg:px-16">
        <div className="w-full max-w-xl">
          <p
            dir="ltr"
            className="mt-5 text-[11px] font-semibold tracking-[0.35em] text-muted"
          >
            INNOVATION • CONNECTION • BEYOND
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-snug md:text-[2.6rem] md:leading-[1.25]">
            مرحباً بك في{" "}
            <span dir="ltr" className="text-emerald-400">
              Vertex
            </span>
          </h1>
          <p className="mt-3 max-w-md text-sm leading-7 text-muted md:text-[15px]">
            منصة احترافية تجمع بين الذكاء الاصطناعي والتواصل المتقدم.
          </p>

          <div className="mt-8 grid max-w-lg grid-cols-2 gap-3">
            <Link
              href="/chat/community"
              className="group rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.05] p-4 backdrop-blur-xl transition-all duration-200 hover:border-emerald-500/35 hover:bg-emerald-500/[0.09]"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
                <MessagesSquare size={18} />
              </span>
              <span className="mt-3 block text-sm font-bold text-fg">جروب المنصة</span>
              <span className="mt-1 block text-[11px] leading-5 text-muted">
                دردشة عامة وإدارة جماعية
              </span>
              <span className="mt-4 flex h-8 w-8 items-center justify-center rounded-full border border-emerald-500/25 text-emerald-300 transition-all duration-200 group-hover:-translate-x-0.5 group-hover:border-emerald-400/50">
                <ArrowLeft size={15} />
              </span>
            </Link>
            <Link
              href="/chat/announcements"
              className="group rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.05] p-4 backdrop-blur-xl transition-all duration-200 hover:border-emerald-500/35 hover:bg-emerald-500/[0.09]"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
                <Megaphone size={18} />
              </span>
              <span className="mt-3 block text-sm font-bold text-fg">القنوات الرئيسية</span>
              <span className="mt-1 block text-[11px] leading-5 text-muted">
                الدخول إلى قنوات المنصة
              </span>
              <span className="mt-4 flex h-8 w-8 items-center justify-center rounded-full border border-emerald-500/25 text-emerald-300 transition-all duration-200 group-hover:-translate-x-0.5 group-hover:border-emerald-400/50">
                <ArrowLeft size={15} />
              </span>
            </Link>
          </div>

          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/[0.07] px-4 py-1.5 text-xs text-emerald-200/90 backdrop-blur-xl">
            <span className="h-2 w-2 rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,1)]" />
            متصل الآن • جاهز لخدمتك
          </div>
        </div>
      </div>
    </div>
  );
}
