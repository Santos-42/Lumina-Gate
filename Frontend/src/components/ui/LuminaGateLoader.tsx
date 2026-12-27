import { motion } from 'framer-motion';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';

interface LuminaGateLoaderProps {
  label?: string;
  fullscreen?: boolean;
  overlay?: boolean;
  variant?: 'light' | 'dark';
}

/**
 * Branded Loader resmi Lumina Gate:
 * menampilkan wordmark beranimasi + bilah shimmer tipis di bawahnya.
 */
export function LuminaGateLoader({
  label = 'Menyiapkan ruang kerja...',
  fullscreen = false,
  overlay = false,
  variant = 'light',
}: LuminaGateLoaderProps) {
  const isDark = variant === 'dark';

  const content = (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
      role="status"
      aria-live="polite"
      className="flex flex-col items-center gap-4 px-6 py-5"
    >
      <LuminaGateWordmark variant={variant} size="lg" animated />
      <div
        className={`relative h-[2px] w-44 rounded-full overflow-hidden ${
          isDark ? 'bg-[#3C5070]/45' : 'bg-[#D9CBC2]'
        }`}
        aria-hidden="true"
      >
        <div
          className={`lg-loader-shimmer absolute inset-y-0 left-0 w-1/2 rounded-full ${
            isDark
              ? 'bg-gradient-to-r from-[#3C5070] via-[#E0C58F] to-[#F5F0E9]'
              : 'bg-gradient-to-r from-[#112250] via-[#3C5070] to-[#E0C58F]'
          }`}
        />
      </div>
      {label ? (
        <p className={`font-body text-body-sm ${isDark ? 'text-slate-300' : 'text-on-surface-variant'}`}>
          {label}
        </p>
      ) : null}
    </motion.div>
  );

  if (overlay) {
    return (
      <div
        data-lenis-prevent
        className={`fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm ${
          isDark ? 'bg-obsidian/75' : 'bg-white/80'
        }`}
      >
        {content}
      </div>
    );
  }

  if (fullscreen) {
    return (
      <div
        className={`min-h-screen w-full flex items-center justify-center ${
          isDark ? 'bg-obsidian' : 'bg-surface'
        }`}
      >
        {content}
      </div>
    );
  }

  return (
    <div className="min-h-[45vh] w-full flex items-center justify-center">
      {content}
    </div>
  );
}
