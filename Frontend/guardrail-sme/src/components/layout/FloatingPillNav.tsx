import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { GuardRailMark } from '@/components/brand/GuardRailMark';

interface NavSection {
  id: string;
  label: string;
  shortLabel: string;
}

const SECTIONS: NavSection[] = [
  { id: 'mengapa', label: '01. Produk', shortLabel: 'Produk' },
  { id: 'alur-kerja', label: '02. Alur 3-Tier', shortLabel: 'Alur 3-Tier' },
  { id: 'fitur-bento', label: '03. Fitur Inti', shortLabel: 'Fitur Inti' },
];

const COLLAPSE_DELAY_MS = 1500;
const SCROLL_THRESHOLD_PX = 72;

/**
 * Floating Pill Navbar (Landing Page):
 * Fixed melayang di tengah atas dengan backdrop frosted glass.
 * Saat scroll > 72px dan kursor keluar (tanpa fokus keyboard di dalamnya),
 * tunggu 1500ms lalu mengecil halus menjadi pil ringkas.
 * Saat hover/fokus masuk, batalkan timer dan langsung mengembang tanpa delay.
 */
export function FloatingPillNav() {
  const [scrolled, setScrolled] = useState(false);
  const [hoveredOrFocused, setHoveredOrFocused] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('top');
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

  // Monitor posisi scroll & section aktif
  useEffect(() => {
    function handleScroll() {
      const y = window.scrollY;
      setScrolled(y > SCROLL_THRESHOLD_PX);

      if (y < 240) {
        setActiveSection('top');
        return;
      }
      let current = 'mengapa';
      for (const sec of SECTIONS) {
        const el = document.getElementById(sec.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 220) {
            current = sec.id;
          }
        }
      }
      setActiveSection(current);
    }

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Kendali state mengecil/mengembang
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
    SECTIONS.find((s) => s.id === activeSection)?.shortLabel ?? 'Beranda';

  return (
    <div className="fixed top-4 left-0 right-0 z-40 flex justify-center px-4 pointer-events-none">
      <motion.nav
        ref={navRef}
        layout
        transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.7 }}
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
        className={`pointer-events-auto flex items-center rounded-full border shadow-lg transition-colors duration-state-change ${
          scrolled
            ? 'bg-surface-container-lowest/90 backdrop-blur-md border-outline-variant/90'
            : 'bg-surface-container-lowest/95 backdrop-blur-md border-outline-variant'
        } ${collapsed ? 'gap-3 px-2.5 py-2' : 'gap-4 sm:gap-6 pl-3 pr-2 py-2'}`}
      >
        {/* Brand */}
        <a
          href="#top"
          className="flex items-center gap-2 shrink-0 rounded-full focus-visible:outline-offset-4"
        >
          <GuardRailMark size={28} />
          <AnimatePresence initial={false} mode="popLayout">
            {!collapsed ? (
              <motion.span
                key="brand-text"
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.16 }}
                className="font-title text-title-md text-on-surface whitespace-nowrap overflow-hidden hidden sm:inline"
              >
                GuardRail SME
              </motion.span>
            ) : null}
          </AnimatePresence>
        </a>

        {/* Isi tengah: tautan penuh vs indikator section aktif */}
        <AnimatePresence initial={false} mode="popLayout">
          {collapsed ? (
            <motion.span
              key="compact-indicator"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low font-mono text-mono-sm text-on-surface whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-cobalt-bright" aria-hidden="true" />
              <span>{activeLabel}</span>
            </motion.span>
          ) : (
            <motion.div
              key="expanded-links"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="hidden md:flex items-center gap-5"
            >
              {SECTIONS.map((sec) => {
                const isActive = activeSection === sec.id;
                return (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    className={`font-mono text-mono-sm whitespace-nowrap transition-colors ${
                      isActive
                        ? 'text-primary font-semibold'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {sec.label}
                  </a>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Aksi kanan */}
        <div className="flex items-center gap-2 shrink-0">
          <AnimatePresence initial={false} mode="popLayout">
            {!collapsed ? (
              <motion.div
                key="login-link"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="hidden sm:block"
              >
                <Link
                  to="/login"
                  className="px-3 py-1.5 font-label text-label-md text-on-surface-variant hover:text-on-surface transition-colors whitespace-nowrap"
                >
                  Masuk
                </Link>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <Link
            to="/login"
            className="min-h-[36px] inline-flex items-center gap-1.5 pl-3.5 pr-1.5 py-1 rounded-full bg-obsidian text-on-obsidian hover:bg-primary transition-colors whitespace-nowrap"
          >
            <span className="font-label text-label-sm">
              {collapsed ? 'Demo' : 'Buka Demo'}
            </span>
            <span className="w-6 h-6 rounded-full bg-surface-container-lowest text-on-surface flex items-center justify-center">
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </motion.nav>
    </div>
  );
}
