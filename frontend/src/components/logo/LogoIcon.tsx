export default function LogoIcon() {
  return (
    <svg
      viewBox="0 0 36 44"
      height="32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="uptime"
    >
      {/* ── Upward arrow (solid) ── */}
      {/* arrowhead triangle */}
      <path d="M18 2 L32 18 L25 18 L25 30 L11 30 L11 18 L4 18 Z" fill="#22c55e" />
      {/* small downward indicator */}
      <path
        d="M13 36 L18 42 L23 36"
        stroke="#22c55e"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
