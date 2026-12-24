import { AnimatePresence, motion } from 'framer-motion';

export interface LuminaGateWordmarkProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<
  NonNullable<LuminaGateWordmarkProps['size']>,
  { text: string; dot: string; halo: string; slitGap: string }
> = {
  sm: {
    text: 'text-[17px]',
    dot: 'w-[4.2px] h-[4.2px] top-[0.04em]',
    halo: 'w-[14px] h-[14px] top-[0.15em]',
    slitGap: 'gap-[0.42em]',
  },
  md: {
    text: 'text-[20px]',
    dot: 'w-[4.8px] h-[4.8px] top-[0.03em]',
    halo: 'w-[16px] h-[16px] top-[0.15em]',
    slitGap: 'gap-[0.44em]',
  },
  lg: {
    text: 'text-[25px]',
    dot: 'w-[5.5px] h-[5.5px] top-[0.03em]',
    halo: 'w-[20px] h-[20px] top-[0.15em]',
    slitGap: 'gap-[0.46em]',
  },
};

/**
 * Bespoke Typographic Wordmark "Lumina | Gate" (Space Grotesk, Light-Slit Wordmark).
 * 100% tipografi murni tanpa kotak, squircle, lingkaran, atau background box.
 * Titik huruf "i" memiliki lampu kelap-kelip organik dengan pendar halo biru-cyan (~3.2s).
 */
export function LuminaGateWordmark({
  variant = 'light',
  compact = false,
  size = 'md',
  animated = true,
  className = '',
}: LuminaGateWordmarkProps) {
  const isDark = variant === 'dark';
  const sizeSpec = SIZE_CLASSES[size];

  const primaryColor = isDark ? 'text-[#F8FAFC]' : 'text-[#0F1115]';
  const secondaryColor = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';
  const slitTrackColor = isDark ? 'bg-white/15' : 'bg-slate-300/75';

  const slitBar = (
    <span
      className={`relative inline-block w-[1.5px] h-[1.15em] rounded-full overflow-hidden shrink-0 ${slitTrackColor}`}
      aria-hidden="true"
    >
      <span
        className={`absolute inset-x-0 top-0 h-[55%] rounded-full bg-gradient-to-b from-[#2563EB] via-[#38BDF8] to-[#86F2E4] ${
          animated ? 'lg-slit-beam' : 'translate-y-[40%] opacity-90'
        }`}
      />
    </span>
  );

  return (
    <span
      aria-label="Lumina Gate"
      className={`inline-flex items-center font-brand leading-none select-none whitespace-nowrap ${sizeSpec.text} ${className}`}
    >
      <AnimatePresence initial={false} mode="wait">
        {compact ? (
          <motion.span
            key="compact"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
            className={`inline-flex items-center ${sizeSpec.slitGap}`}
            aria-hidden="true"
          >
            <span className={`font-bold tracking-[-0.04em] ${primaryColor}`}>L</span>
            {slitBar}
            <span className={`font-normal tracking-[-0.025em] ${secondaryColor}`}>G</span>
          </motion.span>
        ) : (
          <motion.span
            key="full"
            initial={{ opacity: 0, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
            className={`inline-flex items-center ${sizeSpec.slitGap}`}
            aria-hidden="true"
          >
            <span className={`font-bold tracking-[-0.04em] ${primaryColor}`}>
              Lum
              <span className="relative inline-block">
                {'\u0131'}
                {/* Halo biru-cyan lembut */}
                <span
                  className={`pointer-events-none absolute left-1/2 rounded-full ${sizeSpec.halo} ${
                    animated ? 'lg-lumen-halo' : 'opacity-40 -translate-x-1/2 -translate-y-1/2'
                  }`}
                  style={{
                    background:
                      'radial-gradient(circle, rgba(134,242,228,0.85) 0%, rgba(56,189,248,0.5) 45%, rgba(37,99,235,0) 75%)',
                  }}
                />
                {/* Inti lampu titik "i" */}
                <span
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-br from-[#2563EB] via-[#38BDF8] to-[#86F2E4] ${sizeSpec.dot} ${
                    animated ? 'lg-lumen-lamp' : ''
                  }`}
                />
              </span>
              na
            </span>
            {slitBar}
            <span className={`font-normal tracking-[-0.025em] ${secondaryColor}`}>Gate</span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
