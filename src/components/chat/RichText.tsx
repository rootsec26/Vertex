"use client";

import { Fragment } from "react";
import { hashtagParts, normalizeHashtag } from "@/lib/hashtags";
import { useApp } from "@/lib/store";

/** Renders message text with highlighted, clickable @mentions and #hashtags. */
export function RichText({
  text,
  onAccent = false,
  onHashtag,
}: {
  text: string;
  onAccent?: boolean;
  onHashtag?: (tag: string) => void;
}) {
  const { me, getUserByUsername, openProfile } = useApp();
  const parts = text.split(/(@[A-Za-z0-9_]+)/g);

  return (
    <>
      {parts.map((part, partIndex) => {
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
              key={`${partIndex}-mention`}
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

        return (
          <Fragment key={`${partIndex}-text`}>
            {hashtagParts(part).map((seg, i) => {
              if (seg.type !== "hashtag" || !seg.tag) {
                return <span key={`${partIndex}-${i}`}>{seg.value}</span>;
              }
              const tag = normalizeHashtag(seg.tag);
              const cls =
                "mx-0.5 inline-block rounded-md px-1 py-px align-baseline text-[0.95em] font-bold text-emerald-400";
              return onHashtag ? (
                <button
                  key={`${partIndex}-${i}-tag`}
                  type="button"
                  onClick={() => onHashtag(tag)}
                  className={`${cls} transition hover:underline`}
                >
                  {seg.value}
                </button>
              ) : (
                <span key={`${partIndex}-${i}-tag`} className={cls}>
                  {seg.value}
                </span>
              );
            })}
          </Fragment>
        );
      })}
    </>
  );
}
