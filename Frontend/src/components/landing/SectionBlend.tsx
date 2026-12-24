export interface SectionBlendProps {
  direction: 'light-to-dark' | 'dark-to-light';
  toColor?: string;
  darkColor?: string;
}

const DITHER_SVG_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='d'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23d)' opacity='0.9'/%3E%3C/svg%3E\")";

/**
 * Transisi full-bleed antar-section berbasis kurva cubic-eased 14 color stops
 * dengan micro-dither anti-banding (SVG inline aman CSP) dan pendar atmosferik tipis.
 */
export function SectionBlend({
  direction,
  toColor,
  darkColor,
}: SectionBlendProps) {
  const isLightToDark = direction === 'light-to-dark';
  const lightHex = isLightToDark ? '#FAFAFC' : (toColor ?? '#FAFAFC');
  const darkHex = isLightToDark ? (toColor ?? darkColor ?? '#0B0E14') : (darkColor ?? '#0B0E14');

  const gradient = isLightToDark
    ? `linear-gradient(180deg, ${lightHex} 0%, #F7F8FB 10%, #F0F3F9 20%, #E3E8F2 30%, #CFD7E6 39%, #B2BDD3 48%, #8E9CB8 56%, #687692 64%, #46526C 71%, #2E374B 78%, #1E2535 84%, #141925 90%, #0E121B 95%, ${darkHex} 100%)`
    : `linear-gradient(180deg, ${darkHex} 0%, #0E121B 5%, #141925 10%, #1E2535 16%, #2E374B 22%, #46526C 29%, #687692 36%, #8E9CB8 44%, #B2BDD3 52%, #CFD7E6 61%, #E3E8F2 70%, #F0F3F9 80%, #F7F8FB 90%, ${lightHex} 100%)`;

  return (
    <div
      className="h-40 sm:h-52 w-full relative overflow-hidden pointer-events-none select-none -mt-px -mb-px"
      style={{ background: gradient }}
      aria-hidden="true"
    >
      {/* Lapisan micro-dither anti-banding untuk layar 8-bit */}
      <div
        className="absolute inset-0 opacity-[0.035] mix-blend-overlay"
        style={{ backgroundImage: DITHER_SVG_DATA_URI }}
      />
      {/* Pendar radial atmosferik kobalt-teal sangat tipis di tepi sisi gelap */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 w-[78%] max-w-4xl h-36 rounded-full opacity-[0.12] blur-3xl ${
          isLightToDark ? 'bottom-0 translate-y-1/2' : 'top-0 -translate-y-1/2'
        }`}
        style={{
          background:
            'radial-gradient(ellipse at center, #2563EB 0%, #86F2E4 45%, transparent 75%)',
        }}
      />
    </div>
  );
}
