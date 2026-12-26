import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  BadgeCheck,
  ChevronRight,
  Inbox,
  LogOut,
  Menu,
  Power,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  Store,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';
import { LuminaGateLoader } from '@/components/ui/LuminaGateLoader';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, ApiError, type HealthResponse } from '@/lib/api';
import { EASE_EDITORIAL, SPRING_NAV } from '@/lib/motion';

interface AppShellProps {
  children: ReactNode;
  onSystemChanged?: () => void;
}

const NAV_ITEMS = [
  { to: '/intent-studio', label: 'Intent Studio', icon: SlidersHorizontal, showBadge: false },
  { to: '/inbox', label: 'Inbox Tinjauan', icon: Inbox, showBadge: true },
  { to: '/observabilitas', label: 'Observabilitas', icon: Activity, showBadge: false },
  { to: '/ledger', label: 'Scope Ledger', icon: ScrollText, showBadge: false },
  { to: '/consent', label: 'Consent Pelanggan', icon: UserCheck, showBadge: false },
] as const;

export function AppShell({ children, onSystemChanged }: AppShellProps) {
  const { user, runtimeMode, summary, refreshSummary, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const prefersReducedMotion = useReducedMotion();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'none' | 'reset' | 'kill-on' | 'kill-off'>('none');
  const [actionBusy, setActionBusy] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const isOwner = user?.role === 'Owner';
  const storeName = user?.storeName ?? summary?.storeName ?? 'Toko Sumber Pangan Jaya';
  const killSwitchActive = summary?.operationalStatus === 'beku';
  const autoPaused = summary?.operationalStatus === 'auto_pause';
  const isFrozen = killSwitchActive || autoPaused;
  const pendingCount = summary?.pendingTotal ?? 0;

  const activeNavLabel =
    NAV_ITEMS.find((item) => pathname.startsWith(item.to))?.label ?? 'Ruang Kerja';

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDrawerOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function handleConfirmReset() {
    setActionBusy(true);
    try {
      const res = await api.resetDemo();
      await refreshSummary();
      onSystemChanged?.();
      showToast(res.message, 'info');
      setModalMode('none');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.code === 'RESET_DEMO_DISABLED')) {
        showToast('Reset otomatis dikunci pada mode produksi ketat (ALLOW_DEMO_LOGIN=false).', 'info');
        setModalMode('none');
      } else {
        showToast(err instanceof Error ? err.message : 'Gagal mereset demo.', 'error');
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleConfirmKillSwitch(reason: string) {
    setActionBusy(true);
    try {
      const activate = modalMode === 'kill-on';
      const res = await api.toggleKillSwitch(activate, reason);
      await refreshSummary();
      onSystemChanged?.();
      showToast(res.message, activate ? 'warn' : 'ok');
      setModalMode('none');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah Kill Switch.', 'error');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAckAutoPause() {
    setActionBusy(true);
    try {
      const res = await api.acknowledgeAutoPause();
      await refreshSummary();
      onSystemChanged?.();
      showToast(res.message, 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengakui Auto-Pause.', 'error');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLogout() {
    await logout();
    showToast('Anda telah keluar dari ruang kerja.', 'info');
    navigate('/login');
  }

  const statusLabel = killSwitchActive ? 'Dibekukan' : autoPaused ? 'Auto-Pause' : 'Operasional';
  const statusClass = isFrozen
    ? 'bg-tier-3-container text-on-tier-3-container'
    : 'bg-tier-1-container text-on-tier-1-container';
  const dotClass = isFrozen ? 'bg-tier-3' : 'bg-tier-1';

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full gap-6">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2.5 px-1">
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/"
              onClick={() => setDrawerOpen(false)}
              className="inline-flex items-center whitespace-nowrap py-1"
            >
              <LuminaGateWordmark variant="light" size="md" />
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup menu navigasi"
              className="lg:hidden p-1.5 rounded text-on-surface-variant hover:bg-surface-container-low"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <span
            title={storeName}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low font-label text-label-sm text-on-surface-variant max-w-full"
          >
            <Store className="w-3.5 h-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{storeName}</span>
          </span>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Menu Utama Ruang Kerja">
          <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-outline px-3 mb-1">
            Menu Utama
          </span>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setDrawerOpen(false)}
                className={`relative min-h-[42px] flex items-center justify-between px-3.5 py-2 rounded-full font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                  isActive
                    ? 'text-white'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                {isActive ? (
                  <motion.span
                    layoutId="workspaceNavActive"
                    transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_NAV}
                    className="absolute inset-0 rounded-full bg-obsidian"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative z-10 inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.showBadge ? (
                  <span
                    className={`relative z-10 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full font-label text-label-sm tabular-nums ${
                      pendingCount > 0
                        ? 'bg-tier-3 text-on-tier-3'
                        : isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {pendingCount}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-2.5 pt-4 border-t border-outline-variant">
        <div className="flex flex-col gap-1.5 px-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-secondary truncate">
              {health
                ? health.llm_key_configured
                  ? `LLM Aktif · ${health.llm_model.split('/').pop() ?? 'LLM'}`
                  : 'Parser Deterministik'
                : 'Memeriksa status...'}
            </span>
            <span
              className={`font-mono text-[10px] px-2 py-0.5 rounded shrink-0 ${
                health
                  ? health.db_ok
                    ? 'bg-tier-1-container text-on-tier-1-container'
                    : 'bg-tier-3-container text-on-tier-3-container'
                  : 'bg-surface-container-low text-on-surface-variant'
              }`}
            >
              {health ? (health.db_ok ? 'DB OK' : 'DB OFF') : runtimeMode === 'cloudflare-d1' ? 'D1 EDGE' : 'LOKAL'}
            </span>
          </div>
          {health?.simulation !== false ? (
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-tier-2-container/70 text-on-tier-2-container w-fit">
              Mode Simulasi
            </span>
          ) : null}
        </div>

        <button
          type="button"
          disabled={!isOwner}
          onClick={() => setModalMode('reset')}
          title={isOwner ? 'Kembalikan dataset ruang kerja ke kondisi awal' : 'Khusus peran Owner'}
          className={`min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border border-outline-variant font-label text-label-sm transition-colors ${
            isOwner
              ? 'bg-surface-container-low text-on-surface hover:bg-surface-container'
              : 'bg-surface-container-low text-outline opacity-70'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Data Demo</span>
        </button>

        <div className="flex items-center justify-between gap-2">
          <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full whitespace-nowrap ${statusClass}`}>
            <span className={`w-2 h-2 rounded-full ${dotClass}`} aria-hidden="true" />
            <span className="font-label text-label-sm">{statusLabel}</span>
          </div>
          <Link
            to="/login"
            title="Ganti akun atau peran"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low whitespace-nowrap"
          >
            {isOwner ? (
              <UserCog className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            ) : (
              <BadgeCheck className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
            )}
            <span className="font-label text-label-sm">{user?.role ?? 'Tamu'}</span>
          </Link>
        </div>

        <button
          type="button"
          disabled={!isOwner}
          onClick={() => setModalMode(killSwitchActive ? 'kill-off' : 'kill-on')}
          className={`min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full font-label text-label-md transition-colors whitespace-nowrap ${
            !isOwner
              ? 'bg-surface-container text-outline'
              : killSwitchActive
                ? 'bg-obsidian text-on-obsidian hover:bg-primary'
                : 'bg-tier-3 text-on-tier-3 hover:bg-error'
          }`}
        >
          <Power className="w-4 h-4" aria-hidden="true" />
          <span>{killSwitchActive ? 'Pulihkan Sistem' : 'Kill Switch'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="min-h-[36px] w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low font-label text-label-sm transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Keluar Sesi</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col lg:flex-row">
      {/* Header Mobile */}
      <header className="lg:hidden sticky top-0 z-30 bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline-variant px-4 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Buka menu navigasi"
            className="p-2 -ml-1.5 rounded hover:bg-surface-container-low text-on-surface"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <LuminaGateWordmark variant="light" compact size="sm" className="shrink-0" />
          <span className="h-4 w-px bg-outline-variant shrink-0" aria-hidden="true" />
          <span className="font-body text-[12px] text-on-surface-variant truncate min-w-0">
            {storeName}
          </span>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-label-sm font-label shrink-0 ${statusClass}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
          {killSwitchActive ? 'Beku' : autoPaused ? 'Pause' : (user?.role ?? '-')}
        </span>
      </header>

      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-surface-container-lowest border-r border-outline-variant p-5 sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Drawer Mobile */}
      <AnimatePresence>
        {drawerOpen ? (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="lg:hidden fixed inset-0 z-40 bg-obsidian/60"
            />
            <motion.aside
              data-lenis-prevent
              data-drawer-open="true"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="lg:hidden fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-surface-container-lowest border-r border-outline-variant p-5 overflow-y-auto"
            >
              {sidebarContent}
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      {/* Area Kerja Utama */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Bar (Desktop) */}
        <header className="hidden lg:flex sticky top-0 z-20 h-14 px-page-margin bg-white/85 backdrop-blur-md border-b border-outline-variant items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-body-sm min-w-0">
            <span className="text-outline truncate max-w-[220px]">{storeName}</span>
            <ChevronRight className="w-3.5 h-3.5 text-outline shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md text-on-surface truncate">{activeNavLabel}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-mono text-[10px] px-2.5 py-1 rounded-full bg-tier-2-container/75 text-on-tier-2-container border border-tier-2/20">
              Mode Simulasi
            </span>
            <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant tabular-nums">
              {summary?.activeVersion ?? 'v3'} · {summary?.gateLatencyP50 ?? 14} ms p50
            </span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-label-sm ${statusClass}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
              {statusLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-outline-variant bg-white font-label text-label-sm text-on-surface">
              {isOwner ? (
                <UserCog className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              ) : (
                <BadgeCheck className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
              )}
              <span>{user?.role ?? '-'}</span>
            </span>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-page-margin py-6 sm:py-8">
          {killSwitchActive ? (
            <div
              role="alert"
              className="bg-tier-3 text-on-tier-3 rounded-xl p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-lg"
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <Power className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-label text-label-md">
                    Kill Switch Aktif: seluruh eksekusi agen dibekukan
                  </p>
                  <p className="font-body text-body-sm opacity-90">
                    Tidak ada PO atau pesan pelanggan yang dapat dieksekusi sampai Owner memulihkan sistem.
                  </p>
                </div>
              </div>
              {isOwner ? (
                <button
                  type="button"
                  onClick={() => setModalMode('kill-off')}
                  className="min-h-[38px] px-4 py-1.5 rounded-full bg-surface-container-lowest text-tier-3 font-label text-label-sm hover:bg-surface-container-low shrink-0"
                >
                  Pulihkan Sistem
                </button>
              ) : (
                <span className="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-obsidian/30">
                  Menunggu Owner
                </span>
              )}
            </div>
          ) : autoPaused ? (
            <div
              role="alert"
              className="bg-tier-3-container border border-tier-3/40 text-on-tier-3-container rounded-xl p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-lg"
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <ShieldAlert className="w-5 h-5 text-tier-3 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-label text-label-md">
                    Auto-Pause Aktif: batas blokir beruntun tercapai
                  </p>
                  <p className="font-body text-body-sm">
                    Pre-Action Gate membekukan agen otomatis. Owner wajib mengakui insiden sebelum melanjutkan.
                  </p>
                </div>
              </div>
              {isOwner ? (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleAckAutoPause()}
                  className="min-h-[38px] px-4 py-1.5 rounded-full bg-tier-3 text-on-tier-3 font-label text-label-sm hover:bg-error shrink-0"
                >
                  {actionBusy ? 'Memproses...' : 'Akui & Reset (Owner)'}
                </button>
              ) : (
                <span className="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-surface-container-lowest border border-tier-3/30">
                  Khusus Owner
                </span>
              )}
            </div>
          ) : null}

          <motion.div
            key={pathname}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0.01 }
                : { duration: 0.22, ease: EASE_EDITORIAL }
            }
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Modal Reset Demo */}
      <ConfirmModal
        open={modalMode === 'reset'}
        title="Reset Data Demo?"
        body="Seluruh perubahan aturan, keputusan Inbox, profil consent, dan log baru akan dikembalikan ke preset awal ruang kerja (v3, 3 antrean, 4 profil)."
        confirmText="Ya, Reset Data"
        busy={actionBusy}
        onCancel={() => setModalMode('none')}
        onConfirm={handleConfirmReset}
      />

      {/* Modal Kill Switch */}
      <ConfirmModal
        open={modalMode === 'kill-on'}
        title="Aktifkan Kill Switch Darurat?"
        body="Tindakan ini membekukan seluruh eksekusi agen secara seketika dan menulis entri KILL_SWITCH_ACTIVATED ke Scope Ledger."
        inputLabel="Alasan Penghentian (Wajib)"
        inputPlaceholder="Contoh: Anomali lonjakan harga pemasok / audit mendadak"
        defaultValue="Penghentian darurat oleh Owner"
        inputRequired
        danger
        confirmText="Aktifkan Kill Switch"
        busy={actionBusy}
        onCancel={() => setModalMode('none')}
        onConfirm={handleConfirmKillSwitch}
      />

      <ConfirmModal
        open={modalMode === 'kill-off'}
        title="Pulihkan Sistem dari Kill Switch?"
        body="Agen AI akan kembali diizinkan menyiapkan draf sesuai aturan aktif dan Consent Gate."
        confirmText="Pulihkan Sistem"
        busy={actionBusy}
        onCancel={() => setModalMode('none')}
        onConfirm={() => handleConfirmKillSwitch('')}
      />

      {actionBusy && modalMode === 'reset' ? (
        <LuminaGateLoader overlay label="Mengembalikan data ruang kerja..." />
      ) : null}
    </div>
  );
}
