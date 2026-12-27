"use client";

import { AtSign, Check, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge, StatusChip, XpBadge } from "@/components/ui/Badges";
import { Sheet } from "@/components/ui/Sheet";
import {
  AVATAR_GRADIENTS,
  BIO_MAX,
  GLYPHS,
  GLYPH_KEYS,
  STATUS_KEYS,
} from "@/lib/constants";
import { useApp } from "@/lib/store";
import type { AvatarPreset, StatusKey } from "@/lib/types";
import { initialOf } from "@/lib/utils";

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

/** Same normalization the platform trigger applies: lowercase + trim. */
function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 30);
}

const USERNAME_ERRORS: Record<string, string> = {
  invalid_username: "اسم المستخدم لازم يكون 3–30 حرف إنجليزي أو رقم أو _ فقط",
  reserved_username: "الاسم ده محجوز — اختار اسم تاني",
  username_taken: "اسم المستخدم ده مأخوذ بالفعل",
  username_too_different: "الاسم الجديد مختلف أوي عن اسمك الحالي",
  username_change_limit_reached: "لقد استنفدت الحد الأقصى لتغيير اسم المستخدم (5 مرات)",
  unauthorized: "انتهت الجلسة — سجّل دخولك تاني",
  unknown: "تعذر حفظ اسم المستخدم، حاول مرة أخرى",
};

export function MyProfileSheet() {
  const { me, closeSheet, updateMyProfile, profileMissing, isUsernameAvailable, setUsername, getUserXp } =
    useApp();
  const meXp = getUserXp(me.id)?.xp ?? 0;
  const [bio, setBio] = useState(me.bio);
  const [status, setStatus] = useState<StatusKey | null>(me.status);
  const [avatar, setAvatar] = useState<AvatarPreset>(me.avatar);

  // @username — real profiles.username via set_my_username / is_username_available.
  const [uname, setUname] = useState(() =>
    USERNAME_RE.test(me.username) ? me.username : "",
  );
  const [availResult, setAvailResult] = useState<{
    name: string;
    ok: boolean | null;
  } | null>(null);
  const [unameError, setUnameError] = useState<string | null>(null);
  const [unameSaving, setUnameSaving] = useState(false);

  const cleanUname = useMemo(() => sanitizeUsername(uname), [uname]);
  const unameValid = USERNAME_RE.test(cleanUname);
  const unameUnchanged = cleanUname === me.username;

  // 7-day cooldown between handle changes (server-enforced; shown as a hint).
  // `now` is captured once after mount to keep render pure.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    queueMicrotask(() => setNow(Date.now()));
  }, []);
  const cooldownDays = useMemo(() => {
    if (!me.usernameChangedAt || now === null) return 0;
    const end = new Date(me.usernameChangedAt).getTime() + 7 * 86400_000;
    return Math.max(0, Math.ceil((end - now) / 86400_000));
  }, [me.usernameChangedAt, now]);

  // Debounced live availability check — result is keyed by the queried name
  // so stale responses never flash the wrong status.
  useEffect(() => {
    if (!unameValid || unameUnchanged) return;
    let alive = true;
    const t = setTimeout(() => {
      void isUsernameAvailable(cleanUname).then((ok) => {
        if (alive) setAvailResult({ name: cleanUname, ok });
      });
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [cleanUname, unameValid, unameUnchanged, isUsernameAvailable]);

  const avail =
    !unameValid || unameUnchanged
      ? "idle"
      : availResult?.name === cleanUname
        ? availResult.ok === null
          ? "unknown"
          : availResult.ok
            ? "yes"
            : "no"
        : "checking";

  const needsUsername = profileMissing || !USERNAME_RE.test(me.username);

  const saveUsername = async () => {
    if (!unameValid || unameUnchanged || unameSaving) return;
    setUnameSaving(true);
    setUnameError(null);
    const res = await setUsername(cleanUname);
    setUnameSaving(false);
    if (res.ok) {
      setUname(cleanUname);
    } else if (res.error === "username_cooldown") {
      setUnameError(
        `لازم تستنى ${res.daysRemaining ?? "بعض"} أيام قبل ما تغيّر اسم المستخدم`,
      );
    } else {
      setUnameError(USERNAME_ERRORS[res.error ?? "unknown"] ?? USERNAME_ERRORS.unknown);
    }
  };

  const save = () => {
    updateMyProfile({ bio: bio.trim(), status, avatar });
    closeSheet();
  };

  return (
    <Sheet
      title="ملفي الشخصي"
      onClose={closeSheet}
      footer={
        <button
          onClick={save}
          className="w-full rounded-xl bg-accent py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-strong"
        >
          حفظ التغييرات
        </button>
      }
    >
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-elev/40 p-4">
        <Avatar avatar={avatar} name={me.name} size={68} />
        <div className="min-w-0">
          <div className="truncate text-base font-bold">{me.name}</div>
          <div dir="ltr" className="text-start text-xs text-muted">
            @{me.username}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-line px-2 py-0.5 text-[11px]">{me.grade}</span>
            <RoleBadge role={me.role} />
            <XpBadge xp={meXp} />
            {meXp > 0 && (
              <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                {meXp.toLocaleString("ar-EG")} XP
              </span>
            )}
          </div>
          {status && (
            <div className="mt-2">
              <StatusChip status={status} />
            </div>
          )}
        </div>
      </div>
      <p className="mt-2 text-[11px] text-muted">
        الاسم والصف يديرهم فريق Vertex للحفاظ على الثقة. لا يمكن رفع صور شخصية.
      </p>

      {needsUsername && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3">
          <AtSign size={17} className="mt-0.5 shrink-0 text-accent" />
          <p className="text-[13px] font-medium leading-6 text-fg">
            اختر <span dir="ltr" className="font-bold">@username</span> بتاعك —
            بيظهر لزمايلك في الشات والمنشنات وطلبات المراسلة.
          </p>
        </div>
      )}

      <Field
        label="اسم المستخدم"
        aside={
          cooldownDays > 0 ? (
            <span className="text-amber-500">تغيير متاح بعد {cooldownDays.toLocaleString("ar-EG")} يوم</span>
          ) : undefined
        }
      >
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1" dir="ltr">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted">
              @
            </span>
            <input
              value={uname}
              onChange={(e) => {
                setUname(e.target.value);
                setUnameError(null);
              }}
              placeholder="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={31}
              disabled={cooldownDays > 0 || (me.usernameChangesCount ?? 0) >= 5}
              className="w-full rounded-xl border border-line bg-elev/60 py-3 pl-8 pr-3.5 text-start font-mono text-sm outline-none placeholder:text-muted focus:border-accent/60 disabled:opacity-50"
            />
          </div>
          <button
            onClick={() => void saveUsername()}
            disabled={
              !unameValid ||
              unameUnchanged ||
              unameSaving ||
              cooldownDays > 0 ||
              (me.usernameChangesCount ?? 0) >= 5 ||
              avail === "no"
            }
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 py-3 text-xs font-bold text-on-accent transition hover:bg-accent-strong disabled:opacity-40"
          >
            {unameSaving && <Loader2 size={13} className="animate-spin" />}
            حفظ
          </button>
        </div>
        <div className="mt-1.5 flex min-h-4 items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-emerald-300">
            المتبقي لك: {Math.max(0, 5 - (me.usernameChangesCount ?? 0))} من 5 تغييرات
          </span>
          {(me.usernameChangesCount ?? 0) >= 5 && (
            <span className="font-semibold text-rose-400">
              لقد استخدمت جميع محاولات تغيير اسم المستخدم (5/5) — لا يمكن تغييره مجدداً.
            </span>
          )}
          {avail === "checking" && <span className="text-muted">جاري التحقق…</span>}
          {avail === "yes" && (
            <span className="font-semibold text-ok">الاسم متاح ✅</span>
          )}
          {avail === "no" && (
            <span className="font-semibold text-rose-400">
              الاسم ده مأخوذ أو غير صالح
            </span>
          )}
          {unameValid && unameUnchanged && avail === "idle" && (
            <span className="text-muted">ده اسمك الحالي</span>
          )}
          {!unameValid && uname.length > 0 && (
            <span className="text-muted">حروف إنجليزية وأرقام و_ فقط (3–30)</span>
          )}
          {unameError && <span className="font-semibold text-rose-400">{unameError}</span>}
        </div>
      </Field>

      <Field label="الأفاتار — اللون">
        <div className="grid grid-cols-8 gap-2">
          {AVATAR_GRADIENTS.map((g, i) => (
            <button
              key={g}
              onClick={() => setAvatar({ ...avatar, gradient: i })}
              aria-label={`لون ${i + 1}`}
              className={`relative aspect-square rounded-[32%] transition ${
                avatar.gradient === i ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : "hover:scale-105"
              }`}
              style={{ background: g }}
            >
              {avatar.gradient === i && <Check size={16} className="absolute inset-0 m-auto text-white" />}
            </button>
          ))}
        </div>
      </Field>

      <Field label="الأفاتار — الرمز">
        <div className="grid grid-cols-5 gap-2">
          {GLYPH_KEYS.map((k) => {
            const Icon = k === "initial" ? null : GLYPHS[k];
            const active = avatar.glyph === k;
            return (
              <button
                key={k}
                onClick={() => setAvatar({ ...avatar, glyph: k })}
                aria-label={k}
                className={`flex h-12 items-center justify-center rounded-xl border transition ${
                  active
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-line bg-elev/40 text-muted hover:text-fg"
                }`}
              >
                {Icon ? <Icon size={20} /> : <span className="text-lg font-bold">{initialOf(me.name)}</span>}
              </button>
            );
          })}
        </div>
      </Field>

      <Field label="الحالة">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setStatus(null)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              status === null ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:text-fg"
            }`}
          >
            بدون حالة
          </button>
          {STATUS_KEYS.map((k) => (
            <button
              key={k}
              onClick={() => setStatus(k)}
              className={`rounded-full transition ${
                status === k ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : "opacity-75 hover:opacity-100"
              }`}
            >
              <StatusChip status={k} />
            </button>
          ))}
        </div>
      </Field>

      <Field
        label="النبذة"
        aside={
          <span className={bio.length >= BIO_MAX ? "text-amber-500" : "text-muted"}>
            {bio.length.toLocaleString("ar-EG")}/{BIO_MAX.toLocaleString("ar-EG")}
          </span>
        }
      >
        <textarea
          value={bio}
          maxLength={BIO_MAX}
          onChange={(e) => setBio(e.target.value.replace(/\n/g, " "))}
          rows={3}
          placeholder="اكتب نبذة قصيرة عنك (نص فقط)…"
          className="w-full resize-none rounded-xl border border-line bg-elev/60 px-3.5 py-3 text-sm leading-6 outline-none placeholder:text-muted focus:border-accent/60"
        />
      </Field>
    </Sheet>
  );
}

function Field({
  label,
  aside,
  children,
}: {
  label: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between text-xs font-bold">
        <span>{label}</span>
        {aside && <span className="text-[11px] font-medium">{aside}</span>}
      </div>
      {children}
    </div>
  );
}
