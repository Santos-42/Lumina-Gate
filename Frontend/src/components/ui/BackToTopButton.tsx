import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp } from 'lucide-react';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { EASE_EDITORIAL } from '@/lib/motion';

const RING_RADIUS = 19;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function BackToTopButton() {
  const prefersReducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    function updateScroll() {
      const y = window.scrollY;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      setVisible(y > 360);
      setProgress(Math.min(1, Math.max(0, y / maxScroll)));
    }
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, []);

  function handleScrollTop() {
    const evt = new CustomEvent('lumina:scroll-top', { cancelable: true });
    window.dispatchEvent(evt);
    if (!evt.defaultPrevented) {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }
  }

  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.92 }}
          transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
          className="fixed bottom-5 right-5 z-40"
        >
          <MagneticButton strength={3}>
            <button
              type="button"
              data-back-to-top="true"
              onClick={handleScrollTop}
              aria-label="Kembali ke atas halaman"
              title="Kembali ke atas"
              className="relative w-12 h-12 rounded-full bg-[#112250]/[0.95] text-[#F5F0E9] border border-[#E0C58F]/35 shadow-[0_12px_28px_-10px_rgba(17,34,80,0.48)] hover:bg-[#1B3370] transition-colors duration-200 inline-flex items-center justify-center focus-visible:ring-2 focus-visible:ring-[#E0C58F] focus-visible:ring-offset-2"
            >
              <svg
                className="absolute inset-0 w-12 h-12 -rotate-90 pointer-events-none"
                viewBox="0 0 48 48"
                aria-hidden="true"
              >
                <circle
                  cx="24"
                  cy="24"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(224,197,143,0.18)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="24"
                  cy="24"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#E0C58F"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <ArrowUp className="relative z-10 w-4 h-4 text-[#F5F0E9]" strokeWidth={2} aria-hidden="true" />
            </button>
          </MagneticButton>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
