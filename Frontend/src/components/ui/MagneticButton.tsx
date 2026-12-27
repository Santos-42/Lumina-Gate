import { type ReactNode } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';

interface MagneticButtonProps {
  children: ReactNode;
  className?: string;
  strength?: number;
  disabled?: boolean;
}

/**
 * Subtle magnetic pull (max +/-3.5px) on desktop mouse pointers.
 * Automatically disabled on coarse touch pointers and reduced-motion setups.
 */
export function MagneticButton({
  children,
  className = 'inline-flex',
  strength = 3.5,
  disabled = false,
}: MagneticButtonProps) {
  const prefersReducedMotion = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 350, damping: 24, mass: 0.6 });
  const y = useSpring(rawY, { stiffness: 350, damping: 24, mass: 0.6 });

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled || prefersReducedMotion || e.pointerType !== 'mouse') return;
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const cap = Math.min(3.5, Math.max(1, strength));
    rawX.set(Math.max(-cap, Math.min(cap, nx * cap)));
    rawY.set(Math.max(-cap, Math.min(cap, ny * cap)));
  }

  function handlePointerLeave() {
    rawX.set(0);
    rawY.set(0);
  }

  return (
    <motion.div
      data-magnetic="true"
      style={prefersReducedMotion || disabled ? undefined : { x, y }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={className}
    >
      {children}
    </motion.div>
  );
}
