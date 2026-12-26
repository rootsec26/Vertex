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
  "linear-gradient(135deg,#34D399,#059669)",
  "linear-gradient(135deg,#6EE7B7,#10B981)",
  "linear-gradient(135deg,#A7F3D0,#047857)",
  "linear-gradient(135deg,#10B981,#065F46)",
  "linear-gradient(135deg,#99F6E4,#0D9488)",
  "linear-gradient(135deg,#34D399,#166534)",
  "linear-gradient(135deg,#D1FAE5,#059669)",
  "linear-gradient(135deg,#5EEAD4,#0F766E)",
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
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  },
  moderator: {
    label: "مشرف",
    verified: true,
    cls: "bg-sky-500/15 text-sky-400 border-sky-400/30",
  },
  staff: {
    label: "طاقم العمل",
    verified: false,
    cls: "bg-emerald-500/10 text-emerald-200/80 border-emerald-500/25",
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
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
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
  physics: { label: "الفيزياء", cls: "bg-emerald-500/12 text-emerald-300 border-emerald-400/25" },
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
