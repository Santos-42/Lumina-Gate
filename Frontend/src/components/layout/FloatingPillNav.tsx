import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';
import { SPRING_NAV } from '@/lib/motion';

interface NavSection {
  id: string;
  label: string;
}

const SECTIONS: NavSection[] = [
  { id: 'mengapa', label: 'Produk' },
  { id: 'alur-kerja', label: 'Alur 3-Tier' },
  { id: 'fitur-bento', label: 'Fitur Inti' },
];

const COLLAPSE_DELAY_MS = 1500;
const SCROLL_THRESHOLD_PX = 72;

/**
 * Floating Pill Navbar berlapis kaca dengan indikator section meluncur (layoutId).
 * Saat scroll > 72px dan kursor/fokus keluar, menunggu 1500ms lalu mengecil halus.
 * Saat hover atau fokus masuk, timer dibatalkan dan navbar mengembang seketika.
 */
export function FloatingPillNav() {
  const prefersReducedMotion = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [hoveredOrFocused, setHoveredOrFocused] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('mengapa');
  const collapseTimerRef = useRef<number | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  const clearCollapseTimer = useCallback(() => {
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
  }, []);

  const scheduleCollapse = useCallback(() => {
    clearCollapseTimer();
    collapseTimerRef.current = window.setTimeout(() => {
      setCollapsed(true);
      collapseTimerRef.current = null;
    }, COLLAPSE_DELAY_MS);
  }, [clearCollapseTimer]);

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > SCROLL_THRESHOLD_PX);
    }

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      const visibleIds = new Set<string>();
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              visibleIds.add(entry.target.id);
            } else {
              visibleIds.delete(entry.target.id);
            }
          }
          for (let i = SECTIONS.length - 1; i >= 0; i -= 1) {
            const sec = SECTIONS[i];
            if (sec && visibleIds.has(sec.id)) {
              setActiveSection(sec.id);
              break;
            }
          }
        },
        { rootMargin: '-20% 0px -60% 0px', threshold: 0 }
      );

      for (const sec of SECTIONS) {
        const el = document.getElementById(sec.id);
        if (el) observer.observe(el);
      }
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!scrolled || hoveredOrFocused) {
      clearCollapseTimer();
      setCollapsed(false);
      return;
    }
    scheduleCollapse();
    return clearCollapseTimer;
  }, [scrolled, hoveredOrFocused, clearCollapseTimer, scheduleCollapse]);

  const activeLabel =
    SECTIONS.find((s) => s.id === activeSection)?.label ?? 'Produk';

  return (
    <div className="fixed top-3 sm:top-4 left-0 right-0 z-40 flex justify-center px-3 sm:px-4 pointer-events-none">
      <motion.nav
        ref={navRef}
        layout
        transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_NAV}
        aria-label="Navigasi Utama Landing Page"
        onMouseEnter={() => {
          clearCollapseTimer();
          setHoveredOrFocused(true);
          setCollapsed(false);
        }}
        onMouseLeave={() => {
          setHoveredOrFocused(false);
        }}
        onFocusCapture={() => {
          clearCollapseTimer();
          setHoveredOrFocused(true);
          setCollapsed(false);
        }}
        onBlurCapture={(e) => {
          if (!navRef.current?.contains(e.relatedTarget as Node | null)) {
            setHoveredOrFocused(false);
          }
        }}
        style={{
          boxShadow: scrolled
            ? '0 14px 36px -12px rgba(15, 17, 21, 0.18), 0 4px 12px -4px rgba(15, 17, 21, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.92)'
            : '0 8px 24px -10px rgba(15, 17, 21, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
        }}
        className={`pointer-events-auto max-w-[calc(100vw-1.5rem)] flex items-center rounded-full border border-slate-200/90 bg-white/[0.90] backdrop-blur-xl transition-colors duration-state-change ${
          collapsed ? 'gap-2.5 sm:gap-3 pl-3.5 sm:pl-4 pr-1.5 py-1.5' : 'gap-2.5 sm:gap-4 pl-3.5 sm:pl-5 pr-1.5 sm:pr-2 py-1.5'
        }`}
      >
        {/* Brand: Tipografi murni Light-Slit Wordmark tanpa kotak background */}
        <a
          href="#top"
          className="inline-flex items-center shrink-0 min-h-[44px] sm:min-h-[32px] rounded-full focus-visible:outline-offset-4"
        >
          <LuminaGateWordmark variant="light" compact={collapsed} size="sm" />
        </a>

        {/* Isi tengah: track pil dengan indikator meluncur vs pil ringkas */}
        <AnimatePresence initial={false} mode="popLayout">
          {collapsed ? (
            <motion.span
              key="compact-indicator"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100/90 font-label text-label-sm text-on-surface whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
              <span>{activeLabel}</span>
            </motion.span>
          ) : (
            <motion.div
              key="expanded-links"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="hidden md:flex items-center gap-0.5 bg-slate-100/80 p-1 rounded-full border border-slate-200/60"
            >
              {SECTIONS.map((sec) => {
                const isActive = activeSection === sec.id;
                return (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    onClick={() => setActiveSection(sec.id)}
                    className={`relative px-3.5 py-1.5 rounded-full font-label text-label-sm whitespace-nowrap transition-colors ${
                      isActive
                        ? 'text-on-surface'
                        : 'text-slate-600 hover:text-on-surface'
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="navActivePill"
                        transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_NAV}
                        className="absolute inset-0 rounded-full bg-white shadow-sm border border-slate-200/70"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">{sec.label}</span>
                  </a>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hairline vertical divider */}
        <AnimatePresence initial={false}>
          {!collapsed ? (
            <motion.span
              key="nav-divider"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="hidden md:block h-5 w-px bg-slate-200/90"
              aria-hidden="true"
            />
          ) : null}
        </AnimatePresence>

        {/* Aksi kanan */}
        <div className="flex items-center gap-1.5 shrink-0">
          <AnimatePresence initial={false} mode="popLayout">
            {!collapsed ? (
              <motion.div
                key="auth-links"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="hidden sm:flex items-center gap-1.5"
              >
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-full font-label text-label-sm text-slate-700 hover:text-on-surface hover:bg-slate-100/90 transition-colors whitespace-nowrap"
                >
                  Masuk
                </Link>
                <Link
                  to="/register"
                  className="px-3 py-1.5 rounded-full border border-slate-300/90 bg-white/70 font-label text-label-sm text-on-surface hover:border-slate-400 hover:bg-white transition-colors whitespace-nowrap"
                >
                  Daftar
                </Link>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <motion.div
            whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
            className="inline-flex"
          >
            <Link
              to="/login"
              className="group min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 pl-3.5 pr-1.5 py-1 rounded-full bg-obsidian text-on-obsidian hover:bg-primary transition-colors duration-state-change whitespace-nowrap"
            >
              <span className="font-label text-label-sm">
                <span className="sm:hidden">Masuk</span>
                <span className="hidden sm:inline">{collapsed ? 'Demo' : 'Buka Demo'}</span>
              </span>
              <span className="w-6 h-6 rounded-full bg-white text-obsidian flex items-center justify-center">
                <ArrowRight
                  className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          </motion.div>
        </div>
      </motion.nav>
    </div>
  );
}
