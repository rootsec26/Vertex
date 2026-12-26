/** Vertex brand mark: a geometric "V" vertex in an indigo gradient tile. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center text-white"
      style={{
        width: size,
        height: size,
        borderRadius: "30%",
        background: "linear-gradient(135deg,#6366F1,#4F46E5 60%,#7C3AED)",
        boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.25), 0 6px 20px -6px rgba(99,102,241,0.7)",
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
        className="text-lg font-bold tracking-tight"
        style={{ fontSize: size * 0.62 }}
      >
        Vertex
      </span>
    </span>
  );
}
