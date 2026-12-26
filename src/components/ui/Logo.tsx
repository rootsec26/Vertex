/** Vertex brand mark: a geometric "V" vertex on a glowing emerald tile. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center"
      style={{
        color: "#03130b",
        width: size,
        height: size,
        borderRadius: "30%",
        background:
          "linear-gradient(145deg,#6EE7B7 0%,#10B981 45%,#047857 100%)",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,0.4), inset 0 0 0 1px rgba(255,255,255,0.18), 0 0 24px -4px rgba(16,185,129,0.55), 0 8px 24px -8px rgba(16,185,129,0.4)",
      }}
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none">
        <path
          d="M4 5l8 15 8-15"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="5.2" r="1.7" fill="currentColor" />
      </svg>
    </span>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span
        dir="ltr"
        className="text-lg font-bold tracking-tight text-fg"
        style={{ fontSize: size * 0.62 }}
      >
        Vertex
      </span>
    </span>
  );
}
