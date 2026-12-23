interface GuardRailMarkProps {
  size?: number;
  className?: string;
}

/**
 * Monogram geometris "G-Rail":
 * jalur rel paralel + palang gerbang deterministik + node indikator teal di latar #0F1115.
 */
export function GuardRailMark({ size = 32, className = '' }: GuardRailMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#0F1115" />
      <rect x="2.5" y="2.5" width="59" height="59" rx="11.5" stroke="#262A34" strokeWidth="1.5" />
      <path d="M16 20H48" stroke="#F4F5F7" strokeWidth="4.25" strokeLinecap="round" />
      <path d="M16 44H41" stroke="#F4F5F7" strokeWidth="4.25" strokeLinecap="round" />
      <path d="M18 20V44" stroke="#F4F5F7" strokeWidth="4.25" strokeLinecap="round" />
      <path d="M32 32H48" stroke="#1D4ED8" strokeWidth="4.25" strokeLinecap="round" />
      <path d="M32 26.5V37.5" stroke="#1D4ED8" strokeWidth="4.25" strokeLinecap="round" />
      <circle cx="48" cy="44" r="4.5" fill="#86F2E4" />
    </svg>
  );
}
