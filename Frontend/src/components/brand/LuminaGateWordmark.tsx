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
  { text: string; dot: string; slitGap: string }
> = {
  sm: {
    text: 'text-[17px]',
    dot: 'w-[0.17em] h-[0.17em] top-[0.10em]',
    slitGap: 'gap-[0.42em]',
  },
  md: {
    text: 'text-[20px]',
    dot: 'w-[0.17em] h-[0.17em] top-[0.10em]',
    slitGap: 'gap-[0.44em]',
  },
  lg: {
    text: 'text-[25px]',
    dot: 'w-[0.17em] h-[0.17em] top-[0.10em]',
    slitGap: 'gap-[0.46em]',
  },
};

/**
 * Bespoke Typographic Wordmark "Lumina | Gate" (Newsreader, Light-Slit Wordmark).
 * 100% tipografi murni tanpa kotak, squircle, lingkaran, atau background box.
 * Titik huruf "i" memiliki jarak bersih dari batang dotless "ı" dan cahaya ketat terisolasi (3.4s).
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

  const primaryColor = isDark ? 'text-[#F5F0E9]' : 'text-[#112250]';
  const secondaryColor = isDark ? 'text-[#C4CEDF]' : 'text-[#3C5070]';
  const slitTrackColor = isDark ? 'bg-[#3C5070]/60' : 'bg-[#D9CBC2]';

  const slitBar = (
    <span
      className={`relative inline-block w-[1.5px] h-[1.12em] rounded-full overflow-hidden shrink-0 ${slitTrackColor}`}
      aria-hidden="true"
    >
      <span
        className={`absolute inset-x-0 top-0 h-[55%] rounded-full ${
          isDark
            ? 'bg-gradient-to-b from-[#E0C58F] via-[#F5F0E9] to-[#E0C58F]'
            : 'bg-gradient-to-b from-[#112250] via-[#3C5070] to-[#E0C58F]'
        } ${animated ? 'lg-slit-beam' : 'translate-y-[40%] opacity-90'}`}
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
              <span className="relative inline-block leading-none">
                {'\u0131'}
                {/* Inti lampu titik "i" terisolasi dengan jarak vertikal bersih */}
                <span
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-br from-[#E0C58F] via-[#F0DEC0] to-[#E0C58F] ${sizeSpec.dot} ${
                    animated ? 'lg-lumen-lamp' : 'lg-lumen-lamp-static'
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
