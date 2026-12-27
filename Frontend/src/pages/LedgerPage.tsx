import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { LedgerEntry } from '@shared/policy-engine/types';
import { formatIDR, formatJakartaIsoDate, shortHash } from '@shared/policy-engine/router';
import { useWorkspaceRevision } from '@/components/layout/AppShell';
import { GlassSelect, type GlassSelectOption } from '@/components/ui/GlassSelect';
import { InlineFeedback, type InlineFeedbackState } from '@/components/ui/InlineFeedback';
import { LuminaGateLoader } from '@/components/ui/LuminaGateLoader';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { LedgerSkeleton } from '@/components/ui/Skeletons';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type LedgerListResponse } from '@/lib/api';
import { EASE_EDITORIAL, SPRING_NAV } from '@/lib/motion';

const ATTR_OPTIONS: GlassSelectOption[] = [
  { value: 'all', label: 'Semua Atribusi' },
  { value: 'ai', label: 'Draf AI' },
  { value: 'staff', label: 'Edit Staf' },
  { value: 'owner', label: 'Owner' },
  { value: 'system', label: 'Sistem Deterministik' },
];

const EVENT_OPTIONS: GlassSelectOption[] = [
  { value: 'all', label: 'Semua Peristiwa' },
  { value: 'intent_activated', label: 'Aturan Diaktifkan', hint: 'Versi kebijakan baru' },
  { value: 'pre_action_check', label: 'Pemeriksaan Gerbang', hint: 'Evaluasi 3-Tier & eksekusi' },
  { value: 'blocked', label: 'Aksi Diblokir', hint: 'Ditahan gerbang / ditolak' },
  { value: 'consent_revoked', label: 'Izin Dicabut (Opt-Out)', hint: 'Pelindungan UU PDP' },
  { value: 'consent_renewed', label: 'Izin Diperbarui', hint: 'Re-consent tertulis' },
  { value: 'kill_switch', label: 'Kill Switch Aktif', hint: 'Pembekuan darurat Owner' },
  { value: 'user_registered', label: 'Pendaftaran Akun', hint: 'Akun ruang kerja baru' },
  { value: 'oauth_login', label: 'Login SSO Eksternal', hint: 'Autentikasi pihak ketiga' },
];

const ACTION_TITLE_MAP: Record<string, string> = {
  STOCK_SIMULATION_UPDATED: 'Pembaruan Stok Simulasi',
  INTENT_ACTIVATED: 'Aktivasi Aturan Kebijakan',
  POLICY_ACTIVATED: 'Aktivasi Aturan Kebijakan',
  POLICY_UPDATED: 'Pembaruan Kebijakan',
  CONSENT_REVOKED: 'Pencabutan Izin (Opt-Out)',
  CONSENT_RENEWED: 'Pembaruan Izin Tertulis',
  CUSTOMER_REDACTED: 'Redaksi Data Pelanggan',
  TIER3_EXPIRED: 'Kedaluwarsa Tier 3 (Aman)',
  AGENT_DRAFT_BLOCKED: 'Draf Agen Diblokir Gerbang',
  AGENT_DRAFT_BLOCK: 'Draf Agen Diblokir Gerbang',
  AGENT_DRAFT_TIER1: 'Draf Agen Lolos Tier 1',
  AGENT_DRAFT_TIER2: 'Draf Agen Masuk Tinjauan Tier 2',
  AGENT_DRAFT_TIER3: 'Draf Agen Eskalasi Tier 3',
  PRE_ACTION_BLOCKED: 'Diblokir Gerbang Pra-Aksi',
  TASK_ESCALATED_TIER3: 'Eskalasi ke Otorisasi Owner',
  FORBIDDEN_RBAC: 'Akses RBAC Ditolak',
  REVIEW_CARD_OPENED: 'Kartu Tinjauan Dibuka',
  EDIT_QTY_BLOCKED: 'Ubah Kuantitas Diblokir',
  EDIT_QTY: 'Penyesuaian Kuantitas',
  USER_REGISTERED: 'Pendaftaran Akun Ruang Kerja',
  OAUTH_SIGNED_IN: 'Masuk via SSO Eksternal',
  AUTO_PAUSE_ACKNOWLEDGED: 'Pengakuan Auto-Pause Owner',
  KILL_SWITCH_ACTIVATED: 'Aktivasi Kill Switch Darurat',
  KILL_SWITCH_DEACTIVATED: 'Pemulihan dari Kill Switch',
  LLM_FAILED: 'Fallback Parser Deterministik',
};

function formatLedgerAction(rawAction: string): { title: string; tag?: string } {
  const trimmed = rawAction.trim();
  const match = trimmed.match(/^([A-Z0-9_]+)(?:\s*\(([^)]+)\))?(?:\s*-\s*(.+))?$/);
  const code = match?.[1];
  if (code && code.includes('_')) {
    const parenTag = match?.[2]?.trim();
    const suffix = match?.[3]?.trim();
    const mapped =
      ACTION_TITLE_MAP[code] ??
      code
        .toLowerCase()
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
    return {
      title: suffix ? `${mapped}: ${suffix}` : mapped,
      tag: parenTag || undefined,
    };
  }
  return { title: trimmed };
}

function parseRiskScore(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

type DetailTabId = 'summary' | 'payload' | 'crypto';

const DETAIL_TABS: Array<{ id: DetailTabId; label: string }> = [
  { id: 'summary', label: 'Ringkasan' },
  { id: 'payload', label: 'Payload' },
  { id: 'crypto', label: 'Kriptografi' },
];

function verdictBadgeClass(tone: LedgerEntry['verdictTone']): string {
  switch (tone) {
    case 'tier1':
      return 'bg-tier-1-container text-on-tier-1-container';
    case 'tier2':
      return 'bg-tier-2-container text-on-tier-2-container';
    case 'tier3':
      return 'bg-tier-3-container text-on-tier-3-container';
    default:
      return 'bg-primary/10 text-primary';
  }
}

export default function LedgerPage() {
  const { user, refreshSummary } = useAuth();
  const { showToast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const systemRevision = useWorkspaceRevision();
  const isOwner = user?.role === 'Owner';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<LedgerListResponse | null>(null);
  const [attrFilter, setAttrFilter] = useState('all');
  const [eventFilter, setEventFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRowNo, setSelectedRowNo] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTabId>('summary');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [exporting, setExporting] = useState<'none' | 'json' | 'csv'>('none');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [ledgerFeedback, setLedgerFeedback] = useState<InlineFeedbackState | null>(null);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.getLedger({
        attr: attrFilter,
        event: eventFilter,
        fromDate,
        toDate,
        q: searchQuery,
      });
      setData(res);
      setSelectedRowNo((prev) => {
        if (prev && res.entries.some((e) => e.rowNo === prev)) return prev;
        return res.entries[0]?.rowNo ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat Scope Ledger.');
    } finally {
      setLoading(false);
    }
  }, [attrFilter, eventFilter, fromDate, toDate, searchQuery]);

  useEffect(() => {
    void loadData();
  }, [loadData, systemRevision]);

  useEffect(() => {
    if (!mobileDetailOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMobileDetailOpen(false);
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [mobileDetailOpen]);

  async function handleVerify() {
    setVerifying(true);
    setLedgerFeedback(null);
    try {
      const res = await api.verifyLedger();
      setLedgerFeedback({
        tone: res.ok ? 'ok' : 'error',
        title: res.ok ? 'Rantai SHA-256 + HMAC terverifikasi utuh' : 'Integritas rantai bermasalah',
        message: res.message,
      });
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      setLedgerFeedback({
        tone: 'error',
        title: 'Verifikasi rantai gagal',
        message: err instanceof Error ? err.message : 'Gagal memverifikasi rantai.',
      });
    } finally {
      setVerifying(false);
    }
  }

  async function handleExport(format: 'json' | 'csv') {
    if (!isOwner) {
      setLedgerFeedback({
        tone: 'warn',
        title: 'Ekspor dikunci untuk Owner',
        message: 'Ekspor bukti audit hanya tersedia untuk peran Owner.',
      });
      return;
    }
    setExporting(format);
    setLedgerFeedback(null);
    try {
      const filename = await api.downloadLedgerExport(format, {
        attr: attrFilter,
        event: eventFilter,
        fromDate,
        toDate,
        q: searchQuery,
      });
      setLedgerFeedback({
        tone: 'ok',
        title: `Bukti audit ${format.toUpperCase()} siap`,
        message: `Berhasil mengunduh ${filename} (sanitasi formula CSV aktif).`,
      });
    } catch (err) {
      setLedgerFeedback({
        tone: 'error',
        title: 'Ekspor bukti audit gagal',
        message: err instanceof Error ? err.message : 'Ekspor gagal.',
      });
    } finally {
      setExporting('none');
    }
  }

  async function handleCopyHash(field: string, value: string) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      showToast(`Hash ${field.toUpperCase()} disalin ke papan klip.`, 'info');
      window.setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
    } catch {
      showToast('Tidak dapat menyalin hash di konteks browser ini.', 'warn');
    }
  }

  const visibleEntries = (data?.entries ?? []).filter((row) => {
    const day = formatJakartaIsoDate(row.createdAtIso);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  });
  const selectedRow =
    visibleEntries.find((e) => e.rowNo === selectedRowNo) ?? visibleEntries[0] ?? null;

  const activeFilterCount =
    (attrFilter !== 'all' ? 1 : 0) +
    (eventFilter !== 'all' ? 1 : 0) +
    (fromDate ? 1 : 0) +
    (toDate ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0 || Boolean(searchQuery.trim());

  if (loading) {
    return <LedgerSkeleton />;
  }

  if (loadError || !data) {
    return (
      <div role="alert" className="bg-white border border-tier-3/40 rounded-2xl p-6 flex flex-col gap-3">
        <p className="font-title text-title-md text-tier-3">Gagal memuat Scope Ledger</p>
        <p className="font-body text-body-sm text-on-surface-variant">{loadError || 'Data tidak tersedia.'}</p>
        <button
          type="button"
          onClick={() => void loadData()}
          className="w-fit px-4 py-2 rounded-full bg-cobalt-bright text-on-cobalt-bright font-label text-label-md hover:bg-primary"
        >
          Muat Ulang
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Scope Ledger</span>
          <h1 className="font-headline text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-950 mt-1">
            Scope Ledger,{' '}
            <span className="text-slate-400 font-medium">jejak audit &amp; ekspor bukti.</span>
          </h1>
          <p className="font-body text-body-md text-slate-600 mt-1">
            Catatan kronologis append-only dengan rantai SHA-256 dan tanda tangan server HMAC-SHA256.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <MagneticButton disabled={verifying}>
            <motion.button
              whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
              type="button"
              disabled={verifying}
              aria-busy={verifying}
              onClick={() => void handleVerify()}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md border transition-all duration-200 ease-out hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-[#112250]/40 focus-visible:ring-offset-2 ${
                data.chainTampered
                  ? 'bg-tier-3-container text-on-tier-3-container border-tier-3'
                  : 'bg-tier-1-container text-on-tier-1-container border-tier-1/30'
              }`}
            >
              {verifying ? (
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : data.chainTampered ? (
                <ShieldAlert className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {verifying
                  ? 'Memverifikasi integritas rantai SHA-256...'
                  : data.chainTampered
                    ? 'Rantai Bermasalah!'
                    : 'Verifikasi Rantai'}
              </span>
            </motion.button>
          </MagneticButton>

          <motion.button
            whileTap={isOwner && !prefersReducedMotion ? { scale: 0.985 } : undefined}
            type="button"
            disabled={!isOwner || exporting !== 'none'}
            aria-busy={exporting === 'json'}
            onClick={() => void handleExport('json')}
            title={isOwner ? 'Unduh bukti audit JSON' : 'Khusus peran Owner'}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-[#112250]/40 focus-visible:ring-offset-2 ${
              isOwner
                ? 'bg-[#112250] text-[#F5F0E9] hover:bg-[#1B3370] hover:-translate-y-px'
                : 'bg-[#D9CBC2] text-[#3C5070] cursor-not-allowed'
            }`}
          >
            {exporting === 'json' ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : isOwner ? (
              <Download className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{exporting === 'json' ? 'Menyiapkan ekspor...' : 'Ekspor JSON'}</span>
          </motion.button>

          <motion.button
            whileTap={isOwner && !prefersReducedMotion ? { scale: 0.985 } : undefined}
            type="button"
            disabled={!isOwner || exporting !== 'none'}
            aria-busy={exporting === 'csv'}
            onClick={() => void handleExport('csv')}
            title={isOwner ? 'Unduh bukti audit CSV (aman dari Formula Injection)' : 'Khusus peran Owner'}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border font-label text-label-md transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-[#112250]/40 focus-visible:ring-offset-2 ${
              isOwner
                ? 'border-[#D9CBC2] bg-[#FDFBF7] text-[#112250] hover:bg-[#ECE5DC] hover:border-[#3C5070]/50 hover:-translate-y-px'
                : 'border-[#D9CBC2]/70 bg-[#ECE5DC] text-[#3C5070] cursor-not-allowed'
            }`}
          >
            {exporting === 'csv' ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : !isOwner ? (
              <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
            <span>{exporting === 'csv' ? 'Menyiapkan CSV...' : 'CSV'}</span>
          </motion.button>
        </div>
      </div>

      <InlineFeedback
        feedback={ledgerFeedback}
        onDismiss={() => setLedgerFeedback(null)}
        className="mb-4"
      />

      {/* Bar Filter: Compact Collapsible di Mobile (< md), 1 Baris Lengkap di Desktop (>= md) */}
      <div className="bg-[#FDFBF7] border border-[#D9CBC2] rounded-2xl p-3 sm:p-3.5 mb-5 shadow-[0_1px_2px_rgba(17,34,80,0.04),0_8px_24px_-12px_rgba(17,34,80,0.08)]">
        {/* Mobile Compact Bar (< md) */}
        <div className="md:hidden flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex items-center flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-3 text-slate-400 pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari aksi / hash..."
                aria-label="Cari aksi, alasan, atau hash"
                className="w-full min-h-[42px] pl-9 pr-8 py-1.5 rounded-xl border border-[#D9CBC2] bg-white text-[#112250] font-body text-body-sm focus:border-[#112250] focus:ring-2 focus:ring-[#112250]/15"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-2 p-1 rounded-full text-slate-400 hover:text-slate-900"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
              className={`min-h-[42px] inline-flex items-center gap-1.5 px-3 rounded-xl border font-label text-label-sm shrink-0 transition-colors ${
                mobileFiltersOpen || activeFilterCount > 0
                  ? 'border-[#8A6828]/60 bg-[#F8F0DF] text-[#8A6828]'
                  : 'border-[#D9CBC2] bg-[#F5F0E9] text-[#112250]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Filter</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-cobalt-bright text-white font-mono text-[10px] tabular-nums">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          </div>

          <AnimatePresence initial={false}>
            {mobileFiltersOpen ? (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                className="overflow-hidden"
              >
                <div className="pt-2 border-t border-slate-100 flex flex-col gap-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <GlassSelect
                      value={attrFilter}
                      onChange={setAttrFilter}
                      options={ATTR_OPTIONS}
                      ariaLabel="Filter atribusi ledger mobile"
                      placeholder="Atribusi"
                      className="w-full"
                    />
                    <GlassSelect
                      value={eventFilter}
                      onChange={setEventFilter}
                      options={EVENT_OPTIONS}
                      ariaLabel="Filter peristiwa ledger mobile"
                      placeholder="Peristiwa"
                      align="right"
                      className="w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1 rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5">
                      <span className="font-label text-[10px] font-medium text-slate-500">Dari:</span>
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        aria-label="Dari tanggal mobile"
                        className="w-full bg-transparent border-0 p-0 text-slate-800 font-mono text-xs focus:ring-0 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5">
                      <span className="font-label text-[10px] font-medium text-slate-500">Sampai:</span>
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        aria-label="Sampai tanggal mobile"
                        className="w-full bg-transparent border-0 p-0 text-slate-800 font-mono text-xs focus:ring-0 focus:outline-none"
                      />
                    </label>
                  </div>
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAttrFilter('all');
                        setEventFilter('all');
                        setFromDate('');
                        setToDate('');
                        setSearchQuery('');
                      }}
                      className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 font-label text-xs text-primary"
                    >
                      Reset Semua Filter
                    </button>
                  ) : null}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="flex items-center justify-between gap-2 pt-1 font-mono text-[11px] text-secondary tabular-nums">
            <span className="truncate">HEAD: {shortHash(data.chainHead)}</span>
            <span className="text-slate-500 shrink-0">
              {visibleEntries.length}/{data.totalCount} entri
            </span>
          </div>
        </div>

        {/* Desktop Filter Bar (>= md, selalu tampil penuh) */}
        <div className="hidden md:flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <GlassSelect
              value={attrFilter}
              onChange={setAttrFilter}
              options={ATTR_OPTIONS}
              ariaLabel="Filter atribusi ledger"
              placeholder="Semua Atribusi"
              className="w-full sm:w-44"
            />

            <GlassSelect
              value={eventFilter}
              onChange={setEventFilter}
              options={EVENT_OPTIONS}
              ariaLabel="Filter peristiwa ledger"
              placeholder="Semua Peristiwa"
              className="w-full sm:w-52"
            />

            {/* Input Tanggal Terpisah: Dari & Sampai */}
            <label className="inline-flex items-center gap-2 rounded-xl border border-[#D9CBC2] bg-white px-3 py-2 min-h-[38px] text-xs text-[#112250] hover:border-[#3C5070]/60 focus-within:border-[#112250] focus-within:ring-2 focus-within:ring-[#112250]/15 transition-all duration-200">
              <span className="font-label text-[11px] font-medium text-[#3C5070] shrink-0">
                Dari:
              </span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="Dari tanggal"
                className="bg-transparent border-0 p-0 text-[#112250] font-mono text-xs focus:ring-0 focus:outline-none w-[122px]"
              />
            </label>

            <label className="inline-flex items-center gap-2 rounded-xl border border-[#D9CBC2] bg-white px-3 py-2 min-h-[38px] text-xs text-[#112250] hover:border-[#3C5070]/60 focus-within:border-[#112250] focus-within:ring-2 focus-within:ring-[#112250]/15 transition-all duration-200">
              <span className="font-label text-[11px] font-medium text-[#3C5070] shrink-0">
                Sampai:
              </span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="Sampai tanggal"
                className="bg-transparent border-0 p-0 text-[#112250] font-mono text-xs focus:ring-0 focus:outline-none w-[122px]"
              />
            </label>

            {fromDate || toDate ? (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                aria-label="Reset rentang tanggal"
                title="Reset tanggal"
                className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200/90 bg-slate-50 text-slate-500 hover:text-slate-900 hover:bg-slate-100 hover:border-slate-300 font-label text-xs transition-all duration-200"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}

            <div className="relative flex items-center flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 text-slate-400 pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari aksi / hash..."
                aria-label="Cari aksi, alasan, atau hash"
                className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl border border-[#D9CBC2] bg-white text-[#112250] font-body text-body-sm transition-all duration-200 focus:border-[#112250] focus:ring-2 focus:ring-[#112250]/15"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-2 p-1 rounded-full text-slate-400 hover:text-slate-900"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2 shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-slate-100">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setAttrFilter('all');
                  setEventFilter('all');
                  setFromDate('');
                  setToDate('');
                  setSearchQuery('');
                }}
                className="px-2.5 py-1 rounded-xl text-[11px] font-label text-primary hover:bg-primary/5 transition-colors"
              >
                Reset Filter
              </button>
            ) : null}
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200/80 font-mono text-[11px] text-secondary tabular-nums">
              <span>WIB · HEAD: {shortHash(data.chainHead)}</span>
              <span className="text-slate-400">({visibleEntries.length}/{data.totalCount})</span>
            </span>
          </div>
        </div>
      </div>

      {/* Mobile Audit Card List (< md) - Bebas Tabel Terjepit */}
      <div className="md:hidden flex flex-col gap-2.5">
        {visibleEntries.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center text-on-surface-variant font-body text-body-sm">
            Tidak ada baris ledger yang cocok dengan filter ini.
          </div>
        ) : (
          visibleEntries.map((row) => {
            const formatted = formatLedgerAction(row.action);
            const riskScore = parseRiskScore(row.meta.risk_total);
            return (
              <motion.button
                key={`mob-${row.rowNo}`}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                type="button"
                data-ledger-mobile-card="true"
                onClick={() => {
                  setSelectedRowNo(row.rowNo);
                  setMobileDetailOpen(true);
                }}
                className="w-full text-left bg-white border border-slate-200/85 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_-10px_rgba(15,23,42,0.08)] flex flex-col gap-2.5 active:bg-slate-50 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                    <span className="font-label text-label-md text-slate-950 leading-snug">
                      {formatted.title}
                    </span>
                    {formatted.tag ? (
                      <span className="font-mono text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-600">
                        {formatted.tag}
                      </span>
                    ) : null}
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-[11px] whitespace-nowrap shrink-0 ${verdictBadgeClass(
                      row.verdictTone
                    )}`}
                  >
                    {row.verdict}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-slate-600">
                  <span className="font-mono tabular-nums">{row.timeWib}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-800">{row.attribution}</span>
                  {row.amountIdr !== null && row.amountIdr !== undefined ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatIDR(row.amountIdr)}
                      </span>
                    </>
                  ) : null}
                  {riskScore !== null ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        skor {riskScore}/100
                      </span>
                    </>
                  ) : null}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-secondary truncate">
                    #{row.rowNo} · {shortHash(row.entryHash)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-label text-label-sm text-primary shrink-0">
                    <span>Detail</span>
                    <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
              </motion.button>
            );
          })
        )}
      </div>

      {/* Layout 2 Kolom Desktop (>= md Tabel + >= xl Sticky Dark Detail) */}
      <div className="hidden md:grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px] gap-5 items-start">
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden min-w-0 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.08)]">
          <div className="overflow-x-auto lg-scroll-thin">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] uppercase tracking-[0.06em] font-label text-slate-500">
                <tr>
                  <th className="px-3.5 py-3 whitespace-nowrap">Waktu</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Atribusi</th>
                  <th className="px-3.5 py-3">Aksi / Peristiwa</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Aturan</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">Skor / Keputusan</th>
                  <th className="px-3.5 py-3 whitespace-nowrap text-right">Nominal</th>
                  <th className="px-3.5 py-3 whitespace-nowrap text-right">Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-body-sm">
                {visibleEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-on-surface-variant">
                      Tidak ada baris ledger yang cocok dengan filter ini.
                    </td>
                  </tr>
                ) : (
                  visibleEntries.map((row) => {
                    const active = selectedRow?.rowNo === row.rowNo;
                    const formatted = formatLedgerAction(row.action);
                    const riskScore = parseRiskScore(row.meta.risk_total);
                    return (
                      <tr
                        key={row.rowNo}
                        onClick={() => {
                          setSelectedRowNo(row.rowNo);
                          if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                            setMobileDetailOpen(true);
                          }
                        }}
                        className={`cursor-pointer border-l-2 transition-colors duration-150 ${
                          active
                            ? 'border-l-[#8A6828] bg-[#F8F0DF]/75'
                            : 'border-l-transparent hover:bg-[#F5F0E9]'
                        }`}
                      >
                        <td className="px-3.5 py-3 font-mono text-[12px] whitespace-nowrap tabular-nums text-slate-600">
                          {row.timeWib}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap text-slate-900 font-medium">
                          {row.attribution}
                        </td>
                        <td className="px-3.5 py-3 font-label text-label-md text-slate-900 min-w-[210px]">
                          <button
                            type="button"
                            onClick={() => setSelectedRowNo(row.rowNo)}
                            className="text-left hover:text-primary transition-colors inline-flex flex-wrap items-center gap-1.5"
                          >
                            <span>{formatted.title}</span>
                            {formatted.tag ? (
                              <span className="font-mono text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-600">
                                {formatted.tag}
                              </span>
                            ) : null}
                          </button>
                        </td>
                        <td className="px-3.5 py-3 font-mono text-[12px] text-slate-600 whitespace-nowrap">
                          {row.ruleVersionId ?? String(row.meta.rule_version ?? '-')}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex flex-col gap-1 items-start">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-label text-[11px] whitespace-nowrap ${verdictBadgeClass(
                                row.verdictTone
                              )}`}
                            >
                              {row.verdict}
                            </span>
                            {riskScore !== null ? (
                              <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                                skor {riskScore}/100
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 font-mono text-[12px] tabular-nums whitespace-nowrap text-right text-slate-900">
                          {row.amountIdr !== null && row.amountIdr !== undefined
                            ? formatIDR(row.amountIdr)
                            : '-'}
                        </td>
                        <td className="px-3.5 py-3 font-mono text-[12px] text-secondary whitespace-nowrap text-right">
                          {shortHash(row.entryHash)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sticky Dark Detail Baris Desktop (>= xl) */}
        <aside className="hidden xl:flex xl:sticky xl:top-24 rounded-2xl bg-[#112250] border border-[#3C5070]/65 text-on-obsidian p-5 sm:p-6 flex-col gap-4 min-w-0 shadow-[0_20px_50px_-24px_rgba(17,34,80,0.48)]">
          {selectedRow ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <span className="uppercase tracking-[0.12em] text-[10px] font-semibold text-secondary-container font-mono">
                    Detail Baris #{selectedRow.rowNo}
                  </span>
                  <h2 className="font-title text-title-lg text-white mt-1 leading-snug">
                    {formatLedgerAction(selectedRow.action).title}
                  </h2>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/10 text-slate-300 shrink-0 tabular-nums">
                  {selectedRow.timeWib}
                </span>
              </div>

              {/* Tab Switcher 3-Bagian dengan layoutId */}
              <div
                role="tablist"
                aria-label="Bagian detail baris ledger"
                className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]"
              >
                {DETAIL_TABS.map((tab) => {
                  const isActive = detailTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setDetailTab(tab.id)}
                      className={`relative py-1.5 px-2 rounded-lg font-label text-xs transition-colors duration-150 ${
                        isActive ? 'text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="ledgerDetailTab"
                          transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_NAV}
                          className="absolute inset-0 rounded-lg bg-white/[0.12] border border-white/[0.14]"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Konten Tab Aktif */}
              <AnimatePresence mode="wait" initial={false}>
                {detailTab === 'summary' ? (
                  <motion.div
                    key="tab-summary"
                    role="tabpanel"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
                    className="flex flex-col gap-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-[11px] ${verdictBadgeClass(
                          selectedRow.verdictTone
                        )}`}
                      >
                        {selectedRow.verdict}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-slate-300 truncate max-w-full">
                        {selectedRow.action}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                        Diff Kolaborasi (Draf vs Keputusan)
                      </span>
                      <div className="p-3.5 rounded-xl bg-[#0C193B] border border-[#3C5070]/65 font-mono text-[12px] flex flex-col gap-1.5 break-words">
                        <p className="text-error-container">- {selectedRow.diff.removed}</p>
                        <p className="text-secondary-container">+ {selectedRow.diff.added}</p>
                      </div>
                    </div>

                    {selectedRow.reason ? (
                      <div className="flex flex-col gap-1.5">
                        <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                          Alasan Routing
                        </span>
                        <p className="font-body text-body-sm text-slate-200 leading-relaxed">
                          {selectedRow.reason}
                        </p>
                      </div>
                    ) : null}
                  </motion.div>
                ) : detailTab === 'payload' ? (
                  <motion.div
                    key="tab-payload"
                    role="tabpanel"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
                    className="flex flex-col gap-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-slate-300">
                          Model: {selectedRow.modelId ?? String(selectedRow.meta.model ?? '-')}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-slate-300">
                          Prompt: {selectedRow.promptVersion ?? String(selectedRow.meta.prompt_version ?? '-')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyHash(
                            'json',
                            JSON.stringify(
                              {
                                action: selectedRow.action,
                                payloadMasked: selectedRow.payloadMaskedJson ?? null,
                                meta: selectedRow.meta,
                              },
                              null,
                              2
                            )
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 font-mono text-[11px] transition-colors shrink-0"
                      >
                        {copiedField === 'json' ? (
                          <Check className="w-3.5 h-3.5 text-secondary-container" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{copiedField === 'json' ? 'Tersalin' : 'Salin JSON'}</span>
                      </button>
                    </div>

                    {selectedRow.payloadMaskedJson ? (
                      <div className="flex flex-col gap-1.5">
                        <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                          Payload Termask (0 PII)
                        </span>
                        <pre
                          data-lenis-scroll-box="true"
                          className="p-3.5 rounded-xl bg-[#0C193B] border border-[#3C5070]/65 font-mono text-[11.5px] text-slate-200 overflow-auto max-h-36 lg-scroll-dark leading-relaxed"
                        >
                          {selectedRow.payloadMaskedJson}
                        </pre>
                      </div>
                    ) : null}

                    <div className="flex flex-col gap-1.5">
                      <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                        Metadata Reproduksi
                      </span>
                      <pre
                        data-lenis-scroll-box="true"
                        className="p-3.5 rounded-xl bg-[#0C193B] border border-[#3C5070]/65 font-mono text-[11.5px] text-slate-200 overflow-auto max-h-48 lg-scroll-dark leading-relaxed"
                      >
                        {JSON.stringify(selectedRow.meta, null, 2)}
                      </pre>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="tab-crypto"
                    role="tabpanel"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
                    className="flex flex-col gap-2.5 font-mono text-[12px]"
                  >
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                      <span className="text-slate-400 shrink-0">prev_hash</span>
                      <span className="text-slate-200 truncate">{shortHash(selectedRow.prevHash)}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                      <span className="text-slate-400 shrink-0">entry_hash</span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-secondary-container truncate">{shortHash(selectedRow.entryHash)}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyHash('sha256', selectedRow.entryHash)}
                          aria-label="Salin hash SHA-256"
                          className="p-1 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:border-white/25 transition-colors shrink-0"
                        >
                          {copiedField === 'sha256' ? (
                            <Check className="w-3.5 h-3.5 text-secondary-container" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                      <span className="text-slate-400 shrink-0">hmac_sig</span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-200 truncate">{shortHash(selectedRow.hmacSignature)}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyHash('hmac', selectedRow.hmacSignature)}
                          aria-label="Salin tanda tangan HMAC"
                          className="p-1 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:border-white/25 transition-colors shrink-0"
                        >
                          {copiedField === 'hmac' ? (
                            <Check className="w-3.5 h-3.5 text-secondary-container" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 font-body mt-1">
                      Verifikasi terakhir: {data.lastChainVerifiedAt}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Penanda Ringkas Status Kriptografi (selalu terlihat di semua tab) */}
              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-secondary-container">
                  {data.chainTampered ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-tier-3" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-secondary-container" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{data.chainTampered ? 'SHA-256 + HMAC Bermasalah' : 'SHA-256 + HMAC Utuh'}</span>
                </span>
                <span className="text-slate-400 truncate">{shortHash(selectedRow.entryHash)}</span>
              </div>
            </>
          ) : (
            <p className="text-slate-400 font-body text-body-sm">
              Pilih salah satu baris audit di tabel untuk memeriksa diff dan tanda tangan kriptografis.
            </p>
          )}
        </aside>
      </div>

      {/* Portal Dark Detail Bottom Sheet untuk Mobile & Tablet (< xl) */}
      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {mobileDetailOpen && selectedRow ? (
                <div className="xl:hidden fixed inset-0 z-50" data-lenis-overlay-lock="true" data-drawer-open="true">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setMobileDetailOpen(false)}
                    className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
                    aria-hidden="true"
                  />
                  <motion.aside
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Detail Baris #${selectedRow.rowNo}`}
                    data-ledger-detail-sheet="true"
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
                    className="fixed inset-x-0 bottom-0 z-10 max-h-[82dvh] overflow-y-auto rounded-t-3xl bg-[#112250] border-t border-[#E0C58F]/25 text-on-obsidian px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col gap-4 shadow-[0_-24px_64px_-16px_rgba(12,25,59,0.72)] lg-scroll-dark"
                  >
                    <div className="w-10 h-1 rounded-full bg-white/20 mx-auto shrink-0" aria-hidden="true" />

                    <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/[0.08]">
                      <div className="min-w-0">
                        <span className="uppercase tracking-[0.12em] text-[10px] font-semibold text-secondary-container font-mono">
                          Detail Baris #{selectedRow.rowNo} · {selectedRow.timeWib}
                        </span>
                        <h2 className="font-title text-title-lg text-white mt-1 leading-snug">
                          {formatLedgerAction(selectedRow.action).title}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMobileDetailOpen(false)}
                        aria-label="Tutup detail baris"
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-white/[0.08] text-slate-300 hover:text-white shrink-0"
                      >
                        <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Tab detail baris mobile"
                      className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/[0.08]"
                    >
                      {DETAIL_TABS.map((tab) => {
                        const isActive = detailTab === tab.id;
                        return (
                          <button
                            key={`mob-tab-${tab.id}`}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setDetailTab(tab.id)}
                            className={`min-h-[38px] py-1.5 px-2 rounded-lg font-label text-xs transition-colors ${
                              isActive
                                ? 'bg-white/[0.14] text-white font-semibold border border-white/[0.14]'
                                : 'text-slate-400'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {detailTab === 'summary' ? (
                      <div className="flex flex-col gap-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-[11px] ${verdictBadgeClass(
                              selectedRow.verdictTone
                            )}`}
                          >
                            {selectedRow.verdict}
                          </span>
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-slate-300 break-all">
                            {selectedRow.action}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                            Diff Kolaborasi (Draf vs Keputusan)
                          </span>
                          <div className="p-3.5 rounded-xl bg-[#0C193B] border border-[#3C5070]/65 font-mono text-[12px] flex flex-col gap-1.5 break-words">
                            <p className="text-error-container">- {selectedRow.diff.removed}</p>
                            <p className="text-secondary-container">+ {selectedRow.diff.added}</p>
                          </div>
                        </div>
                        {selectedRow.reason ? (
                          <div className="flex flex-col gap-1.5">
                            <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                              Alasan Routing
                            </span>
                            <p className="font-body text-body-sm text-slate-200 leading-relaxed">
                              {selectedRow.reason}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    ) : detailTab === 'payload' ? (
                      <div className="flex flex-col gap-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                            <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-slate-300">
                              Model: {selectedRow.modelId ?? String(selectedRow.meta.model ?? '-')}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-slate-300">
                              Prompt: {selectedRow.promptVersion ?? String(selectedRow.meta.prompt_version ?? '-')}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyHash(
                                'json',
                                JSON.stringify(
                                  {
                                    action: selectedRow.action,
                                    payloadMasked: selectedRow.payloadMaskedJson ?? null,
                                    meta: selectedRow.meta,
                                  },
                                  null,
                                  2
                                )
                              )
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/15 bg-white/[0.05] text-slate-200 font-mono text-[11px]"
                          >
                            {copiedField === 'json' ? (
                              <Check className="w-3.5 h-3.5 text-secondary-container" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{copiedField === 'json' ? 'Tersalin' : 'Salin JSON'}</span>
                          </button>
                        </div>
                        {selectedRow.payloadMaskedJson ? (
                          <pre className="p-3 rounded-xl bg-[#0C193B] border border-[#3C5070]/65 font-mono text-[11.5px] text-slate-200 overflow-x-auto max-h-36 leading-relaxed">
                            {selectedRow.payloadMaskedJson}
                          </pre>
                        ) : null}
                        <pre className="p-3 rounded-xl bg-[#0C193B] border border-[#3C5070]/65 font-mono text-[11.5px] text-slate-200 overflow-x-auto max-h-48 leading-relaxed">
                          {JSON.stringify(selectedRow.meta, null, 2)}
                        </pre>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2.5 font-mono text-[12px]">
                        <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                          <span className="text-slate-400 shrink-0">prev_hash</span>
                          <span className="text-slate-200 truncate">{shortHash(selectedRow.prevHash)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                          <span className="text-slate-400 shrink-0">entry_hash</span>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-secondary-container truncate">{shortHash(selectedRow.entryHash)}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyHash('sha256', selectedRow.entryHash)}
                              aria-label="Salin hash SHA-256"
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-white/15 text-slate-200 shrink-0"
                            >
                              {copiedField === 'sha256' ? (
                                <Check className="w-3.5 h-3.5 text-secondary-container" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                          <span className="text-slate-400 shrink-0">hmac_sig</span>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-slate-200 truncate">{shortHash(selectedRow.hmacSignature)}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyHash('hmac', selectedRow.hmacSignature)}
                              aria-label="Salin tanda tangan HMAC"
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-white/15 text-slate-200 shrink-0"
                            >
                              {copiedField === 'hmac' ? (
                                <Check className="w-3.5 h-3.5 text-secondary-container" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 font-body mt-1">
                          Verifikasi terakhir: {data.lastChainVerifiedAt}
                        </p>
                      </div>
                    )}

                    <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-secondary-container">
                        {data.chainTampered ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-tier-3" aria-hidden="true" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 text-secondary-container" aria-hidden="true" />
                        )}
                        <span>{data.chainTampered ? 'SHA-256 + HMAC Bermasalah' : 'SHA-256 + HMAC Utuh'}</span>
                      </span>
                      <span className="text-slate-400 truncate">{shortHash(selectedRow.entryHash)}</span>
                    </div>
                  </motion.aside>
                </div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}

      {verifying ? (
        <LuminaGateLoader
          overlay
          variant="dark"
          label="Memverifikasi rantai SHA-256 & HMAC-SHA256..."
        />
      ) : null}
    </>
  );
}
