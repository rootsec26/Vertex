"use client";

import { useApp } from "@/lib/store";

/** Renders message text with highlighted, clickable @mentions. */
export function RichText({ text, onAccent = false }: { text: string; onAccent?: boolean }) {
  const { me, getUserByUsername, openProfile } = useApp();
  const parts = text.split(/(@[A-Za-z0-9_]+)/g);

  return (
    <>
      {parts.map((part, i) => {
        if (part.length > 1 && part.startsWith("@")) {
          const username = part.slice(1);
          const target = getUserByUsername(username);
          const mine = username.toLowerCase() === me.username.toLowerCase();
          const cls = onAccent
            ? "bg-white/20 text-white"
            : mine
              ? "bg-amber-400/20 text-amber-500 ring-1 ring-amber-400/30"
              : "bg-accent/15 text-accent";
          return (
            <button
              key={i}
              type="button"
              dir="ltr"
              onClick={() => target && openProfile(target.id)}
              className={`mx-0.5 inline-block rounded-md px-1.5 py-px align-baseline text-[0.92em] font-semibold ${cls}`}
              style={{ unicodeBidi: "isolate" }}
            >
              {part}
            </button>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}
