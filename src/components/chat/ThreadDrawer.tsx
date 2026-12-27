"use client";

import { MessageSquareText, SendHorizonal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/store";
import type { Message, User } from "@/lib/types";
import { Avatar } from "@/components/ui/Avatar";
import { Composer } from "./Composer";

export function ThreadDrawer({
  channelId,
  rootId,
  onClose,
}: {
  channelId: string;
  rootId: string;
  onClose: () => void;
}) {
  const { messageThreads, getUser, sendMessage, openMessageThread } = useApp();
  const root = messageThreads[rootId]?.find((m) => m.id === rootId);
  const replies = (messageThreads[rootId] ?? []).filter((m) => m.id !== rootId);
  const loaded = useRef(false);
  useEffect(() => {
    if (!loaded.current) {
      loaded.current = true;
      void openMessageThread(rootId);
    }
  }, [openMessageThread, rootId]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px] sm:inset-y-0 sm:left-auto sm:right-0 sm:w-[440px]">
      <aside className="flex h-full w-full flex-col border-s border-line bg-elev shadow-2xl sm:w-[440px]">
        <header className="flex items-center gap-3 border-b border-line px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
            <MessageSquareText size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-fg">محادثة Thread</h2>
            <p className="truncate text-[11px] text-muted">الردود لا تظهر في الشات الرئيسي</p>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-fg"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {root && <ThreadMsg message={root} getUser={getUser} />}
          <div className="border-t border-line pt-3">
            <p className="mb-2 text-[11px] font-bold text-muted">
              {replies.length} {replies.length === 1 ? "رد" : "ردود"}
            </p>
            {replies.map((m) => (
              <ThreadMsg key={m.id} message={m} getUser={getUser} />
            ))}
          </div>
        </div>

        <div className="border-t border-line p-3">
          <Composer
            channelId={channelId}
            replyTo={null}
            onCancelReply={() => {}}
            placeholder="اكتب ردك داخل الـ Thread…"
            allowPoll={false}
            onSend={(text) => sendMessage(channelId, text, undefined, rootId)}
          />
        </div>
      </aside>
    </div>
  );
}

function ThreadMsg({
  message,
  getUser,
}: {
  message: Message;
  getUser: (id: string) => User | undefined;
}) {
  const author = getUser(message.authorId);
  if (!author) return null;
  return (
    <div className="flex gap-2.5">
      <Avatar avatar={author.avatar} name={author.name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-[13px] font-bold text-accent">{author.name}</span>
          <span className="text-[10.5px] text-muted">{message.time}</span>
        </div>
        <p className="whitespace-pre-wrap break-words text-[14px] leading-7 text-fg">
          {message.text || "🎤 رسالة صوتية"}
        </p>
      </div>
    </div>
  );
}
