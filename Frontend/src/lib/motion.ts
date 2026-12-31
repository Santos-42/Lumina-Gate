/**
 * Konstanta koreografi motion bersama untuk Lumina Gate.
 * Interaksi operasional frekuensi tinggi dibatasi <= 120ms (strong ease-out).
 */
export const EASE_SNAPPY = [0.23, 1, 0.32, 1] as const;

export const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

export const FAST_TRANSITION = {
  duration: 0.11,
  ease: EASE_SNAPPY,
} as const;

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.15,
} as const;

export const SPRING_NAV = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 42,
  mass: 0.7,
};

export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 36,
  mass: 0.75,
};

export const SPRING_SLIDER = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 34,
  mass: 0.85,
};

export const PAGE_TRANSITION = {
  enterDuration: 0.14,
  exitDuration: 0.09,
  ease: EASE_SNAPPY,
} as const;

export const SCROLL_REVEAL = {
  duration: 0.28,
  ease: EASE_EDITORIAL,
} as const;

export const STAGGER_FAST = 0.035;
