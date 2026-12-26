import {
  Atom,
  BookOpen,
  Brain,
  Compass,
  Flame,
  Hexagon,
  Rocket,
  Sigma,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { GlyphKey, Role, StatusKey, SubjectKey } from "./types";

export const AVATAR_GRADIENTS = [
  "linear-gradient(135deg,#6366F1,#8B5CF6)",
  "linear-gradient(135deg,#38BDF8,#2563EB)",
  "linear-gradient(135deg,#34D399,#0D9488)",
  "linear-gradient(135deg,#FBBF24,#EA580C)",
  "linear-gradient(135deg,#FB7185,#DB2777)",
  "linear-gradient(135deg,#E879F9,#7C3AED)",
  "linear-gradient(135deg,#94A3B8,#475569)",
  "linear-gradient(135deg,#A3E635,#16A34A)",
];

export const GLYPHS: Record<Exclude<GlyphKey, "initial">, LucideIcon> = {
  atom: Atom,
  book: BookOpen,
  sigma: Sigma,
  rocket: Rocket,
  brain: Brain,
  flame: Flame,
  compass: Compass,
  hexagon: Hexagon,
  zap: Zap,
};

export const GLYPH_KEYS: GlyphKey[] = [
  "initial",
  "atom",
  "book",
  "sigma",
  "rocket",
  "brain",
  "flame",
  "compass",
  "hexagon",
  "zap",
];

export const ROLE_META: Record<
  Role,
  { label: string; verified: boolean; cls: string }
> = {
  founder: {
    label: "المؤسس",
    verified: true,
    cls: "bg-amber-400/15 text-amber-500 border-amber-400/30",
  },
  teacher: {
    label: "مدرّس",
    verified: true,
    cls: "bg-indigo-500/15 text-indigo-400 border-indigo-400/30",
  },
  moderator: {
    label: "مشرف",
    verified: true,
    cls: "bg-sky-500/15 text-sky-400 border-sky-400/30",
  },
  staff: {
    label: "طاقم العمل",
    verified: false,
    cls: "bg-violet-500/15 text-violet-400 border-violet-400/30",
  },
  top_student: {
    label: "طالب متميز",
    verified: false,
    cls: "bg-pink-500/15 text-pink-400 border-pink-400/30",
  },
  student: { label: "طالب", verified: false, cls: "" },
};

/** Roles allowed to accept answers on any question. */
export const MODERATION_ROLES: Role[] = ["founder", "teacher", "moderator", "staff"];

export const STATUS_META: Record<StatusKey, { label: string; cls: string }> = {
  studying: {
    label: "بذاكر دلوقتي 📚",
    cls: "bg-indigo-500/15 text-indigo-400 border-indigo-400/25",
  },
  available: {
    label: "متاح للأسئلة 💡",
    cls: "bg-emerald-500/15 text-emerald-500 border-emerald-400/25",
  },
  final_review: {
    label: "مراجعة نهائية 🔥",
    cls: "bg-orange-500/15 text-orange-400 border-orange-400/25",
  },
  focus: {
    label: "تركيز تام 🎯",
    cls: "bg-sky-500/15 text-sky-400 border-sky-400/25",
  },
  break: {
    label: "في استراحة ☕",
    cls: "bg-slate-500/15 text-slate-400 border-slate-400/25",
  },
};

export const STATUS_KEYS = Object.keys(STATUS_META) as StatusKey[];

export const SUBJECT_META: Record<SubjectKey, { label: string; cls: string }> = {
  math: { label: "الرياضيات", cls: "bg-blue-500/12 text-blue-400 border-blue-400/25" },
  physics: { label: "الفيزياء", cls: "bg-violet-500/12 text-violet-400 border-violet-400/25" },
  chemistry: { label: "الكيمياء", cls: "bg-teal-500/12 text-teal-400 border-teal-400/25" },
  arabic: { label: "اللغة العربية", cls: "bg-rose-500/12 text-rose-400 border-rose-400/25" },
  english: { label: "اللغة الإنجليزية", cls: "bg-amber-500/12 text-amber-500 border-amber-400/25" },
  biology: { label: "الأحياء", cls: "bg-lime-500/12 text-lime-500 border-lime-400/25" },
};

export const BIO_MAX = 120;

export const EMOJIS = [
  "😀", "😂", "🥹", "😍", "🤔", "😎", "🙏", "👍",
  "👏", "🔥", "💡", "📚", "✅", "🎯", "💪", "❤️",
  "🤝", "🧠", "⚡", "🚀", "☕", "🌙", "😴", "🎉",
];
