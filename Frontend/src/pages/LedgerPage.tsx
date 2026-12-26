import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { LedgerEntry } from '@shared/policy-engine/types';
import { formatIDR, formatJakartaIsoDate, shortHash } from '@shared/policy-engine/router';
import { useWorkspaceRevision } from '@/components/layout/AppShell';
import { GlassSelect, type GlassSelectOption } from '@/components/ui/GlassSelect';
import { LuminaGateLoader } from '@/components/ui/LuminaGateLoader';
import { LedgerSkeleton } from '@/components/ui/Skeletons';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type LedgerListResponse } from '@/lib/api';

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
  const [verifying, setVerifying] = useState(false);
  const [exporting, setExporting] = useState<'none' | 'json' | 'csv'>('none');
  const [copiedField, setCopiedField] = useState<string | null>(null);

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

  async function handleVerify() {
    setVerifying(true);
    try {
      const res = await api.verifyLedger();
      showToast(res.message, res.ok ? 'ok' : 'error');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memverifikasi rantai.', 'error');
    } finally {
      setVerifying(false);
    }
  }

  async function handleExport(format: 'json' | 'csv') {
    if (!isOwner) {
      showToast('Akses ditolak: ekspor bukti audit dikunci khusus untuk Owner.', 'error');
      return;
    }
    setExporting(format);
    try {
      const filename = await api.downloadLedgerExport(format, {
        attr: attrFilter,
        event: eventFilter,
        fromDate,
        toDate,
        q: searchQuery,
      });
      showToast(`Berhasil mengunduh ${filename} (sanitasi CSV aktif).`, 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ekspor gagal.', 'error');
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

  const hasActiveFilters =
    attrFilter !== 'all' || eventFilter !== 'all' || Boolean(fromDate) || Boolean(toDate) || Boolean(searchQuery.trim());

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
          <motion.button
            whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
            type="button"
            disabled={verifying}
            onClick={() => void handleVerify()}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md border transition-all duration-200 ease-out hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-sky-500/40 focus-visible:ring-offset-2 ${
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
              {data.chainTampered ? 'Rantai Bermasalah!' : 'Verifikasi Rantai (Utuh)'}
            </span>
          </motion.button>

          <motion.button
            whileTap={isOwner && !prefersReducedMotion ? { scale: 0.985 } : undefined}
            type="button"
            disabled={!isOwner || exporting !== 'none'}
            onClick={() => void handleExport('json')}
            title={isOwner ? 'Unduh bukti audit JSON' : 'Khusus peran Owner'}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-sky-500/40 focus-visible:ring-offset-2 ${
              isOwner
                ? 'bg-[#0B0E14] text-white hover:bg-primary hover:-translate-y-px'
                : 'bg-slate-200/80 text-slate-500 cursor-not-allowed'
            }`}
          >
            {exporting === 'json' ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : isOwner ? (
              <Download className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Ekspor JSON</span>
          </motion.button>

          <motion.button
            whileTap={isOwner && !prefersReducedMotion ? { scale: 0.985 } : undefined}
            type="button"
            disabled={!isOwner || exporting !== 'none'}
            onClick={() => void handleExport('csv')}
            title={isOwner ? 'Unduh bukti audit CSV (aman dari Formula Injection)' : 'Khusus peran Owner'}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border font-label text-label-md transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-sky-500/40 focus-visible:ring-offset-2 ${
              isOwner
                ? 'border-slate-200/90 bg-white text-slate-900 hover:bg-slate-50 hover:border-slate-300 hover:-translate-y-px'
                : 'border-slate-200/70 bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            {exporting === 'csv' ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : !isOwner ? (
              <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
            <span>CSV</span>
          </motion.button>
        </div>
      </div>

      {/* Bar Filter Terstruktur 1 Baris Desktop */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 mb-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.08)]">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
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
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2 min-h-[38px] text-xs text-slate-700 hover:border-slate-300 focus-within:border-sky-500/60 focus-within:ring-2 focus-within:ring-sky-500/20 transition-all duration-200">
              <span className="font-label text-[11px] font-medium text-slate-500 shrink-0">
                Dari:
              </span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="Dari tanggal"
                className="bg-transparent border-0 p-0 text-slate-800 font-mono text-xs focus:ring-0 focus:outline-none w-[122px]"
              />
            </label>

            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2 min-h-[38px] text-xs text-slate-700 hover:border-slate-300 focus-within:border-sky-500/60 focus-within:ring-2 focus-within:ring-sky-500/20 transition-all duration-200">
              <span className="font-label text-[11px] font-medium text-slate-500 shrink-0">
                Sampai:
              </span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="Sampai tanggal"
                className="bg-transparent border-0 p-0 text-slate-800 font-mono text-xs focus:ring-0 focus:outline-none w-[122px]"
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
                className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl border border-slate-200/90 bg-white text-slate-900 font-body text-body-sm transition-all duration-200 focus:border-sky-500/60 focus:ring-2 focus:ring-sky-500/20"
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

      {/* Layout 2 Kolom Lapang: Tabel + Sticky Dark Detail */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden min-w-0 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.08)]">
          <div className="overflow-x-auto lg-scroll-thin" data-lenis-prevent>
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
                    return (
                      <tr
                        key={row.rowNo}
                        onClick={() => setSelectedRowNo(row.rowNo)}
                        className={`cursor-pointer transition-all duration-150 ${
                          active
                            ? 'bg-cobalt-bright/[0.06] shadow-[inset_3px_0_0_#1D4ED8]'
                            : 'hover:bg-slate-50 hover:shadow-[inset_2px_0_0_rgba(29,78,216,0.28)]'
                        }`}
                      >
                        <td className="px-3.5 py-3 font-mono text-[12px] whitespace-nowrap tabular-nums text-slate-600">
                          {row.timeWib}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap text-slate-900 font-medium">
                          {row.attribution}
                        </td>
                        <td className="px-3.5 py-3 font-label text-label-md text-slate-900 min-w-[190px]">
                          <button
                            type="button"
                            onClick={() => setSelectedRowNo(row.rowNo)}
                            className="text-left hover:text-primary transition-colors"
                          >
                            {row.action}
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
                            {row.decision || row.meta.risk_total !== undefined ? (
                              <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                                {row.decision ?? '-'} · skor {String(row.meta.risk_total ?? '-')}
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

        {/* Sticky Dark Detail Baris (#0B0E14) */}
        <aside
          data-lenis-prevent
          className="xl:sticky xl:top-24 rounded-2xl bg-[#0B0E14] border border-white/[0.08] text-on-obsidian p-5 sm:p-6 flex flex-col gap-4 min-w-0 shadow-[0_20px_50px_-24px_rgba(11,14,20,0.45)] xl:max-h-[calc(100vh-7.5rem)] xl:overflow-y-auto lg-scroll-dark"
        >
          {selectedRow ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <span className="uppercase tracking-[0.12em] text-[10px] font-semibold text-secondary-container font-mono">
                    Detail Baris #{selectedRow.rowNo}
                  </span>
                  <h2 className="font-title text-title-lg text-white mt-1 leading-snug">
                    {selectedRow.detailTitle}
                  </h2>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/10 text-slate-300 shrink-0 tabular-nums">
                  {selectedRow.timeWib}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                  Diff Kolaborasi (Draf vs Keputusan)
                </span>
                <div className="p-3.5 rounded-xl bg-[#111520] border border-white/[0.08] font-mono text-[12px] flex flex-col gap-1.5 break-words">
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

              {selectedRow.payloadMaskedJson ? (
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                    Payload Termask
                  </span>
                  <pre
                    data-lenis-prevent
                    className="p-3.5 rounded-xl bg-[#111520] border border-white/[0.08] font-mono text-[11.5px] text-slate-200 overflow-x-auto max-h-40 leading-relaxed"
                  >
                    {selectedRow.payloadMaskedJson}
                  </pre>
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                  Metadata Reproduksi
                </span>
                <p className="font-mono text-[11px] text-slate-300">
                  Model: {selectedRow.modelId ?? String(selectedRow.meta.model ?? '-')} · Prompt:{' '}
                  {selectedRow.promptVersion ?? String(selectedRow.meta.prompt_version ?? '-')}
                </p>
                <pre
                  data-lenis-prevent
                  className="p-3.5 rounded-xl bg-[#111520] border border-white/[0.08] font-mono text-[11.5px] text-slate-200 overflow-x-auto max-h-48 leading-relaxed"
                >
                  {JSON.stringify(selectedRow.meta, null, 2)}
                </pre>
              </div>

              <div className="flex flex-col gap-2 pt-3 border-t border-white/[0.08] font-mono text-[12px]">
                <span className="font-label text-[11px] uppercase tracking-[0.08em] text-slate-400">
                  Rantai Kriptografis Server
                </span>

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <span className="text-slate-400 shrink-0">prev</span>
                  <span className="text-slate-200 truncate">{shortHash(selectedRow.prevHash)}</span>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <span className="text-slate-400 shrink-0">sha256</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-secondary-container truncate">{shortHash(selectedRow.entryHash)}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyHash('sha256', selectedRow.entryHash)}
                      aria-label="Salin hash SHA-256"
                      className="p-1 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:border-white/25 transition-colors shrink-0"
                    >
                      {copiedField === 'sha256' ? (
                        <Check className="w-3.5 h-3.5 text-secondary-container" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <span className="text-slate-400 shrink-0">hmac</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-slate-200 truncate">{shortHash(selectedRow.hmacSignature)}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyHash('hmac', selectedRow.hmacSignature)}
                      aria-label="Salin tanda tangan HMAC"
                      className="p-1 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:border-white/25 transition-colors shrink-0"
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
            </>
          ) : (
            <p className="text-slate-400 font-body text-body-sm">
              Pilih salah satu baris audit di tabel untuk memeriksa diff dan tanda tangan kriptografis.
            </p>
          )}
        </aside>
      </div>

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
