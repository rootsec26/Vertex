import { BadgeCheck, CheckCircle2 } from "lucide-react";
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
