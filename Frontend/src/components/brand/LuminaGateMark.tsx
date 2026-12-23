import { useId } from 'react';

interface LuminaGateMarkProps {
  size?: number;
  className?: string;
  animated?: boolean;
}

/**
 * Logo Lumina Aperture Portal:
 * dua siku optik asimetris saling mengunci membentuk gerbang fokus (siluet tersirat L + G)
 * dengan celah prisma dan inti lumen teal di latar #0F1115 (rim #262A34).
 */
export function LuminaGateMark({
  size = 32,
  className = '',
  animated = true,
}: LuminaGateMarkProps) {
  const uid = useId().replace(/:/g, '');
  const beamId = `lg-beam-${uid}`;
  const coreGlowId = `lg-core-${uid}`;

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
      <defs>
        <linearGradient id={beamId} x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="55%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#86F2E4" />
        </linearGradient>
        <radialGradient id={coreGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#86F2E4" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#1D4ED8" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Dasar obsidian & hairline rim */}
      <rect width="64" height="64" rx="15" fill="#0F1115" />
      <rect x="2" y="2" width="60" height="60" rx="13" stroke="#262A34" strokeWidth="1.5" />

      {/* Pendar optik halus di pusat celah */}
      <circle cx="32" cy="32" r="15" fill={`url(#${coreGlowId})`} opacity="0.55" />

      {/* Siku optik kiri-bawah (siluet tersirat L) */}
      <path
        d="M21 15.5V40.5C21 43.2614 23.2386 45.5 26 45.5H40.5"
        stroke="#F4F5F7"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Siku optik kanan-atas (siluet tersirat G + aperture gerbang) */}
      <path
        d="M43 22.5C43 19.7386 40.7614 17.5 38 17.5H27.5M43 22.5V39.5C43 41.1569 41.6569 42.5 40 42.5M34.5 32H45.5"
        stroke="#E2E8F0"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.92"
      />

      {/* Berkas cahaya looping otomatis (biru kobalt -> teal) */}
      {animated ? (
        <>
          <path
            d="M21 15.5V40.5C21 43.2614 23.2386 45.5 26 45.5H40.5"
            stroke={`url(#${beamId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="lg-aperture-sweep"
          />
          <path
            d="M27.5 17.5H38C40.7614 17.5 43 19.7386 43 22.5V39.5"
            stroke={`url(#${beamId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="lg-aperture-sweep-delayed"
          />
        </>
      ) : null}

      {/* Inti cahaya prisma di pusat celah gerbang */}
      <g className={animated ? 'lg-aperture-core' : undefined}>
        <polygon points="32,25.5 37.5,32 32,38.5 26.5,32" fill="#86F2E4" />
        <circle cx="32" cy="32" r="2.1" fill="#0F1115" fillOpacity="0.28" />
      </g>
    </svg>
  );
}
