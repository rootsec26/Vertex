"use client";

import { Coffee, Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/store";

type Mode = "study" | "break";
type Cycle = "25/5" | "50/10";

const DUR: Record<Cycle, Record<Mode, number>> = {
  "25/5": { study: 25 * 60, break: 5 * 60 },
  "50/10": { study: 50 * 60, break: 10 * 60 },
};

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function chime(freq = 880, dur = 0.35) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.05);
    osc.onended = () => void ctx.close().catch(() => {});
  } catch {
    /* audio unavailable — notification still shows */
  }
}

export function FocusSheet({ onClose }: { onClose: () => void }) {
  const { setFocusDnd, notify } = useApp();
  const [cycle, setCycle] = useState<Cycle>("25/5");
  const [mode, setMode] = useState<Mode>("study");
  const [remaining, setRemaining] = useState(DUR["25/5"].study);
  const [running, setRunning] = useState(false);
  const endsAt = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const duration = DUR[cycle][mode];

  // Tick from wall-clock so background tabs stay accurate.
  useEffect(() => {
    if (!running || endsAt.current == null) return;
    const t = window.setInterval(() => {
      const left = Math.max(0, Math.ceil(((endsAt.current ?? 0) - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        chime(mode === "study" ? 880 : 660);
        if (mode === "study") {
          notify("أحسنت! وقت الراحة ☕");
          setMode("break");
          setRemaining(DUR[cycle].break);
          endsAt.current = Date.now() + DUR[cycle].break * 1000;
          finishedRef.current = false;
        } else {
          notify("انتهت الراحة — جاهز لجولة مذاكرة جديدة؟ 📚");
          setMode("study");
          setRemaining(DUR[cycle].study);
          endsAt.current = null;
          setRunning(false);
        }
      }
    }, 500);
    return () => window.clearInterval(t);
  }, [running, mode, cycle, notify]);

  // DND only while the *study* block is actively counting down.
  useEffect(() => {
    setFocusDnd(running && mode === "study");
    return () => setFocusDnd(false);
  }, [running, mode, setFocusDnd]);

  const start = () => {
    if (remaining <= 0) setRemaining(duration);
    finishedRef.current = false;
    endsAt.current = Date.now() + Math.max(1, remaining) * 1000;
    setRunning(true);
  };
  const pause = () => {
    if (endsAt.current != null) {
      setRemaining(Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000)));
    }
    endsAt.current = null;
    setRunning(false);
  };
  const reset = () => {
    endsAt.current = null;
    finishedRef.current = false;
    setRunning(false);
    setMode("study");
    setRemaining(DUR[cycle].study);
  };
  const switchCycle = (c: Cycle) => {
    setCycle(c);
    setMode("study");
    setRemaining(DUR[c].study);
    endsAt.current = null;
    setRunning(false);
    finishedRef.current = false;
  };

  const pct = duration > 0 ? Math.round((remaining / duration) * 100) : 0;
  const studyActive = running && mode === "study";

  return (
    <Sheet title="غرفة التركيز" onClose={onClose}>
      <div className="flex flex-col items-center pt-2">
        <div className="relative flex h-44 w-44 items-center justify-center">
          <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90">
            <circle cx="60" cy="60" r="52" fill="none" stroke="var(--line)" strokeWidth="8" />
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke={mode === "study" ? "#10B981" : "#38BDF8"}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 52}
              strokeDashoffset={2 * Math.PI * 52 * (1 - pct / 100)}
              className="transition-[stroke-dashoffset] duration-500"
            />
          </svg>
          <div className="text-center">
            <div dir="ltr" className="text-4xl font-black tabular-nums text-fg">
              {fmt(remaining)}
            </div>
            <div className="mt-1 text-xs font-semibold text-muted">
              {mode === "study" ? "مذاكرة" : "راحة"}
            </div>
          </div>
        </div>

        <div className="mt-4 inline-flex rounded-full border border-line bg-elev/50 p-1">
          {(["25/5", "50/10"] as Cycle[]).map((c) => (
            <button
              key={c}
              onClick={() => switchCycle(c)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                cycle === c ? "bg-accent text-on-accent" : "text-muted hover:text-fg"
              }`}
            >
              {c === "25/5" ? "25/5" : "50/10"}
            </button>
          ))}
        </div>

        {studyActive && (
          <div className="mt-3 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            وضع عدم الإزعاج مفعّل 🔕
          </div>
        )}

        <div className="mt-5 flex w-full items-center justify-center gap-3">
          <button
            onClick={reset}
            aria-label="إعادة ضبط"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-elev/60 text-muted transition hover:text-fg"
          >
            <RotateCcw size={18} />
          </button>
          <button
            onClick={running ? pause : start}
            className="flex h-14 items-center gap-2 rounded-full bg-accent px-8 text-sm font-bold text-on-accent shadow-lg shadow-emerald-500/25 transition hover:bg-accent-strong"
          >
            {running ? <Pause size={18} /> : <Play size={18} className="-scale-x-100" />}
            {running ? "إيقاف مؤقت" : "ابدأ"}
          </button>
          <button
            onClick={() => {
              reset();
              setMode("break");
              setRemaining(DUR[cycle].break);
            }}
            aria-label="وضع الراحة"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-elev/60 text-muted transition hover:text-fg"
          >
            <Coffee size={18} />
          </button>
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-center text-[11px] leading-5 text-muted">
          <Timer size={13} className="shrink-0 text-emerald-400" />
          طول المذاكرة هيتم كتم الإشعارات مؤقتاً، وعند الانتهاء هيسمعك تنبيه هادي.
        </p>
      </div>
    </Sheet>
  );
}
