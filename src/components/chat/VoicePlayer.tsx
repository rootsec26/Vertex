"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatVoiceDuration } from "@/lib/voiceNotes";

const RATES = [1, 1.5, 2] as const;

/** Compact voice-note player: play/pause, scrub bar, duration, 1x/1.5x/2x. */
export function VoicePlayer({
  url,
  duration,
  own,
}: {
  url: string;
  duration: number;
  own?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [total, setTotal] = useState(duration > 0 ? duration : 0);
  const [rateIdx, setRateIdx] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => setCur(a.currentTime);
    const onMeta = () => {
      if (Number.isFinite(a.duration) && a.duration > 0) setTotal(a.duration);
    };
    const onEnd = () => setPlaying(false);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("ended", onEnd);
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("ended", onEnd);
    };
  }, []);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      void a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  const cycleRate = () => {
    const a = audioRef.current;
    const next = RATES[(rateIdx + 1) % RATES.length];
    setRateIdx((rateIdx + 1) % RATES.length);
    if (a) a.playbackRate = next;
  };

  const seekFromEvent = (clientX: number) => {
    const bar = barRef.current;
    const a = audioRef.current;
    if (!bar || !a || !total) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    a.currentTime = ratio * total;
    setCur(a.currentTime);
  };

  const pct = total > 0 ? Math.min(100, (cur / total) * 100) : 0;
  const fg = own ? "text-white" : "text-fg";
  const muted = own ? "text-white/60" : "text-muted";
  const track = own ? "bg-white/25" : "bg-elev";
  const fill = own ? "bg-white" : "bg-accent";

  return (
    <div className="flex min-w-44 items-center gap-2.5 py-0.5" dir="ltr">
      <audio ref={audioRef} src={url} preload="metadata" />
      <button
        onClick={toggle}
        aria-label={playing ? "إيقاف" : "تشغيل"}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
          own ? "bg-white/20 text-white hover:bg-white/30" : "bg-accent/15 text-accent hover:bg-accent/25"
        }`}
      >
        {playing ? <Pause size={16} /> : <Play size={16} className="-translate-x-px" />}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div
          ref={barRef}
          className={`relative h-1.5 w-full cursor-pointer rounded-full ${track}`}
          onPointerDown={(e) => {
            setScrubbing(true);
            seekFromEvent(e.clientX);
          }}
          onPointerMove={(e) => {
            if (scrubbing) seekFromEvent(e.clientX);
          }}
          onPointerUp={() => setScrubbing(false)}
          onPointerCancel={() => setScrubbing(false)}
        >
          <div
            className={`absolute inset-y-0 start-0 rounded-full ${fill} transition-[width] duration-150`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className={`flex items-center justify-between text-[10px] font-semibold ${muted}`}>
          <span>{formatVoiceDuration(playing || cur > 0 ? cur : total)}</span>
          <span>{formatVoiceDuration(total)}</span>
        </div>
      </div>

      <button
        onClick={cycleRate}
        aria-label="سرعة التشغيل"
        className={`shrink-0 rounded-md px-1.5 py-1 text-[10.5px] font-bold tabular-nums transition ${
          own ? "bg-white/15 text-white hover:bg-white/25" : "bg-elev text-muted hover:text-fg"
        }`}
      >
        {RATES[rateIdx]}x
      </button>
      <span className={`sr-only ${fg}`}>voice</span>
    </div>
  );
}
