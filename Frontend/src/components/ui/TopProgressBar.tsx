import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { subscribeProgress } from '@/lib/progress';

/**
 * Progress bar 2.5px di bagian paling atas viewport untuk setiap navigasi rute & request API.
 */
export function TopProgressBar() {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribeProgress(setBusy);
  }, []);

  return (
    <div
      data-top-progress-bar="true"
      className="fixed top-0 left-0 right-0 z-[70] pointer-events-none"
      style={{ height: '2.5px' }}
      aria-hidden="true"
    >
      <motion.div
        className="h-full bg-gradient-to-r from-[#E0C58F] via-[#F5F0E9] to-[#E0C58F] origin-left rounded-r-full shadow-[0_0_8px_rgba(224,197,143,0.55)]"
        initial={false}
        animate={{
          scaleX: busy ? 0.88 : 1,
          opacity: busy ? 1 : 0,
        }}
        transition={
          busy
            ? { scaleX: { duration: 0.45, ease: [0.2, 0, 0, 1] }, opacity: { duration: 0.1 } }
            : { scaleX: { duration: 0.18, ease: 'easeOut' }, opacity: { duration: 0.25, delay: 0.1 } }
        }
      />
    </div>
  );
}
