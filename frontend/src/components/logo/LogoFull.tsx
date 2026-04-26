export default function LogoFull() {
  return (
    <svg
      viewBox="0 0 148 40"
      height="36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="uptime"
      style={{ overflow: "visible" }}
    >
      {/* ── Upward arrow mark ── */}
      <g>
        {/* stem */}
        <line x1="11" y1="8" x2="11" y2="30" stroke="#22c55e" strokeWidth="2.4" strokeLinecap="round" />
        {/* arrowhead */}
        <path d="M4 16 L11 6 L18 16" stroke="#22c55e" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* small downward tick */}
        <path d="M7 27 L11 33 L15 27" stroke="#22c55e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </g>

      {/* ── "up" in brand green ── */}
      <text
        x="24"
        y="34"
        fontFamily="'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
        fontWeight="900"
        fontSize="34"
        letterSpacing="-1"
        fill="#22c55e"
      >
        up
      </text>

      {/* ── "time" inherits currentColor → adapts to dark/light via CSS ── */}
      <text
        x="73"
        y="34"
        fontFamily="'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
        fontWeight="900"
        fontSize="34"
        letterSpacing="-1"
        fill="currentColor"
      >
        time
      </text>
    </svg>
  );
}
