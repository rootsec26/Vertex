import { BadgeCheck, CheckCircle2, Crown, Sparkles, Star } from "lucide-react";
import { ROLE_META, STATUS_META, SUBJECT_META } from "@/lib/constants";
import type { Role, StatusKey, SubjectKey } from "@/lib/types";

export function VerifiedMark({ size = 15 }: { size?: number }) {
  return (
    <BadgeCheck
      size={size}
      className="shrink-0 text-ok"
      aria-label="حساب موثّق"
    />
  );
}

export function RoleBadge({ role }: { role: Role }) {
  const meta = ROLE_META[role];
  if (role === "student") return null;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

export function StatusChip({ status }: { status: StatusKey }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

export function SubjectTag({ subject }: { subject: SubjectKey }) {
  const meta = SUBJECT_META[subject];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-none ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

export function SolvedBadge({ label = "تم الحل" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-ok/30 bg-ok/12 px-2 py-0.5 text-[11px] font-bold leading-none text-ok">
      <CheckCircle2 size={12} />✅ {label}
    </span>
  );
}

export function XpBadge({ xp }: { xp: number }) {
  if (xp >= 500) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/60 bg-emerald-400/20 px-2 py-0.5 text-[11px] font-bold leading-none text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.35)]">
        <Crown size={12} />
        بطل الدفعة
      </span>
    );
  }
  if (xp >= 200) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/45 bg-emerald-400/15 px-2 py-0.5 text-[11px] font-semibold leading-none text-emerald-200">
        <Star size={12} className="fill-current" />
        نجم الجروب
      </span>
    );
  }
  if (xp >= 50) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium leading-none text-emerald-300/90">
        <Sparkles size={12} />
        مساعد نشط
      </span>
    );
  }
  return null;
}

export function UnreadBadge({ count, muted }: { count: number; muted?: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none ${
        muted ? "bg-elev text-muted" : "bg-accent text-on-accent"
      }`}
    >
      {count > 99 ? "٩٩+" : count.toLocaleString("ar-EG")}
    </span>
  );
}
