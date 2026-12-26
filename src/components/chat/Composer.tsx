"use client";

import { CornerUpLeft, SendHorizontal, Smile, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EMOJIS } from "@/lib/constants";
import { useApp } from "@/lib/store";
import type { Message } from "@/lib/types";

/** Text-only composer: emoji + send. No image / file upload by design. */
export function Composer({
  replyTo,
  onCancelReply,
  onSend,
  placeholder,
}: {
  replyTo: Message | null;
  onCancelReply: () => void;
  onSend: (text: string) => void;
  placeholder: string;
}) {
  const { getUser } = useApp();
  const [text, setText] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const replyAuthor = replyTo ? getUser(replyTo.authorId) : undefined;

  useEffect(() => {
    if (replyTo) ref.current?.focus();
  }, [replyTo]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text]);

  const send = () => {
    const t = text.trim();
    if (!t) return;
    onSend(t);
    setText("");
    setEmojiOpen(false);
  };

  return (
    <div className="glass shrink-0 border-t border-line px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 md:px-4">
      {replyTo && replyAuthor && (
        <div className="animate-fade flex items-center gap-3 border-b border-line px-4 py-2">
          <CornerUpLeft size={17} className="shrink-0 text-accent" />
          <div className="min-w-0 flex-1 border-s-[3px] border-accent ps-2.5">
            <div className="text-xs font-bold text-accent">رد على {replyAuthor.name}</div>
            <div className="truncate text-xs text-muted">
              {replyTo.attachment ? `📄 ${replyTo.attachment.name}` : replyTo.text}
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

      <div className="flex items-end gap-1.5 rounded-2xl border border-line bg-elev/60 px-2 py-1.5 transition focus-within:border-accent/50 focus-within:ring-1 focus-within:ring-accent/25">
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
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={placeholder}
          className="max-h-32 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-[14.5px] leading-6 outline-none placeholder:text-muted"
        />
        <button
          onClick={send}
          disabled={!text.trim()}
          aria-label="إرسال"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-md shadow-accent/25 transition-all duration-150 hover:bg-accent-strong active:scale-95 disabled:opacity-40 disabled:shadow-none"
        >
          <SendHorizontal size={18} className="-scale-x-100" />
        </button>
      </div>
      <p className="px-2 pb-0.5 pt-1.5 text-center text-[10.5px] text-muted/80">
        نص فقط · لا صور ولا بيانات شخصية. مساحة آمنة للتعلم
      </p>
    </div>
  );
}
