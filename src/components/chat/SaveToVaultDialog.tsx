"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/store";
import type { Message } from "@/lib/types";

const SUBJECT_SUGGESTIONS = [
  "فيزياء",
  "كيمياء",
  "أحياء",
  "رياضيات",
  "عربي",
  "إنجليزي",
  "تاريخ",
  "جغرافيا",
  "مراجعة",
];

/** Small moderator dialog for pinning a message into the group Smart Vault. */
export function SaveToVaultDialog({
  channelId,
  message,
  onClose,
}: {
  channelId: string;
  message: Message;
  onClose: () => void;
}) {
  const { saveMessageToVault } = useApp();
  const preview = message.voice
    ? "🎤 رسالة صوتية"
    : message.attachment
      ? `📎 ${message.attachment.name}`
      : message.text;
  const [title, setTitle] = useState(() =>
    preview.replace(/\s+/g, " ").trim().slice(0, 80),
  );
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = title.trim().length > 0;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const ok = await saveMessageToVault(
      channelId,
      message.id,
      title,
      subject,
    );
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      title="تثبيت في بنك الملخصات"
      onClose={onClose}
      footer={
        <button
          onClick={() => void submit()}
          disabled={!valid || busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-sm font-bold text-on-accent shadow-md shadow-accent/25 transition hover:bg-accent-strong disabled:opacity-40"
        >
          <Star size={16} className="fill-current" />
          {busy ? "جاري التثبيت…" : "تثبيت في البنك ⭐"}
        </button>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        <div className="rounded-2xl border border-line bg-elev/50 p-3">
          <p className="line-clamp-3 text-[13px] leading-6 text-muted">{preview}</p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-muted">
            عنوان مختصر <span className="text-rose-400">*</span>
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            autoFocus
            placeholder="مثال: مراجعة قوانين الحركة للمتحان"
            className="w-full rounded-xl border border-line bg-elev/60 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-muted/70 focus:border-accent/50 focus:ring-1 focus:ring-accent/25"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-muted">
            المادة / التصنيف <span className="font-normal text-muted/70">(اختياري)</span>
          </label>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={80}
            list="vault-subject-suggestions"
            placeholder="مثال: فيزياء أو كيمياء"
            className="w-full rounded-xl border border-line bg-elev/60 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-muted/70 focus:border-accent/50 focus:ring-1 focus:ring-accent/25"
          />
          <datalist id="vault-subject-suggestions">
            {SUBJECT_SUGGESTIONS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      </div>
    </Sheet>
  );
}
