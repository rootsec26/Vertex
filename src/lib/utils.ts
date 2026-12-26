export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** First meaningful letter of an Arabic name (skips titles such as "أ." / "م."). */
export function initialOf(name: string) {
  const tokens = name.split(/\s+/).filter((t) => t && !t.endsWith("."));
  const first = (tokens[0] ?? name).trim();
  return Array.from(first)[0] ?? "؟";
}

export function formatCount(n: number) {
  return n.toLocaleString("ar-EG");
}

export function nowLabel() {
  return new Date().toLocaleTimeString("ar-EG", {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Compact timestamp for chat messages: time if today, short date otherwise. */
export function messageTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay)
    return d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  if (diffDays === 1) return "أمس";
  return d.toLocaleDateString("ar-EG", { day: "numeric", month: "short" });
}
