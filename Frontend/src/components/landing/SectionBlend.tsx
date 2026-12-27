export interface SectionBlendProps {
  direction: 'light-to-dark' | 'dark-to-light';
  toColor?: string;
  darkColor?: string;
}

/**
 * Architectural Surface Seam:
 * Transisi antar-section terang dan gelap yang tajam, ringkas (28px-36px),
 * tanpa kabut abu-abu dan tanpa color banding.
 */
export function SectionBlend({
  direction,
  toColor,
  darkColor,
}: SectionBlendProps) {
  const isLightToDark = direction === 'light-to-dark';
  const lightHex = isLightToDark ? '#F5F0E9' : (toColor ?? '#F5F0E9');
  const darkHex = isLightToDark ? (toColor ?? darkColor ?? '#112250') : (darkColor ?? '#112250');

  if (isLightToDark) {
    return (
      <div
        className="relative w-full h-7 sm:h-9 overflow-hidden pointer-events-none select-none -mb-px"
        style={{ backgroundColor: lightHex }}
        aria-hidden="true"
      >
        <div
          className="absolute inset-x-0 bottom-0 h-full rounded-t-[24px] md:rounded-t-[36px] border-t border-[#E0C58F]/20 shadow-[0_-12px_32px_rgba(17,34,80,0.08)] overflow-hidden"
          style={{ backgroundColor: darkHex }}
        >
          <div
            className="absolute top-0 inset-x-0 h-px"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(224,197,143,0.45) 40%, rgba(245,240,233,0.22) 62%, transparent 100%)',
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-7 sm:h-9 overflow-hidden pointer-events-none select-none -mt-px"
      style={{ backgroundColor: darkHex }}
      aria-hidden="true"
    >
      <div
        className="absolute inset-x-0 bottom-0 h-full rounded-t-[24px] md:rounded-t-[36px] border-t border-[#D9CBC2] shadow-[0_-10px_28px_rgba(17,34,80,0.16)] overflow-hidden"
        style={{ backgroundColor: lightHex }}
      >
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#FDFBF7]/90 to-transparent" />
      </div>
    </div>
  );
}
