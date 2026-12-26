"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/store";

export function AskQuestionSheet({
  forumId,
  onClose,
  onCreated,
}: {
  forumId: string;
  onClose: () => void;
  onCreated: (id: string, forumId: string) => void;
}) {
  const { addQuestion, forums } = useApp();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [forum, setForum] = useState(forumId === "all" ? (forums[0]?.id ?? "") : forumId);
  const [busy, setBusy] = useState(false);

  const valid = title.trim().length >= 8 && !!forum && !busy;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    const id = await addQuestion({
      title: title.trim(),
      body: body.trim(),
      forumId: forum,
    });
    setBusy(false);
    if (id) onCreated(id, forum);
  };

  const inputCls =
    "w-full rounded-xl border border-line bg-elev/60 px-3.5 py-3 text-sm outline-none placeholder:text-muted focus:border-accent/60";

  return (
    <Sheet
      title="سؤال جديد"
      onClose={onClose}
      footer={
        <button
          onClick={() => void submit()}
          disabled={!valid}
          className="w-full rounded-xl bg-accent py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-strong disabled:opacity-40"
        >
          {busy ? "جاري النشر…" : "نشر السؤال"}
        </button>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-bold">عنوان السؤال</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="اكتب سؤالك باختصار ووضوح"
            maxLength={140}
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-bold">التفاصيل</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            placeholder="اشرح ما جرّبته وما الذي لم تفهمه…"
            className={`${inputCls} resize-none leading-6`}
          />
        </div>
        {forums.length > 1 && (
          <div>
            <label className="mb-1.5 block text-xs font-bold">المنتدى</label>
            <select
              value={forum}
              onChange={(e) => setForum(e.target.value)}
              className={inputCls}
            >
              {forums.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </Sheet>
  );
}
