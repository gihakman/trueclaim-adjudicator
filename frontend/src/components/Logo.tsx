interface Props {
  size?: number;
}

// The TrueClaim mark: a dark instrument tile with the credibility spectrum
// (false -> true) and a verification needle over the TRUE segment.
export function Logo({ size = 28 }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="TrueClaim"
    >
      <rect width="32" height="32" rx="7" fill="#0B0F0E" />
      <rect
        x="0.75"
        y="0.75"
        width="30.5"
        height="30.5"
        rx="6.25"
        fill="none"
        stroke="#1E2A26"
        strokeWidth="1.5"
      />
      <g>
        <rect x="6" y="18" width="3.2" height="8" rx="1" fill="#E0432B" />
        <rect x="9.95" y="18" width="3.2" height="8" rx="1" fill="#E86F2B" />
        <rect x="13.9" y="18" width="3.2" height="8" rx="1" fill="#E0A32B" />
        <rect x="17.85" y="18" width="3.2" height="8" rx="1" fill="#8CC63F" />
        <rect x="21.8" y="18" width="3.2" height="8" rx="1" fill="#2BE08B" />
      </g>
      <line
        x1="23.4"
        y1="8.5"
        x2="23.4"
        y2="14.2"
        stroke="#E6EDEA"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M23.4 16.4 L20.9 12.9 H25.9 Z" fill="#E6EDEA" />
    </svg>
  );
}
