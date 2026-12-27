"use client";

import { CheckCircle2, ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { getSupabase } from "@/lib/supabase";
import { useApp } from "@/lib/store";
import { monitorRecentErrors } from "@/lib/vertexMonitor";

type Category = "bug" | "account" | "feature" | "other";

const CATEGORIES: { key: Category; label: string }[] = [
  { key: "bug", label: "مشكلة / خطأ" },
  { key: "account", label: "مشكلة في الحساب" },
  { key: "feature", label: "اقتراح ميزة" },
  { key: "other", label: "أخرى" },
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** App bug-report / feedback sheet — writes to public.app_reports. */
export function ReportSheet() {
  const { closeSheet, authUser, notify } = useApp();
  const [category, setCategory] = useState<Category>("bug");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pickFile = (f: File | null) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      notify("من فضلك اختر صورة");
      return;
    }
    if (f.size > MAX_IMAGE_BYTES) {
      notify("حجم الصورة أكبر من 5MB");
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const clearFile = () => {
    setFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    const text = message.trim();
    if (text.length < 3) {
      notify("اكتب وصفاً مختصراً للمشكلة أولاً");
      return;
    }
    const uid = authUser?.id;
    if (!uid) {
      notify("يجب تسجيل الدخول أولاً");
      return;
    }
    setBusy(true);
    try {
      const sb = getSupabase();

      // Optional screenshot -> private app-reports bucket under uid/ folder.
      let screenshotPath: string | null = null;
      if (file) {
        const ext = (file.name.split(".").pop() || "png").toLowerCase();
        const path = `${uid}/report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await sb.storage
          .from("app-reports")
          .upload(path, file, { contentType: file.type || "image/png", upsert: false });
        if (!upErr) screenshotPath = path;
        // Upload failure is non-fatal — the report still goes through.
      }

      const context = {
        url: typeof window !== "undefined" ? window.location.href : null,
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : null,
        isOnline: typeof navigator !== "undefined" ? navigator.onLine : null,
        screenSize:
          typeof window !== "undefined"
            ? `${window.screen.width}x${window.screen.height}@${window.devicePixelRatio ?? 1}x`
            : null,
        viewport:
          typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : null,
        recentErrors: monitorRecentErrors(),
      };

      const { error } = await sb.from("app_reports").insert({
        user_id: uid,
        category,
        message: text.slice(0, 4000),
        screenshot_url: screenshotPath,
        context,
      });
      if (error) throw error;
      setDone(true);
    } catch {
      notify("تعذر إرسال البلاغ، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="إبلاغ عن مشكلة" onClose={closeSheet}>
      {done ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 size={44} className="text-ok" />
          <p className="text-sm font-semibold leading-6">
            تم استلام بلاغك بنجاح — شكراً لمساعدتك في تحسين Vertex
          </p>
          <button
            onClick={closeSheet}
            className="mt-2 rounded-xl bg-accent px-6 py-2.5 text-sm font-semibold text-on-accent transition hover:bg-accent-strong"
          >
            إغلاق
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="mb-2 text-xs font-bold text-muted">نوع البلاغ</div>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setCategory(c.key)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                    category === c.key
                      ? "border-accent/50 bg-accent/12 text-accent"
                      : "border-line bg-elev/40 text-muted hover:text-fg"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-bold text-muted">وصف المشكلة</div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              maxLength={4000}
              placeholder="اشرح المشكلة بالتفصيل: ماذا كنت تفعل؟ ماذا حدث؟ ماذا كان المتوقع؟"
              className="w-full resize-none rounded-2xl border border-line bg-elev/40 p-3.5 text-sm outline-none transition placeholder:text-muted focus:border-accent/40 focus:bg-elev"
            />
          </div>

          <div>
            <div className="mb-2 text-xs font-bold text-muted">صورة توضيحية (اختياري)</div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            />
            {preview ? (
              <div className="relative overflow-hidden rounded-2xl border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="معاينة" className="max-h-56 w-full object-cover" />
                <button
                  onClick={clearFile}
                  aria-label="إزالة الصورة"
                  className="absolute end-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => fileRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-elev/30 py-4 text-sm text-muted transition hover:border-accent/40 hover:text-fg"
              >
                <ImagePlus size={18} />
                إرفاق صورة (حتى 5MB)
              </button>
            )}
          </div>

          <button
            onClick={() => void submit()}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-bold text-on-accent transition hover:bg-accent-strong disabled:opacity-50"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {busy ? "جارٍ الإرسال..." : "إرسال البلاغ"}
          </button>
          <p className="text-center text-[11px] leading-4 text-muted">
            بنرفق رابط الصفحة وحالة الاتصال وأحدث الأخطاء تلقائياً لمساعدة فريق الدعم.
          </p>
        </div>
      )}
    </Sheet>
  );
}
