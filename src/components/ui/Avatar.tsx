import { AVATAR_GRADIENTS, GLYPHS } from "@/lib/constants";
import type { AvatarPreset } from "@/lib/types";
import { initialOf } from "@/lib/utils";

/**
 * Identity-safe avatar. Never renders a photo: only a preset gradient with
 * either the user's initial or a geometric/themed glyph.
 */
export function Avatar({
  avatar,
  name,
  size = 40,
  className = "",
}: {
  avatar: AvatarPreset;
  name: string;
  size?: number;
  className?: string;
}) {
  const Glyph = avatar.glyph === "initial" ? null : GLYPHS[avatar.glyph];
  return (
    <span
      aria-hidden
      className={`relative inline-flex shrink-0 items-center justify-center text-white shadow-sm ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: "32%",
        background: AVATAR_GRADIENTS[avatar.gradient % AVATAR_GRADIENTS.length],
        boxShadow:
          "inset 0 0 0 1.5px rgba(255,255,255,0.22), 0 0 0 1.5px var(--line)",
      }}
    >
      {Glyph ? (
        <Glyph size={Math.round(size * 0.5)} strokeWidth={2} />
      ) : (
        <span
          className="font-bold leading-none"
          style={{ fontSize: Math.round(size * 0.44) }}
        >
          {initialOf(name)}
        </span>
      )}
    </span>
  );
}
