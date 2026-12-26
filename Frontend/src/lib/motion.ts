/**
 * Konstanta koreografi motion editorial bersama untuk Lumina Gate.
 * Menggunakan properti GPU-composited (transform & opacity) agar ramah Core Web Vitals.
 */
export const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.15,
} as const;

export const SPRING_NAV = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 38,
  mass: 0.8,
};

export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 34,
  mass: 0.8,
};

export const SPRING_SLIDER = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 32,
  mass: 0.9,
};

export const PAGE_TRANSITION = {
  enterDuration: 0.24,
  exitDuration: 0.16,
  ease: EASE_EDITORIAL,
} as const;

export const SCROLL_REVEAL = {
  duration: 0.32,
  ease: EASE_EDITORIAL,
} as const;

export const STAGGER_FAST = 0.04;
