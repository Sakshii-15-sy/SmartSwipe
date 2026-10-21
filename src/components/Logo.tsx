// Two overlapping cards: the front one tilted as if mid-swipe.
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <rect x="4" y="5" width="17" height="22" rx="4" fill="#9fb0ff" />
      <g transform="rotate(12 20 17)">
        <rect x="11" y="4" width="17" height="22" rx="4" fill="#2447f5" />
        <path
          d="M15.5 15.5l3 3 5-6"
          stroke="#fff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size} />
      <span className="font-display text-lg font-bold tracking-tight text-ink">
        SmartSwipe
      </span>
    </span>
  );
}
