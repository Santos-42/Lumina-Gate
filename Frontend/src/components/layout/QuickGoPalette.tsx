import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  ArrowUp,
  Compass,
  CornerDownLeft,
  Home,
  Inbox,
  Layers,
  LogIn,
  ScrollText,
  Search,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';
import { EASE_EDITORIAL } from '@/lib/motion';

interface PaletteAction {
  id: string;
  group: 'Aksi Cepat' | 'Landing Page' | 'Ruang Kerja' | 'Autentikasi';
  label: string;
  description: string;
  icon: ReactNode;
  run: () => void;
}

/**
 * Navigasi Cepat Global (Command Palette) berlapis kaca gelap.
 * Mendukung Cmd+K / Ctrl+K, tombol navbar, dan tombol Esc.
 */
export function QuickGoPalette() {
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const jumpToLandingSection = useCallback(
    (sectionId: string) => {
      const performScroll = () => {
        if (sectionId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };

      if (pathname !== '/') {
        navigate('/');
        window.setTimeout(performScroll, 220);
      } else {
        performScroll();
      }
    },
    [navigate, pathname]
  );

  const actions = useMemo<PaletteAction[]>(
    () => [
      {
        id: 'act-back',
        group: 'Aksi Cepat',
        label: 'Kembali',
        description: 'Halaman sebelumnya',
        icon: <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => navigate(-1),
      },
      {
        id: 'act-top',
        group: 'Aksi Cepat',
        label: 'Ke Atas Halaman',
        description: 'Gulir ke puncak halaman',
        icon: <ArrowUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
      },
      {
        id: 'ws-intent',
        group: 'Ruang Kerja',
        label: 'Intent Studio',
        description: 'Kunci aturan bisnis',
        icon: <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => navigate('/intent-studio'),
      },
      {
        id: 'ws-inbox',
        group: 'Ruang Kerja',
        label: 'Inbox Tinjauan',
        description: 'Antrean Tier 2 & 3',
        icon: <Inbox className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => navigate('/inbox'),
      },
      {
        id: 'ws-obs',
        group: 'Ruang Kerja',
        label: 'Observabilitas',
        description: 'Telemetri & rasio 3-Tier',
        icon: <Activity className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => navigate('/observabilitas'),
      },
      {
        id: 'ws-ledger',
        group: 'Ruang Kerja',
        label: 'Scope Ledger',
        description: 'Audit SHA-256 + HMAC',
        icon: <ScrollText className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => navigate('/ledger'),
      },
      {
        id: 'ws-consent',
        group: 'Ruang Kerja',
        label: 'Consent Pelanggan',
        description: 'Izin promosi UU PDP',
        icon: <UserCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => navigate('/consent'),
      },
      {
        id: 'sec-home',
        group: 'Landing Page',
        label: 'Beranda',
        description: 'Hero & dasbor live',
        icon: <Home className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => jumpToLandingSection('top'),
      },
      {
        id: 'sec-why',
        group: 'Landing Page',
        label: 'Mengapa Lumina Gate',
        description: 'Tiga pilar pengawasan',
        icon: <Compass className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => jumpToLandingSection('mengapa'),
      },
      {
        id: 'sec-how',
        group: 'Landing Page',
        label: 'Cara Kerja',
        description: 'Alur 4 tahap deterministik',
        icon: <Layers className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => jumpToLandingSection('alur-kerja'),
      },
      {
        id: 'sec-core',
        group: 'Landing Page',
        label: 'Fitur Inti',
        description: 'Ringkasan halaman utama',
        icon: <Sparkles className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => jumpToLandingSection('fitur-bento'),
      },
      {
        id: 'sec-footer',
        group: 'Landing Page',
        label: 'Footer & Chain Head',
        description: 'Kepatuhan & akses cepat',
        icon: <ScrollText className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => {
          const el = document.getElementById('site-footer');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          else jumpToLandingSection('site-footer');
        },
      },
      {
        id: 'auth-login',
        group: 'Autentikasi',
        label: 'Masuk',
        description: 'Akses ruang kerja',
        icon: <LogIn className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => navigate('/login'),
      },
      {
        id: 'auth-register',
        group: 'Autentikasi',
        label: 'Daftar Akun Toko',
        description: 'Buat akun UMKM baru',
        icon: <UserPlus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />,
        run: () => navigate('/register'),
      },
    ],
    [jumpToLandingSection, navigate]
  );

  const filteredActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    setOpen(false);
    setQuery('');
    window.dispatchEvent(new CustomEvent('lumina:lenis-resume'));
  }, [pathname]);

  useEffect(() => {
    if (open) {
      window.requestAnimationFrame(() => searchRef.current?.focus());
    } else {
      setQuery('');
      window.dispatchEvent(new CustomEvent('lumina:lenis-resume'));
    }
  }, [open]);

  const executeAction = useCallback((action: PaletteAction) => {
    setOpen(false);
    setQuery('');
    action.run();
  }, []);

  useEffect(() => {
    function handleExternalOpen() {
      setQuery('');
      setActiveIdx(0);
      setOpen(true);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuery('');
        setActiveIdx(0);
        setOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (open) {
          e.preventDefault();
          setOpen(false);
          return;
        }

        const otherDialog = document.querySelector(
          '[role="dialog"]:not([data-quick-go="true"])'
        );
        const openDrawer = document.querySelector('[data-drawer-open="true"]');
        if (otherDialog || openDrawer) {
          return;
        }

        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl) {
          const tag = activeEl.tagName;
          if (
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            activeEl.isContentEditable
          ) {
            activeEl.blur();
            return;
          }
        }

        e.preventDefault();
        setQuery('');
        setActiveIdx(0);
        setOpen(true);
        return;
      }

      if (!open || filteredActions.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (prev + 1) % filteredActions.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) => (prev - 1 + filteredActions.length) % filteredActions.length);
      } else if (e.key === 'Enter') {
        const chosen = filteredActions[activeIdx];
        if (chosen) {
          e.preventDefault();
          executeAction(chosen);
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('lumina:open-quick-go', handleExternalOpen);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('lumina:open-quick-go', handleExternalOpen);
    };
  }, [filteredActions, activeIdx, executeAction, open]);

  const groups: Array<PaletteAction['group']> = [
    'Ruang Kerja',
    'Aksi Cepat',
    'Landing Page',
    'Autentikasi',
  ];

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Navigasi Cepat Lumina Gate"
          data-quick-go="true"
          data-lenis-prevent
          data-lenis-overlay-lock="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
          className="fixed inset-0 z-[65] flex items-start justify-center pt-[6vh] sm:pt-[8vh] px-3 sm:px-4 bg-slate-950/50 backdrop-blur-md"
        >
          <motion.div
            data-quick-go-panel="true"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
            className="w-full max-w-xl rounded-2xl bg-[#112250]/[0.94] backdrop-blur-2xl backdrop-saturate-150 text-[#F5F0E9] border border-[#3C5070]/70 ring-1 ring-inset ring-[#E0C58F]/[0.14] shadow-[0_32px_90px_-20px_rgba(12,25,59,0.78)] overflow-hidden flex flex-col max-h-[80dvh] sm:max-h-[82vh]"
          >
            {/* Header & Kotak Pencarian Cepat */}
            <div className="px-4 py-3 border-b border-[#3C5070]/60 flex items-center gap-3 bg-[#0C193B]/50">
              <Search className="w-4 h-4 text-[#E0C58F] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari halaman, rute, atau perintah cepat..."
                aria-label="Cari perintah atau halaman"
                className="flex-1 min-w-0 bg-transparent border-0 p-0 text-[#F5F0E9] placeholder:text-[#C4CEDF]/70 font-body text-body-md focus:outline-none focus:ring-0"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                  aria-label="Bersihkan kata kunci"
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ) : null}
              <span className="hidden sm:inline-flex items-center gap-2 pl-2 border-l border-white/10">
                <LuminaGateWordmark variant="dark" compact size="sm" />
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup navigasi cepat"
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {/* Daftar Aksi & Rute dengan Thin Dark Scrollbar */}
            <div className="p-3.5 pb-5 overflow-y-auto flex flex-col gap-4 lg-scroll-dark" data-lenis-scroll-box="true">
              {filteredActions.length === 0 ? (
                <div className="py-10 text-center flex flex-col items-center gap-1.5">
                  <p className="font-label text-label-md text-slate-200">Tidak ada perintah yang cocok</p>
                  <p className="font-body text-body-sm text-slate-400">
                    Coba kata kunci seperti Inbox, Ledger, Consent, atau Intent.
                  </p>
                </div>
              ) : (
                groups.map((group) => {
                  const groupItems = filteredActions.filter((a) => a.group === group);
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={group} className="flex flex-col gap-1.5">
                      <span className="uppercase tracking-[0.12em] text-[10px] font-semibold text-slate-400/90 px-3">
                        {group}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {groupItems.map((item) => {
                          const flatIdx = filteredActions.findIndex((a) => a.id === item.id);
                          const isSelected = flatIdx === activeIdx;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onMouseEnter={() => setActiveIdx(flatIdx)}
                              onClick={() => executeAction(item)}
                              className={`min-h-[44px] text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 transition-all duration-150 ease-out ${
                                isSelected
                                  ? 'bg-[#3C5070]/60 border border-[#E0C58F]/55 shadow-[inset_0_1px_0_rgba(245,240,233,0.14)] text-white'
                                  : 'border border-transparent text-[#F5F0E9]/85 hover:bg-[#182C61]/80 hover:text-white'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`shrink-0 ${
                                    isSelected ? 'text-secondary-container' : 'text-slate-400'
                                  }`}
                                >
                                  {item.icon}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-label text-label-sm text-slate-50 leading-tight">
                                    {item.label}
                                  </p>
                                  <p className="font-body text-[11px] text-slate-400 leading-snug mt-0.5">
                                    {item.description}
                                  </p>
                                </div>
                              </div>
                              {isSelected ? (
                                <CornerDownLeft
                                  className="w-3.5 h-3.5 text-secondary-container shrink-0"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer petunjuk keyboard */}
            <div className="px-4 py-2.5 border-t border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
              <span>↑ ↓ pilih · Enter buka</span>
              <span>⌘K / Esc tutup</span>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
