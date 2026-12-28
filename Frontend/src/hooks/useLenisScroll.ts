import { useEffect } from 'react';
import Lenis from 'lenis';

export function useLenisScroll(enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouchMobile =
      window.matchMedia('(pointer: coarse)').matches ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
    if (prefersReduced || isTouchMobile) return;

    const lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 0.95,
      smoothWheel: true,
      syncTouch: false,
      autoResize: true,
      prevent: (node) => node.hasAttribute('data-lenis-overlay-lock'),
      virtualScroll: ({ deltaX, deltaY, event }) => {
        const target = event.target instanceof HTMLElement ? event.target : null;
        if (!target) return true;

        if (target.closest('[data-lenis-overlay-lock="true"]')) {
          return false;
        }

        const scrollBox = target.closest('[data-lenis-scroll-box="true"]') as HTMLElement | null;
        if (scrollBox && Math.abs(deltaY) > Math.abs(deltaX)) {
          const hasVerticalOverflow = scrollBox.scrollHeight > scrollBox.clientHeight + 2;
          if (hasVerticalOverflow) {
            const atTop = deltaY < 0 && scrollBox.scrollTop <= 0;
            const atBottom =
              deltaY > 0 &&
              scrollBox.scrollTop + scrollBox.clientHeight >= scrollBox.scrollHeight - 1;
            if (!atTop && !atBottom) {
              return false;
            }
          }
        }

        return true;
      },
    });

    function handleResume() {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
      lenis.start();
      lenis.resize();
    }

    function handleScrollTop(e: Event) {
      e.preventDefault();
      lenis.scrollTo(0, { duration: 0.85 });
    }

    window.addEventListener('lumina:lenis-resume', handleResume);
    window.addEventListener('lumina:scroll-top', handleScrollTop);

    let rafId = 0;
    function raf(time: number): void {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    }
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.removeEventListener('lumina:lenis-resume', handleResume);
      window.removeEventListener('lumina:scroll-top', handleScrollTop);
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [enabled]);
}
