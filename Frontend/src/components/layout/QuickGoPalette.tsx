import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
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
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';

interface PaletteAction {
  id: string;
  group: 'Aksi Cepat' | 'Landing Page' | 'Ruang Kerja' | 'Autentikasi';
  label: string;
  description: string;
  icon: ReactNode;
  run: () => void;
}

/**
 * Navigasi Cepat Global (Quick Click-to-Go) berbasis tombol Esc.
 * Prioritas aman:
 * 1. Jika ada dialog/modal atau drawer terbuka -> biarkan tertutup dulu tanpa membuka Quick-Go.
 * 2. Jika fokus berada di input/textarea/select -> blur() terlebih dahulu.
 * 3. Di kondisi halaman biasa -> toggle panel Navigasi Cepat.
 */
export function QuickGoPalette() {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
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
        description: 'Kembali ke halaman sebelumnya',
        icon: <ArrowLeft className="w-4 h-4" aria-hidden="true" />,
        run: () => navigate(-1),
      },
      {
        id: 'act-top',
        group: 'Aksi Cepat',
        label: 'Ke Atas Halaman',
        description: 'Gulir mulus ke bagian paling atas',
        icon: <ArrowUp className="w-4 h-4" aria-hidden="true" />,
        run: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
      },
      {
        id: 'sec-home',
        group: 'Landing Page',
        label: 'Beranda',
        description: 'Hero & kartu gerbang live',
        icon: <Home className="w-4 h-4" aria-hidden="true" />,
        run: () => jumpToLandingSection('top'),
      },
      {
        id: 'sec-why',
        group: 'Landing Page',
        label: 'Mengapa Lumina Gate',
        description: 'Tiga pilar transparansi, gate 3-Tier & audit',
        icon: <Compass className="w-4 h-4" aria-hidden="true" />,
        run: () => jumpToLandingSection('mengapa'),
      },
      {
        id: 'sec-how',
        group: 'Landing Page',
        label: 'Cara Kerja',
        description: 'Stepper 4 tahap & pratinjau produk',
        icon: <Layers className="w-4 h-4" aria-hidden="true" />,
        run: () => jumpToLandingSection('alur-kerja'),
      },
      {
        id: 'sec-core',
        group: 'Landing Page',
        label: 'Fitur Inti',
        description: 'Ringkasan halaman operasional utama',
        icon: <Sparkles className="w-4 h-4" aria-hidden="true" />,
        run: () => jumpToLandingSection('fitur-bento'),
      },
      {
        id: 'sec-footer',
        group: 'Landing Page',
        label: 'Footer & Chain Head',
        description: 'Informasi platform, kepatuhan, dan akses cepat',
        icon: <ScrollText className="w-4 h-4" aria-hidden="true" />,
        run: () => {
          const el = document.getElementById('site-footer');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          else jumpToLandingSection('site-footer');
        },
      },
      {
        id: 'ws-intent',
        group: 'Ruang Kerja',
        label: 'Intent Studio',
        description: 'Kompilasi & kunci aturan bisnis',
        icon: <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />,
        run: () => navigate('/intent-studio'),
      },
      {
        id: 'ws-inbox',
        group: 'Ruang Kerja',
        label: 'Inbox Tinjauan',
        description: 'Antrean keputusan Tier 2 & Tier 3',
        icon: <Inbox className="w-4 h-4" aria-hidden="true" />,
        run: () => navigate('/inbox'),
      },
      {
        id: 'ws-obs',
        group: 'Ruang Kerja',
        label: 'Observabilitas',
        description: 'Telemetri gerbang & rasio 3-Tier',
        icon: <Activity className="w-4 h-4" aria-hidden="true" />,
        run: () => navigate('/observabilitas'),
      },
      {
        id: 'ws-ledger',
        group: 'Ruang Kerja',
        label: 'Scope Ledger',
        description: 'Jejak audit SHA-256 + HMAC',
        icon: <ScrollText className="w-4 h-4" aria-hidden="true" />,
        run: () => navigate('/ledger'),
      },
      {
        id: 'ws-consent',
        group: 'Ruang Kerja',
        label: 'Consent Pelanggan',
        description: 'Izin promosi UU PDP & opt-out instan',
        icon: <UserCheck className="w-4 h-4" aria-hidden="true" />,
        run: () => navigate('/consent'),
      },
      {
        id: 'auth-login',
        group: 'Autentikasi',
        label: 'Masuk',
        description: 'Masuk ke ruang kerja atau Demo Cepat',
        icon: <LogIn className="w-4 h-4" aria-hidden="true" />,
        run: () => navigate('/login'),
      },
      {
        id: 'auth-register',
        group: 'Autentikasi',
        label: 'Daftar Akun Toko',
        description: 'Buat ruang kerja UMKM baru',
        icon: <UserPlus className="w-4 h-4" aria-hidden="true" />,
        run: () => navigate('/register'),
      },
    ],
    [jumpToLandingSection, navigate]
  );

  const executeAction = useCallback((action: PaletteAction) => {
    setOpen(false);
    action.run();
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (open) {
          e.preventDefault();
          setOpen(false);
          return;
        }

        // 1. Jika ada modal/dialog lain atau drawer mobile terbuka, biarkan menutup terlebih dahulu
        const otherDialog = document.querySelector(
          '[role="dialog"]:not([data-quick-go="true"])'
        );
        const openDrawer = document.querySelector('[data-drawer-open="true"]');
        if (otherDialog || openDrawer) {
          return;
        }

        // 2. Jika fokus sedang di input/textarea/select, lepas fokus lebih dulu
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

        // 3. Toggle Quick-Go Palette
        e.preventDefault();
        setActiveIdx(0);
        setOpen(true);
        return;
      }

      if (!open) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (prev + 1) % actions.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) => (prev - 1 + actions.length) % actions.length);
      } else if (e.key === 'Enter') {
        const chosen = actions[activeIdx];
        if (chosen) {
          e.preventDefault();
          executeAction(chosen);
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [actions, activeIdx, executeAction, open]);

  const groups: Array<PaletteAction['group']> = [
    'Aksi Cepat',
    'Landing Page',
    'Ruang Kerja',
    'Autentikasi',
  ];

  return (
    <>
      {/* Indikator klik tipis di pojok kanan bawah desktop */}
      <button
        type="button"
        onClick={() => {
          setActiveIdx(0);
          setOpen(true);
        }}
        className="hidden md:inline-flex items-center gap-2 fixed bottom-4 right-4 z-30 px-3 py-1.5 rounded-full bg-obsidian/88 text-white/90 hover:text-white border border-white/15 backdrop-blur-md shadow-lg text-[11px] font-medium transition-colors"
        aria-label="Buka navigasi cepat dengan tombol Escape"
      >
        <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[10px] leading-none text-secondary-container">
          Esc
        </kbd>
        <span>Navigasi Cepat</span>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Navigasi Cepat Lumina Gate"
            data-quick-go="true"
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
            className="fixed inset-0 z-[65] flex items-start justify-center pt-[10vh] px-4 bg-obsidian/65 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="w-full max-w-xl rounded-2xl bg-obsidian text-white border border-obsidian-border shadow-2xl overflow-hidden flex flex-col max-h-[76vh]"
            >
              {/* Header Palette */}
              <div className="px-5 py-3.5 border-b border-obsidian-border flex items-center justify-between gap-3 bg-obsidian-card/80">
                <div className="flex items-center gap-3">
                  <LuminaGateWordmark variant="dark" compact size="sm" />
                  <span className="h-4 w-px bg-obsidian-border" aria-hidden="true" />
                  <span className="font-label text-label-sm text-slate-200">
                    Navigasi Cepat
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Tutup navigasi cepat"
                  className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Daftar Aksi & Rute */}
              <div className="p-3 overflow-y-auto flex flex-col gap-4" data-lenis-prevent>
                {groups.map((group) => {
                  const groupItems = actions.filter((a) => a.group === group);
                  return (
                    <div key={group} className="flex flex-col gap-1">
                      <span className="uppercase tracking-[0.12em] text-[10px] font-semibold text-slate-400 px-3 pb-1">
                        {group}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {groupItems.map((item) => {
                          const flatIdx = actions.findIndex((a) => a.id === item.id);
                          const isSelected = flatIdx === activeIdx;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onMouseEnter={() => setActiveIdx(flatIdx)}
                              onClick={() => executeAction(item)}
                              className={`text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                                isSelected
                                  ? 'bg-cobalt-bright/25 border border-cobalt-bright/60 text-white'
                                  : 'border border-transparent text-slate-200 hover:bg-white/5'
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
                                  <p className="font-label text-label-sm truncate">{item.label}</p>
                                  <p className="font-body text-[11px] text-slate-400 truncate">
                                    {item.description}
                                  </p>
                                </div>
                              </div>
                              {isSelected ? (
                                <CornerDownLeft className="w-3.5 h-3.5 text-secondary-container shrink-0" aria-hidden="true" />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer petunjuk keyboard */}
              <div className="px-5 py-2.5 border-t border-obsidian-border bg-obsidian-card/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                <span>↑ ↓ pilih · Enter buka</span>
                <span>Esc tutup</span>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
