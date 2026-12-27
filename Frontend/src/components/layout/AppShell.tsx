import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  BadgeCheck,
  ChevronDown,
  Inbox,
  Lock,
  LogOut,
  Menu,
  Power,
  RotateCcw,
  ScrollText,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';
import { LuminaGateLoader } from '@/components/ui/LuminaGateLoader';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useLenisScroll } from '@/hooks/useLenisScroll';
import { api, ApiError, type HealthResponse } from '@/lib/api';
import { EASE_EDITORIAL, SPRING_NAV } from '@/lib/motion';

const WorkspaceSyncContext = createContext<number>(0);

export function useWorkspaceRevision(): number {
  return useContext(WorkspaceSyncContext);
}

interface AppShellProps {
  children: ReactNode;
  onSystemChanged?: () => void;
}

const NAV_ITEMS = [
  { to: '/intent-studio', label: 'Intent Studio', icon: SlidersHorizontal, showBadge: false },
  { to: '/inbox', label: 'Inbox', icon: Inbox, showBadge: true },
  { to: '/observabilitas', label: 'Observabilitas', icon: Activity, showBadge: false },
  { to: '/ledger', label: 'Ledger', icon: ScrollText, showBadge: false },
  { to: '/consent', label: 'Consent', icon: UserCheck, showBadge: false },
] as const;

function getInitials(name?: string | null, role?: string | null): string {
  const source = (name || role || 'LG').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AppShell({ children, onSystemChanged }: AppShellProps) {
  useLenisScroll(true);
  const { user, runtimeMode, summary, refreshSummary, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const prefersReducedMotion = useReducedMotion();

  const [scrolled, setScrolled] = useState(false);
  const [farScrolled, setFarScrolled] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [measuredCompactWidth, setMeasuredCompactWidth] = useState(420);
  const [navHovered, setNavHovered] = useState(false);
  const [navFocused, setNavFocused] = useState(false);
  const [inTopZone, setInTopZone] = useState(false);
  const [pageControlFocused, setPageControlFocused] = useState(false);
  const [navCompact, setNavCompact] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [controlOpen, setControlOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; right: number }>({
    top: 68,
    right: 24,
  });
  const [modalMode, setModalMode] = useState<'none' | 'reset' | 'kill-on' | 'kill-off'>('none');
  const [actionBusy, setActionBusy] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [systemRevision, setSystemRevision] = useState(0);

  const controlBtnRef = useRef<HTMLButtonElement | null>(null);
  const controlPopoverRef = useRef<HTMLDivElement | null>(null);
  const compactMeasureRef = useRef<HTMLDivElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const hoverGraceTimerRef = useRef<number | null>(null);
  const topZoneRef = useRef(false);

  const safeExpandedWidth = Math.min(1180, Math.max(920, viewportWidth - 32));
  const safeCompactWidth = Math.max(
    360,
    Math.min(
      540,
      Number.isFinite(measuredCompactWidth) && measuredCompactWidth >= 300
        ? measuredCompactWidth
        : 420
    )
  );

  const measureControlButton = useCallback((el?: HTMLButtonElement | null) => {
    const target = el ?? controlBtnRef.current;
    if (!target || typeof window === 'undefined') return;
    const rect = target.getBoundingClientRect();
    setPopoverPos({
      top: Math.round(rect.bottom + 10),
      right: Math.max(16, Math.round(window.innerWidth - rect.right)),
    });
  }, []);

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

  useEffect(() => {
    function handleResize() {
      setViewportWidth(window.innerWidth);
    }
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
      if (hoverGraceTimerRef.current !== null) {
        window.clearTimeout(hoverGraceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = compactMeasureRef.current;
    if (!el || typeof window === 'undefined') return;
    const updateWidth = () => {
      const measured = Math.ceil(el.scrollWidth);
      if (Number.isFinite(measured) && measured >= 300) {
        setMeasuredCompactWidth(measured);
      }
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [safeExpandedWidth, pathname, summary?.pendingTotal, summary?.operationalStatus, user?.name, user?.role]);

  useEffect(() => {
    function handleScroll() {
      const y = window.scrollY;
      setScrolled(y > 20);
      setFarScrolled(y > 140);
    }
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    function handlePointerMove(e: MouseEvent) {
      const nearTop = e.clientY < 108;
      if (nearTop !== topZoneRef.current) {
        topZoneRef.current = nearTop;
        setInTopZone(nearTop);
        if (nearTop) {
          setNavCompact(false);
        }
      }
    }
    function isInteractiveFilterOrInput(el: Element | null): boolean {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) {
        return true;
      }
      if (el.getAttribute('aria-expanded') === 'true' || el.getAttribute('role') === 'listbox') {
        return true;
      }
      return false;
    }
    function handleFocusChange() {
      setPageControlFocused(isInteractiveFilterOrInput(document.activeElement));
    }
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    document.addEventListener('focusin', handleFocusChange);
    document.addEventListener('focusout', handleFocusChange);
    return () => {
      window.removeEventListener('mousemove', handlePointerMove);
      document.removeEventListener('focusin', handleFocusChange);
      document.removeEventListener('focusout', handleFocusChange);
    };
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setControlOpen(false);
    setNavCompact(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.dispatchEvent(new CustomEvent('lumina:lenis-resume'));
  }, [pathname]);

  useEffect(() => {
    if (!controlOpen && !mobileMenuOpen && modalMode === 'none') {
      window.dispatchEvent(new CustomEvent('lumina:lenis-resume'));
    }
  }, [controlOpen, mobileMenuOpen, modalMode]);

  useEffect(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }

    const hasBlockingOverlay = () =>
      Boolean(
        document.querySelector('[data-quick-go="true"], [role="dialog"], [role="listbox"]')
      );

    const keepExpanded =
      navHovered ||
      navFocused ||
      inTopZone ||
      pageControlFocused ||
      controlOpen ||
      mobileMenuOpen ||
      modalMode !== 'none';

    if (keepExpanded) {
      setNavCompact(false);
      return;
    }

    const delayMs = farScrolled ? 3500 : 6000;
    idleTimerRef.current = window.setTimeout(() => {
      if (!topZoneRef.current && !hasBlockingOverlay()) {
        setNavCompact(true);
      }
    }, delayMs);

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [
    navHovered,
    navFocused,
    inTopZone,
    pageControlFocused,
    controlOpen,
    mobileMenuOpen,
    modalMode,
    farScrolled,
    pathname,
  ]);

  useEffect(() => {
    if (!controlOpen) return;
    const frame = window.requestAnimationFrame(() => measureControlButton());
    function handleResize() {
      measureControlButton();
    }
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', handleResize);
    };
  }, [controlOpen, navCompact, measureControlButton]);

  useEffect(() => {
    if (!controlOpen && !mobileMenuOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setControlOpen(false);
        setMobileMenuOpen(false);
      }
    }
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        controlOpen &&
        !controlBtnRef.current?.contains(target) &&
        !controlPopoverRef.current?.contains(target)
      ) {
        setControlOpen(false);
      }
    }
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [controlOpen, mobileMenuOpen]);

  const isOwner = user?.role === 'Owner';
  const storeName = user?.storeName ?? summary?.storeName ?? 'Toko Sumber Pangan Jaya';
  const killSwitchActive = summary?.operationalStatus === 'beku';
  const autoPaused = summary?.operationalStatus === 'auto_pause';
  const isFrozen = killSwitchActive || autoPaused;
  const pendingCount = summary?.pendingTotal ?? 0;
  const initials = getInitials(user?.name, user?.role);

  function notifySystemChanged() {
    setSystemRevision((n) => n + 1);
    onSystemChanged?.();
  }

  function openQuickPalette() {
    setControlOpen(false);
    setMobileMenuOpen(false);
    window.dispatchEvent(new CustomEvent('lumina:open-quick-go'));
  }

  async function handleConfirmReset() {
    setActionBusy(true);
    try {
      const res = await api.resetDemo();
      await refreshSummary();
      notifySystemChanged();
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
      notifySystemChanged();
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
      notifySystemChanged();
      showToast(res.message, 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengakui Auto-Pause.', 'error');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLogout() {
    setControlOpen(false);
    setMobileMenuOpen(false);
    await logout();
    showToast('Anda telah keluar dari ruang kerja.', 'info');
    navigate('/login');
  }

  const runtimeLabel =
    runtimeMode === 'cloudflare-d1' ? 'Cloudflare D1 Edge' : 'Mode Lokal Edge';
  const engineLabel = health
    ? health.llm_key_configured
      ? `LLM Aktif · ${health.llm_model.split('/').pop() ?? 'LLM'}`
      : 'Parser Deterministik'
    : 'Memeriksa status...';

  const activeNav = NAV_ITEMS.find((item) => pathname.startsWith(item.to)) ?? NAV_ITEMS[0];
  const ActiveNavIcon = activeNav.icon;

  function toggleControlPopover(triggerEl: HTMLButtonElement) {
    controlBtnRef.current = triggerEl;
    setMobileMenuOpen(false);
    setNavCompact(false);
    measureControlButton(triggerEl);
    setControlOpen((prev) => !prev);
  }

  const controlPopoverPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {controlOpen ? (
              <motion.div
                ref={controlPopoverRef}
                role="menu"
                aria-label="Control Center Ruang Kerja"
                data-control-popover="true"
                data-lenis-prevent
                data-lenis-overlay-lock="true"
                style={{ top: popoverPos.top, right: popoverPos.right }}
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.08 }
                    : { duration: 0.18, ease: EASE_EDITORIAL }
                }
                className="fixed z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#FDFBF7]/[0.97] backdrop-blur-2xl backdrop-saturate-150 border border-[#D9CBC2] ring-1 ring-[#112250]/[0.06] shadow-[0_24px_64px_-16px_rgba(17,34,80,0.28),inset_0_1px_0_rgba(255,255,255,0.95)] p-4 flex flex-col gap-3.5 text-[#112250]"
              >
                {/* Identitas Sesi */}
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#D9CBC2]">
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-[#112250] truncate">
                      {user?.name ?? 'Pengelola Ruang Kerja'}
                    </p>
                    <p className="font-mono text-[11px] text-[#3C5070] truncate">
                      {user?.email ?? storeName}
                    </p>
                    <p className="font-body text-[11px] text-[#3C5070]/85 truncate mt-0.5">
                      {storeName}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[11px] shrink-0 ${
                      isOwner
                        ? 'bg-[#112250] text-[#F5F0E9]'
                        : 'bg-[#E8F3EE] text-[#114835]'
                    }`}
                  >
                    {isOwner ? (
                      <UserCog className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <BadgeCheck className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>{user?.role ?? 'Tamu'}</span>
                  </span>
                </div>

                {/* Info Runtime & Kebijakan */}
                <div className="rounded-xl bg-[#F5F0E9] border border-[#D9CBC2] p-3 flex flex-col gap-1.5 font-mono text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#3C5070]">Runtime</span>
                    <span className="text-[#112250] font-medium">{runtimeLabel}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#3C5070]">Mesin</span>
                    <span className="text-[#1B6B50] truncate max-w-[170px]">{engineLabel}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#3C5070]">Kebijakan</span>
                    <span className="text-[#112250] tabular-nums">
                      {summary?.activeVersion ?? 'v3'} · {summary?.gateLatencyP50 ?? 14} ms p50
                    </span>
                  </div>
                  {health?.simulation !== false ? (
                    <div className="pt-1">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F8F0DF] border border-[#D9CBC2] text-[#6E4B15] text-[10px]">
                        Mode Simulasi
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* Kontrol Sistem (RBAC Owner) */}
                <div className="flex flex-col gap-2">
                  <motion.button
                    whileTap={isOwner && !prefersReducedMotion ? { scale: 0.985 } : undefined}
                    type="button"
                    disabled={!isOwner}
                    title={isOwner ? 'Bekukan atau pulihkan eksekusi agen' : 'Khusus peran Owner'}
                    onClick={() => {
                      setControlOpen(false);
                      setModalMode(killSwitchActive ? 'kill-off' : 'kill-on');
                    }}
                    className={`min-h-[38px] w-full inline-flex items-center justify-between px-3.5 py-2 rounded-xl font-label text-label-sm transition-all duration-200 ${
                      !isOwner
                        ? 'bg-[#ECE5DC] text-[#3C5070]/60 border border-[#D9CBC2] cursor-not-allowed'
                        : killSwitchActive
                          ? 'bg-[#112250] text-[#F5F0E9] hover:bg-[#1B3370]'
                          : 'bg-tier-3 text-white hover:bg-error'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {isOwner ? (
                        <Power className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>{killSwitchActive ? 'Pulihkan Sistem' : 'Kill Switch Darurat'}</span>
                    </span>
                    {!isOwner ? <span className="font-mono text-[10px]">Owner</span> : null}
                  </motion.button>

                  <motion.button
                    whileTap={isOwner && !prefersReducedMotion ? { scale: 0.985 } : undefined}
                    type="button"
                    disabled={!isOwner}
                    title={
                      isOwner
                        ? 'Kembalikan dataset ruang kerja ke kondisi awal'
                        : 'Khusus peran Owner'
                    }
                    onClick={() => {
                      setControlOpen(false);
                      setModalMode('reset');
                    }}
                    className={`min-h-[38px] w-full inline-flex items-center justify-between px-3.5 py-2 rounded-xl border font-label text-label-sm transition-all duration-200 ${
                      isOwner
                        ? 'border-[#D9CBC2] bg-white text-[#112250] hover:bg-[#ECE5DC]'
                        : 'border-[#D9CBC2]/80 bg-[#ECE5DC] text-[#3C5070]/60 cursor-not-allowed'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {isOwner ? (
                        <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span>Reset Data Demo</span>
                    </span>
                    {!isOwner ? <span className="font-mono text-[10px]">Owner</span> : null}
                  </motion.button>
                </div>

                {/* Ganti Akun & Keluar */}
                <div className="pt-2 border-t border-[#D9CBC2] flex items-center justify-between gap-2">
                  <Link
                    to="/login"
                    onClick={() => setControlOpen(false)}
                    className="font-label text-label-sm text-[#112250] hover:underline px-1.5 py-1"
                  >
                    Ganti Akun
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[#3C5070] hover:text-tier-3 hover:bg-tier-3-container/60 font-label text-label-sm transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Keluar Sesi</span>
                  </button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>,
          document.body
        )
      : null;

  const mobileNavSheetPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {mobileMenuOpen ? (
              <div className="lg:hidden fixed inset-0 z-50" data-lenis-overlay-lock="true" data-drawer-open="true">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setMobileMenuOpen(false)}
                  className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
                  aria-hidden="true"
                />
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Navigasi dan Kontrol Ruang Kerja"
                  data-mobile-nav-sheet="true"
                  data-lenis-prevent
                  data-lenis-overlay-lock="true"
                  initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.08 }
                      : { duration: 0.28, ease: EASE_EDITORIAL }
                  }
                  className="fixed inset-x-0 bottom-0 z-10 rounded-t-3xl bg-[#FDFBF7]/[0.98] backdrop-blur-2xl border-t border-[#D9CBC2] text-[#112250] shadow-[0_-20px_60px_-15px_rgba(17,34,80,0.3)] max-h-[85dvh] overflow-y-auto px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col gap-4"
                >
                  {/* Drag Handle */}
                  <div className="w-10 h-1 rounded-full bg-[#D9CBC2] mx-auto shrink-0" aria-hidden="true" />

                  {/* Header Identitas & Status */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#D9CBC2]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-title text-title-md text-[#112250] truncate">
                          {user?.name ?? 'Pengelola Ruang Kerja'}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[11px] shrink-0 ${
                            isOwner
                              ? 'bg-[#112250] text-[#F5F0E9]'
                              : 'bg-[#E8F3EE] text-[#114835]'
                          }`}
                        >
                          {user?.role ?? 'Tamu'}
                        </span>
                      </div>
                      <p className="font-body text-[12px] text-[#3C5070] truncate mt-0.5">
                        {storeName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-2 font-mono text-[11px]">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ECE5DC] text-[#112250] tabular-nums">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isFrozen || health?.db_ok === false ? 'bg-tier-3' : 'bg-tier-1'
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            {isFrozen
                              ? killSwitchActive
                                ? 'KILL SWITCH'
                                : 'AUTO-PAUSE'
                              : `DB OK · ${summary?.gateLatencyP50 ?? 14} ms`}
                          </span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#ECE5DC] text-[#3C5070]">
                          {runtimeLabel}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-label="Tutup menu navigasi"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-[#ECE5DC] text-[#3C5070] hover:text-[#112250] shrink-0"
                    >
                      <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>

                  {/* 5 Rute Workspace (Tap Target >= 48px) */}
                  <nav className="flex flex-col gap-1.5" aria-label="Menu Mobile Ruang Kerja">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const isActive = pathname.startsWith(item.to);
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`min-h-[48px] flex items-center justify-between px-4 py-2.5 rounded-2xl font-label text-label-md transition-colors ${
                            isActive
                              ? 'bg-[#112250] text-[#F5F0E9]'
                              : 'bg-[#F5F0E9] text-[#112250] hover:bg-[#ECE5DC]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-3">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? 'text-[#E0C58F]' : 'text-[#3C5070]'
                              }`}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>{item.label}</span>
                          </span>
                          {item.showBadge ? (
                            <span
                              className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full font-mono text-[11px] tabular-nums ${
                                pendingCount > 0
                                  ? 'bg-tier-3 text-white'
                                  : isActive
                                    ? 'bg-white/20 text-white'
                                    : 'bg-[#D9CBC2] text-[#112250]'
                              }`}
                            >
                              {pendingCount}
                            </span>
                          ) : null}
                        </NavLink>
                      );
                    })}
                  </nav>

                  {/* Kontrol Sistem RBAC */}
                  <div className="pt-2 border-t border-[#D9CBC2] grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isOwner}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setModalMode(killSwitchActive ? 'kill-off' : 'kill-on');
                      }}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-label text-label-sm ${
                        !isOwner
                          ? 'bg-[#ECE5DC] text-[#3C5070]/60 border border-[#D9CBC2] cursor-not-allowed'
                          : killSwitchActive
                            ? 'bg-[#112250] text-[#F5F0E9]'
                            : 'bg-tier-3 text-white'
                      }`}
                    >
                      {isOwner ? (
                        <Power className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span className="truncate">{killSwitchActive ? 'Pulihkan' : 'Kill Switch'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isOwner}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setModalMode('reset');
                      }}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border font-label text-label-sm ${
                        isOwner
                          ? 'border-[#D9CBC2] bg-white text-[#112250]'
                          : 'border-[#D9CBC2]/80 bg-[#ECE5DC] text-[#3C5070]/60 cursor-not-allowed'
                      }`}
                    >
                      {isOwner ? (
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span className="truncate">Reset Demo</span>
                    </button>
                  </div>

                  {/* Footer Aksi Akun */}
                  <div className="pt-2 border-t border-[#D9CBC2] flex items-center justify-between gap-2">
                    <Link
                      to="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="min-h-[44px] inline-flex items-center px-2 font-label text-label-sm text-[#112250]"
                    >
                      Ganti Akun
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-[#3C5070] hover:text-tier-3 hover:bg-tier-3-container/60 font-label text-label-sm"
                    >
                      <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Keluar Sesi</span>
                    </button>
                  </div>
                </motion.div>
              </div>
            ) : null}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <WorkspaceSyncContext.Provider value={systemRevision}>
      <div className="min-h-screen bg-[#F5F0E9] text-[#112250] flex flex-col">
        {/* Fixed Floating Glass Top Navbar (Zero CLS saat morphing idle-compact <-> expanded) */}
        <header className="fixed top-3 inset-x-0 z-40 px-4 sm:px-6 pointer-events-none">
          {/* Desktop Single-Shell Fixed-Center Glass Capsule (Zero FLIP scaleX, Zero Overlap) */}
          <div className="hidden lg:flex justify-center">
            <motion.nav
              aria-label="Menu Utama Ruang Kerja"
              data-nav-mode={navCompact ? 'compact' : 'expanded'}
              initial={false}
              animate={{ width: navCompact ? safeCompactWidth : safeExpandedWidth }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.01 }
                  : { duration: 0.36, ease: EASE_EDITORIAL }
              }
              onMouseEnter={() => {
                if (hoverGraceTimerRef.current !== null) {
                  window.clearTimeout(hoverGraceTimerRef.current);
                  hoverGraceTimerRef.current = null;
                }
                setNavHovered(true);
                setNavCompact(false);
              }}
              onMouseLeave={() => {
                if (hoverGraceTimerRef.current !== null) {
                  window.clearTimeout(hoverGraceTimerRef.current);
                }
                hoverGraceTimerRef.current = window.setTimeout(() => {
                  hoverGraceTimerRef.current = null;
                  setNavHovered(false);
                }, 450);
              }}
              onFocusCapture={() => {
                setNavFocused(true);
                setNavCompact(false);
              }}
              onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setNavFocused(false);
                }
              }}
              className={`relative isolate h-[56px] rounded-full overflow-hidden pointer-events-auto bg-[#112250]/[0.92] backdrop-blur-2xl backdrop-saturate-150 border border-[#E0C58F]/[0.22] ring-1 ring-white/[0.08] text-[#F5F0E9] ${
                scrolled
                  ? 'shadow-[0_18px_44px_-12px_rgba(17,34,80,0.52),inset_0_1px_0_rgba(224,197,143,0.16)]'
                  : 'shadow-[0_16px_40px_-14px_rgba(17,34,80,0.42),inset_0_1px_0_rgba(224,197,143,0.14)]'
              }`}
            >
              {/* Lapisan 1: Expanded Layer (stacking & pointer-events terkunci satu pintu di wrapper) */}
              <div
                aria-hidden={navCompact}
                style={{ width: safeExpandedWidth }}
                className={`absolute inset-y-0 left-1/2 -translate-x-1/2 ${
                  navCompact
                    ? 'z-0 pointer-events-none [&_*]:pointer-events-none'
                    : 'z-20 pointer-events-auto'
                }`}
              >
                <motion.div
                  data-nav-layer="expanded"
                  initial={false}
                  animate={
                    navCompact
                      ? { opacity: 0, scale: 0.985, transitionEnd: { visibility: 'hidden' } }
                      : { opacity: 1, scale: 1, visibility: 'visible' }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : navCompact
                        ? { duration: 0.11, delay: 0, ease: [0.4, 0, 1, 1] }
                        : { duration: 0.24, delay: 0.11, ease: EASE_EDITORIAL }
                  }
                  className="h-full w-full flex items-center justify-between gap-3 px-4 whitespace-nowrap"
                >
                  {/* Zona Kiri: Brand */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <Link
                      to="/"
                      tabIndex={navCompact ? -1 : 0}
                      className="inline-flex items-center shrink-0 py-0.5 rounded-lg hover:opacity-90 transition-opacity focus-visible:ring-2 focus-visible:ring-[#E0C58F]/50 focus-visible:ring-offset-1 focus-visible:ring-offset-[#112250]"
                    >
                      <LuminaGateWordmark variant="dark" size="sm" />
                    </Link>
                  </div>

                  {/* Zona Tengah: Royal Sapphire Nav Track + Active Pill beraksen Quicksand */}
                  <div className="flex items-center gap-0.5 p-1 rounded-full bg-[#0C193B]/65 border border-[#3C5070]/60 shrink-0">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const isActive = pathname.startsWith(item.to);
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          tabIndex={navCompact ? -1 : 0}
                          data-nav-item={item.to}
                          className={`relative min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-sm whitespace-nowrap transition-colors duration-200 ease-out focus-visible:ring-2 focus-visible:ring-[#E0C58F]/50 focus-visible:ring-offset-1 focus-visible:ring-offset-[#112250] ${
                            isActive
                              ? 'text-white font-semibold'
                              : 'text-[#F5F0E9]/80 hover:text-white'
                          }`}
                        >
                          {isActive ? (
                            <motion.span
                              layoutId="workspaceGlassPill"
                              transition={
                                prefersReducedMotion ? { duration: 0.01 } : SPRING_NAV
                              }
                              className="absolute inset-0 rounded-full bg-[#3C5070]/65 border border-[#E0C58F]/35 shadow-[inset_0_-2px_0_#E0C58F,0_2px_10px_-2px_rgba(12,25,59,0.45)]"
                              aria-hidden="true"
                            />
                          ) : null}
                          <Icon
                            className={`relative z-10 w-3.5 h-3.5 shrink-0 transition-colors duration-200 ${
                              isActive ? 'text-[#E0C58F]' : 'text-[#C4CEDF]'
                            }`}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="relative z-10">{item.label}</span>
                          {item.showBadge ? (
                            <span
                              className={`relative z-10 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full font-mono text-[11px] tabular-nums ${
                                pendingCount > 0
                                  ? 'bg-[#992634] text-white'
                                  : 'bg-[#0C193B]/80 text-[#F5F0E9]'
                              }`}
                            >
                              {pendingCount}
                            </span>
                          ) : null}
                        </NavLink>
                      );
                    })}
                  </div>

                  {/* Zona Kanan: Telemetri + Command Palette + Control Center */}
                  <div className="flex items-center gap-2 shrink-0">
                    {isFrozen ? (
                      <span
                        data-nav-telemetry="true"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-[#992634]/70 bg-[#992634]/25 text-[#F8E8EA] font-mono text-[11px] font-semibold tabular-nums"
                        title="Eksekusi agen sedang dibekukan"
                      >
                        <span className="w-2 h-2 rounded-full bg-[#F87171]" aria-hidden="true" />
                        <span>{killSwitchActive ? 'KILL SWITCH' : 'AUTO-PAUSE'}</span>
                      </span>
                    ) : (
                      <span
                        data-nav-telemetry="true"
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#3C5070]/70 bg-[#182C61]/80 font-mono text-[11px] text-[#F5F0E9] tabular-nums"
                        title="Status database dan latensi gerbang p50"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              health?.db_ok === false ? 'bg-[#F87171]' : 'bg-[#4ADE80]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{health?.db_ok === false ? 'DB OFF' : 'DB OK'}</span>
                        </span>
                        <span className="h-3 w-px bg-[#3C5070]" aria-hidden="true" />
                        <span className="text-[#E0C58F] font-medium">
                          {summary?.gateLatencyP50 ?? 14} ms
                        </span>
                      </span>
                    )}

                    <motion.button
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                      type="button"
                      tabIndex={navCompact ? -1 : 0}
                      onClick={openQuickPalette}
                      aria-label="Buka navigasi cepat (Command K)"
                      title="Navigasi Cepat (⌘K atau Esc)"
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-[#3C5070]/70 bg-[#182C61]/75 hover:bg-[#3C5070]/60 hover:border-[#E0C58F]/45 text-[#F5F0E9]/85 hover:text-white transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-[#E0C58F]/50 focus-visible:ring-offset-1 focus-visible:ring-offset-[#112250]"
                    >
                      <Search className="w-3.5 h-3.5 text-[#E0C58F]" strokeWidth={1.75} aria-hidden="true" />
                      <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#0C193B] border border-[#3C5070] text-[#E0C58F] leading-none">
                        ⌘K
                      </kbd>
                    </motion.button>

                    <motion.button
                      ref={controlBtnRef}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                      type="button"
                      tabIndex={navCompact ? -1 : 0}
                      aria-expanded={controlOpen}
                      aria-haspopup="menu"
                      aria-label="Buka Control Center dan akun"
                      onClick={(e) => toggleControlPopover(e.currentTarget)}
                      className={`min-h-[36px] inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-[#E0C58F]/50 focus-visible:ring-offset-1 focus-visible:ring-offset-[#112250] ${
                        controlOpen
                          ? 'border-[#E0C58F]/65 bg-[#3C5070]/70 shadow-sm'
                          : 'border-[#3C5070]/70 bg-[#182C61]/75 hover:bg-[#3C5070]/60 hover:border-[#E0C58F]/45'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-mono text-[11px] font-semibold ${
                          isOwner ? 'bg-[#E0C58F] text-[#112250]' : 'bg-[#3C5070] text-[#F5F0E9]'
                        }`}
                      >
                        {initials}
                      </span>
                      <span className="font-label text-label-sm text-[#F5F0E9]">
                        {user?.role ?? 'Tamu'}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[#C4CEDF] transition-transform duration-200 ${
                          controlOpen ? 'rotate-180 text-[#E0C58F]' : ''
                        }`}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </motion.button>
                  </div>
                </motion.div>
              </div>

              {/* Lapisan 2: Compact Layer (terkunci 0% pointer-events saat non-aktif) */}
              <div
                aria-hidden={!navCompact}
                className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-max ${
                  navCompact
                    ? 'z-20 pointer-events-auto'
                    : 'z-0 pointer-events-none [&_*]:pointer-events-none'
                }`}
              >
                <motion.div
                  ref={compactMeasureRef}
                  data-nav-layer="compact"
                  initial={false}
                  animate={
                    navCompact
                      ? { opacity: 1, scale: 1, visibility: 'visible' }
                      : { opacity: 0, scale: 0.97, transitionEnd: { visibility: 'hidden' } }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : navCompact
                        ? { duration: 0.22, delay: 0.13, ease: EASE_EDITORIAL }
                        : { duration: 0.1, delay: 0, ease: [0.4, 0, 1, 1] }
                  }
                  className="h-full w-max flex items-center justify-center gap-3 px-4 whitespace-nowrap"
                >
                  <Link
                    to="/"
                    tabIndex={navCompact ? 0 : -1}
                    className="inline-flex items-center shrink-0 py-0.5 rounded-lg hover:opacity-90 transition-opacity focus-visible:ring-2 focus-visible:ring-[#E0C58F]/50 focus-visible:ring-offset-1 focus-visible:ring-offset-[#112250]"
                  >
                    <LuminaGateWordmark variant="dark" size="sm" />
                  </Link>

                  <span className="h-4 w-px bg-[#3C5070]/80 shrink-0" aria-hidden="true" />

                  <button
                    type="button"
                    tabIndex={navCompact ? 0 : -1}
                    onClick={() => setNavCompact(false)}
                    title="Klik atau arahkan kursor untuk menampilkan semua menu"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#182C61]/85 border border-[#3C5070]/75 font-label text-label-sm text-[#F5F0E9] hover:bg-[#3C5070]/65 transition-colors whitespace-nowrap"
                  >
                    <ActiveNavIcon
                      className="w-3.5 h-3.5 text-[#E0C58F] shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{activeNav.label}</span>
                    {pendingCount > 0 ? (
                      <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#992634] text-white font-mono text-[10px] tabular-nums">
                        {pendingCount}
                      </span>
                    ) : null}
                  </button>

                  <span className="h-4 w-px bg-[#3C5070]/80 shrink-0" aria-hidden="true" />

                  <span
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#F5F0E9] tabular-nums shrink-0"
                    title={
                      isFrozen
                        ? 'Eksekusi agen dibekukan'
                        : `DB OK · ${summary?.gateLatencyP50 ?? 14} ms`
                    }
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isFrozen || health?.db_ok === false ? 'bg-[#F87171]' : 'bg-[#4ADE80]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{isFrozen ? (killSwitchActive ? 'KS' : 'AP') : 'DB'}</span>
                  </span>

                  <button
                    type="button"
                    tabIndex={navCompact ? 0 : -1}
                    onClick={openQuickPalette}
                    aria-label="Buka navigasi cepat (Command K)"
                    title="Navigasi Cepat (⌘K)"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[#3C5070]/70 bg-[#182C61]/80 hover:bg-[#3C5070]/65 text-[#F5F0E9] transition-all duration-150 shrink-0"
                  >
                    <Search className="w-3 h-3 text-[#E0C58F]" strokeWidth={1.75} aria-hidden="true" />
                    <kbd className="font-mono text-[10px] text-[#E0C58F] leading-none">⌘K</kbd>
                  </button>

                  <button
                    type="button"
                    tabIndex={navCompact ? 0 : -1}
                    aria-expanded={controlOpen}
                    aria-haspopup="menu"
                    aria-label="Buka Control Center dan akun"
                    onClick={(e) => toggleControlPopover(e.currentTarget)}
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center font-mono text-[11px] font-semibold shadow-sm hover:opacity-95 transition-opacity focus-visible:ring-2 focus-visible:ring-[#E0C58F]/50 shrink-0 ${
                      isOwner ? 'bg-[#E0C58F] text-[#112250]' : 'bg-[#3C5070] text-[#F5F0E9]'
                    }`}
                  >
                    {initials}
                  </button>
                </motion.div>
              </div>
            </motion.nav>
          </div>

          {/* Mobile Floating Royal Blue Top Pill (< lg) - 3 zona bersih, tap target >= 44px */}
          <div className="lg:hidden pointer-events-auto h-[52px] mx-1 rounded-full px-2.5 bg-[#112250]/[0.92] backdrop-blur-xl border border-[#E0C58F]/[0.22] ring-1 ring-white/[0.08] shadow-[0_12px_32px_-10px_rgba(17,34,80,0.45)] text-[#F5F0E9] flex items-center justify-between gap-2">
            {/* Kiri: Logo ringkas + Nama Halaman Aktif */}
            <div className="flex items-center gap-2 min-w-0 pl-1">
              <Link
                to="/"
                className="inline-flex items-center shrink-0 min-h-[40px] rounded-full hover:opacity-90 transition-opacity"
              >
                <LuminaGateWordmark variant="dark" compact size="sm" />
              </Link>
              <span className="h-4 w-px bg-[#3C5070]/80 shrink-0" aria-hidden="true" />
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <ActiveNavIcon
                  className="w-3.5 h-3.5 text-[#E0C58F] shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="font-label text-label-sm text-[#F5F0E9] truncate">
                  {activeNav.label}
                </span>
                {pendingCount > 0 ? (
                  <span
                    className="w-2 h-2 rounded-full bg-[#F87171] shrink-0"
                    title={`${pendingCount} antrean menunggu`}
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            </div>

            {/* Kanan: Search mungil + Tombol Menu/Akun Bottom Sheet */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={openQuickPalette}
                aria-label="Buka navigasi cepat (Command K)"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full text-[#E0C58F] hover:bg-[#3C5070]/50 transition-colors"
              >
                <Search className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setControlOpen(false);
                  setMobileMenuOpen((prev) => !prev);
                }}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                className="min-h-[44px] inline-flex items-center gap-1.5 pl-1.5 pr-2.5 rounded-full border border-[#3C5070]/75 bg-[#182C61]/85 text-[#F5F0E9] hover:bg-[#3C5070]/60 transition-colors"
              >
                <span
                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center font-mono text-[11px] font-semibold ${
                    isOwner ? 'bg-[#E0C58F] text-[#112250]' : 'bg-[#3C5070] text-[#F5F0E9]'
                  }`}
                >
                  {initials}
                </span>
                {mobileMenuOpen ? (
                  <X className="w-4 h-4 text-[#E0C58F]" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Menu className="w-4 h-4 text-[#F5F0E9]" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Portal Control Center Popover & Mobile Navigation Bottom Sheet */}
        {controlPopoverPortal}
        {mobileNavSheetPortal}

        {/* Area Konten Utama Proporsional (fixed top clearance agar CLS = 0) */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 pt-20 sm:pt-[84px] pb-14">
          {killSwitchActive ? (
            <div
              role="alert"
              className="bg-tier-3 text-on-tier-3 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 mb-6 shadow-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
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
                  className="min-h-[38px] px-4 py-1.5 rounded-full bg-white text-tier-3 font-label text-label-sm hover:bg-slate-100 shrink-0"
                >
                  Pulihkan Sistem
                </button>
              ) : (
                <span className="font-mono text-mono-sm px-3 py-1 rounded-full bg-[#112250]/30">
                  Menunggu Owner
                </span>
              )}
            </div>
          ) : autoPaused ? (
            <div
              role="alert"
              className="bg-tier-3-container border border-tier-3/40 text-on-tier-3-container rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 mb-6"
            >
              <div className="flex items-center gap-3 min-w-0">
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
                <span className="font-mono text-mono-sm px-3 py-1 rounded-full bg-white border border-tier-3/30">
                  Khusus Owner
                </span>
              )}
            </div>
          ) : null}

          <motion.div
            key={pathname}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0.01 }
                : { duration: 0.24, ease: EASE_EDITORIAL }
            }
          >
            {children}
          </motion.div>
        </main>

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
    </WorkspaceSyncContext.Provider>
  );
}
