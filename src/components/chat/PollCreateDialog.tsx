"use client";

import { BarChart3, Plus, X } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/store";

const MAX_OPTIONS = 6;

/** Quick poll composer: question + 2..6 options + multiple-choice toggle. */
export function PollCreateDialog({
  channelId,
  onClose,
}: {
  channelId: string;
  onClose: () => void;
}) {
  const { createPoll } = useApp();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [busy, setBusy] = useState(false);

  const setOpt = (i: number, v: string) =>
    setOptions((prev) => prev.map((o, j) => (j === i ? v : o)));
  const addOpt = () =>
    setOptions((prev) => (prev.length < MAX_OPTIONS ? [...prev, ""] : prev));
  const removeOpt = (i: number) =>
    setOptions((prev) => (prev.length > 2 ? prev.filter((_, j) => j !== i) : prev));

  const valid =
    question.trim().length >= 3 &&
    options.filter((o) => o.trim()).length >= 2;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const ok = await createPoll(channelId, {
      question,
      options,
      allowMultiple,
    });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      title="استطلاع رأي"
      onClose={onClose}
      footer={
        <button
          onClick={() => void submit()}
          disabled={!valid || busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-sm font-bold text-on-accent shadow-md shadow-accent/25 transition hover:bg-accent-strong disabled:opacity-40"
        >
          <BarChart3 size={16} />
          {busy ? "جاري النشر…" : "نشر الاستطلاع"}
        </button>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        <div>
          <label className="mb-1.5 block text-xs font-bold text-muted">السؤال</label>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder="مثال: إيه أحسن وقت للمذاكرة؟"
            className="w-full rounded-xl border border-line bg-elev/60 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-muted/70 focus:border-accent/50 focus:ring-1 focus:ring-accent/25"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-muted">
            الخيارات ({options.filter((o) => o.trim()).length}/{MAX_OPTIONS})
          </label>
          <div className="flex flex-col gap-2">
            {options.map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={opt}
                  onChange={(e) => setOpt(i, e.target.value)}
                  maxLength={120}
                  placeholder={`الخيار ${i + 1}`}
                  className="min-w-0 flex-1 rounded-xl border border-line bg-elev/60 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-muted/70 focus:border-accent/50 focus:ring-1 focus:ring-accent/25"
                />
                {options.length > 2 && (
                  <button
                    onClick={() => removeOpt(i)}
                    aria-label="حذف الخيار"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {options.length < MAX_OPTIONS && (
            <button
              onClick={addOpt}
              className="mt-2 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold text-accent transition hover:bg-accent/10"
            >
              <Plus size={14} />
              إضافة خيار
            </button>
          )}
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-elev/50 px-3.5 py-3">
          <span className="text-sm font-semibold">السماح بتصويت متعدد</span>
          <button
            type="button"
            role="switch"
            aria-checked={allowMultiple}
            onClick={() => setAllowMultiple((v) => !v)}
            className={`relative h-6 w-11 rounded-full transition ${
              allowMultiple ? "bg-accent" : "bg-elev"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                allowMultiple ? "start-[22px]" : "start-0.5"
              }`}
            />
          </button>
        </label>
      </div>
    </Sheet>
  );
}
