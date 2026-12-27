"use client";

import {
  BarChart3,
  CornerUpLeft,
  Mic,
  Plus,
  SendHorizontal,
  Smile,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EMOJIS } from "@/lib/constants";
import { useApp } from "@/lib/store";
import type { Message } from "@/lib/types";
import { formatVoiceDuration, pickAudioMime } from "@/lib/voiceNotes";
import { PollCreateDialog } from "./PollCreateDialog";

interface ActiveRecording {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  startedAt: number;
  mimeType: string;
  ext: string;
  timer: ReturnType<typeof setInterval>;
}

/** Composer: emoji + text + voice notes + quick polls. */
export function Composer({
  channelId,
  replyTo,
  onCancelReply,
  onSend,
  placeholder,
  allowPoll = false,
  onTyping,
}: {
  channelId: string;
  replyTo: Message | null;
  onCancelReply: () => void;
  onSend: (text: string) => void;
  placeholder: string;
  /** show the "+" menu with poll creation (community channels only) */
  allowPoll?: boolean;
  /** ephemeral typing broadcast (never persisted) */
  onTyping?: (active: boolean) => void;
}) {
  const { getUser, sendVoiceNote, notify } = useApp();
  const [text, setText] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const recRef = useRef<ActiveRecording | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const replyAuthor = replyTo ? getUser(replyTo.authorId) : undefined;

  useEffect(() => {
    if (replyTo) ref.current?.focus();
  }, [replyTo]);

  useEffect(() => () => onTyping?.(false), [onTyping]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text]);

  // Stop any in-flight recording if the composer unmounts.
  useEffect(
    () => () => {
      const r = recRef.current;
      if (r) {
        clearInterval(r.timer);
        try {
          r.recorder.onstop = null;
          r.recorder.stop();
        } catch {
          /* already stopped */
        }
        r.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );

  const send = () => {
    const t = text.trim();
    if (!t) return;
    onTyping?.(false);
    onSend(t);
    setText("");
    setEmojiOpen(false);
  };

  const startRecording = async () => {
    if (recording) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      notify("المتصفح لا يدعم تسجيل الصوت");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const { mimeType, ext } = pickAudioMime();
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      const rec: ActiveRecording = {
        recorder,
        stream,
        chunks: [],
        startedAt: Date.now(),
        mimeType: recorder.mimeType || mimeType,
        ext,
        timer: setInterval(() => setRecSec(Math.floor((Date.now() - rec.startedAt) / 1000)), 500),
      };
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) rec.chunks.push(e.data);
      };
      recRef.current = rec;
      recorder.start(250);
      setRecSec(0);
      setRecording(true);
      setEmojiOpen(false);
      setPlusOpen(false);
    } catch {
      notify("تعذر الوصول للميكروفون — راجع صلاحيات المتصفح");
    }
  };

  const finishRecording = (sendIt: boolean) => {
    const rec = recRef.current;
    if (!rec) return;
    recRef.current = null;
    setRecording(false);
    const durationSec = Math.max(1, (Date.now() - rec.startedAt) / 1000);
    rec.recorder.onstop = () => {
      clearInterval(rec.timer);
      rec.stream.getTracks().forEach((t) => t.stop());
      if (!sendIt) return;
      const blob = new Blob(rec.chunks, { type: rec.mimeType || "audio/webm" });
      if (blob.size < 400) {
        notify("التسجيل قصير جداً");
        return;
      }
      sendVoiceNote(channelId, {
        blob,
        mimeType: rec.mimeType || "audio/webm",
        ext: rec.ext,
        durationSec,
      });
    };
    try {
      rec.recorder.stop();
    } catch {
      rec.recorder.onstop?.(new Event("stop") as never);
    }
  };

  if (recording) {
    return (
      <div className="glass shrink-0 border-t border-line px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 md:px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-elev/60 px-3 py-2.5">
          <span className="relative flex h-3 w-3 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-60" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500" />
          </span>
          <span className="text-sm font-bold tabular-nums text-fg">
            {formatVoiceDuration(recSec)}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs text-muted">
            جاري التسجيل… ارفع الصوت بوضوح
          </span>
          <button
            onClick={() => finishRecording(false)}
            aria-label="إلغاء التسجيل"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-rose-400 transition hover:bg-rose-500/10"
          >
            <Trash2 size={18} />
          </button>
          <button
            onClick={() => finishRecording(true)}
            aria-label="إرسال الرسالة الصوتية"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-md shadow-accent/25 transition hover:bg-accent-strong active:scale-95"
          >
            <SendHorizontal size={17} className="-scale-x-100" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="glass shrink-0 border-t border-line px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 md:px-4">
      {replyTo && replyAuthor && (
        <div className="animate-fade flex items-center gap-3 border-b border-line px-4 py-2">
          <CornerUpLeft size={17} className="shrink-0 text-accent" />
          <div className="min-w-0 flex-1 border-s-[3px] border-accent ps-2.5">
            <div className="text-xs font-bold text-accent">رد على {replyAuthor.name}</div>
            <div className="truncate text-xs text-muted">
              {replyTo.attachment
                ? `📄 ${replyTo.attachment.name}`
                : replyTo.voice
                  ? "🎤 رسالة صوتية"
                  : replyTo.text}
            </div>
          </div>
          <button
            onClick={onCancelReply}
            aria-label="إلغاء الرد"
            className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-elev hover:text-fg"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {emojiOpen && (
        <div className="animate-fade grid grid-cols-8 gap-1 border-b border-line px-3 py-2.5 md:grid-cols-12">
          {EMOJIS.map((e) => (
            <button
              key={e}
              onClick={() => {
                setText((t) => t + e);
                ref.current?.focus();
              }}
              className="rounded-lg py-1.5 text-xl transition hover:bg-elev"
            >
              {e}
            </button>
          ))}
        </div>
      )}

      {plusOpen && allowPoll && (
        <div className="animate-fade absolute bottom-full z-30 mb-2 start-4 w-52 overflow-hidden rounded-2xl border border-line bg-elev/95 shadow-2xl backdrop-blur-xl">
          <button
            onClick={() => {
              setPlusOpen(false);
              setPollOpen(true);
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2.5 text-start text-[13px] font-medium text-fg transition hover:bg-surface"
          >
            <BarChart3 size={15} className="text-accent" />
            استطلاع رأي
          </button>
        </div>
      )}

      <div className="relative flex items-end gap-1.5 rounded-2xl border border-line bg-elev/60 px-2 py-1.5 transition focus-within:border-accent/50 focus-within:ring-1 focus-within:ring-accent/25">
        {allowPoll && (
          <button
            onClick={() => setPlusOpen((v) => !v)}
            aria-label="إضافات"
            aria-expanded={plusOpen}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
              plusOpen ? "bg-accent/15 text-accent" : "text-muted hover:bg-white/[0.05] hover:text-fg"
            }`}
          >
            <Plus size={20} />
          </button>
        )}
        <button
          onClick={() => setEmojiOpen((v) => !v)}
          aria-label="الإيموجي"
          aria-pressed={emojiOpen}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
            emojiOpen ? "bg-accent/15 text-accent" : "text-muted hover:bg-white/[0.05] hover:text-fg"
          }`}
        >
          <Smile size={20} />
        </button>
        <textarea
          ref={ref}
          value={text}
          rows={1}
          onChange={(e) => {
            setText(e.target.value);
            onTyping?.(e.target.value.trim().length > 0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={placeholder}
          className="max-h-32 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-[14.5px] leading-6 outline-none placeholder:text-muted"
        />
        {text.trim() ? (
          <button
            onClick={send}
            aria-label="إرسال"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-md shadow-accent/25 transition-all duration-150 hover:bg-accent-strong active:scale-95"
          >
            <SendHorizontal size={18} className="-scale-x-100" />
          </button>
        ) : (
          <button
            onClick={() => void startRecording()}
            aria-label="رسالة صوتية"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-accent/10 hover:text-accent"
          >
            <Mic size={19} />
          </button>
        )}
      </div>
      <p className="px-2 pb-0.5 pt-1.5 text-center text-[10.5px] text-muted/80">
        نص وصوت واستطلاعات · لا صور ولا بيانات شخصية. مساحة آمنة للتعلم
      </p>

      {pollOpen && (
        <PollCreateDialog channelId={channelId} onClose={() => setPollOpen(false)} />
      )}
    </div>
  );
}
