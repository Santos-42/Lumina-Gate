import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Ban, Loader2, Lock, RotateCcw } from 'lucide-react';
import type { ConsentCounts, ConsentStatus, CustomerConsent } from '@shared/policy-engine/types';
import { useWorkspaceRevision } from '@/components/layout/AppShell';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { GlassSelect, type GlassSelectOption } from '@/components/ui/GlassSelect';
import { InlineFeedback, type InlineFeedbackState } from '@/components/ui/InlineFeedback';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { ConsentSkeleton } from '@/components/ui/Skeletons';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, ApiError } from '@/lib/api';
import { SPRING_NAV } from '@/lib/motion';

const OPT_OUT_SOURCE_OPTIONS: GlassSelectOption[] = [
  { value: 'Balasan Pesan (STOP)', label: 'Balasan Pesan (STOP)' },
  { value: 'Telepon Toko', label: 'Telepon Toko' },
  { value: 'Datang Langsung', label: 'Datang Langsung' },
];

function promoPill(status: ConsentStatus) {
  const map: Record<ConsentStatus, { label: string; cls: string }> = {
    aktif: { label: 'Aktif', cls: 'bg-tier-1-container text-on-tier-1-container' },
    'opt-out': { label: 'Diblokir Opt-out', cls: 'bg-tier-3-container text-on-tier-3-container' },
    kedaluwarsa: { label: 'Kedaluwarsa', cls: 'bg-tier-2-container text-on-tier-2-container' },
    'tanpa-izin': { label: 'Tanpa Izin', cls: 'bg-slate-100 text-slate-600' },
  };
  const entry = map[status];
  return (
    <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${entry.cls}`}>
      {entry.label}
    </span>
  );
}

export default function ConsentPage() {
  const { user, refreshSummary } = useAuth();
  const { showToast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const systemRevision = useWorkspaceRevision();
  const isOwner = user?.role === 'Owner';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [items, setItems] = useState<CustomerConsent[]>([]);
  const [counts, setCounts] = useState<ConsentCounts>({
    all: 0,
    aktif: 0,
    kedaluwarsa: 0,
    optOut: 0,
    tanpaIzin: 0,
  });
  const [filter, setFilter] = useState<'all' | ConsentStatus>('all');
  const [optOutId, setOptOutId] = useState('#PLG-8842');
  const [optOutSource, setOptOutSource] = useState('Balasan Pesan (STOP)');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [redactTarget, setRedactTarget] = useState<string | null>(null);
  const [renewTarget, setRenewTarget] = useState<CustomerConsent | null>(null);
  const [optOutFeedback, setOptOutFeedback] = useState<InlineFeedbackState | null>(null);
  const [tableFeedback, setTableFeedback] = useState<InlineFeedbackState | null>(null);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.getConsents();
      setItems(res.items);
      setCounts(res.counts);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat daftar consent pelanggan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, systemRevision]);

  async function handleRevoke(customerId: string, source: string, key: string) {
    setBusyKey(key);
    const setTargetFeedback = key === 'form' ? setOptOutFeedback : setTableFeedback;
    setTargetFeedback(null);
    try {
      const res = await api.revokeConsent(customerId, source);
      setTargetFeedback({
        tone: 'warn',
        title: `Opt-out ${customerId} dicatat`,
        message: res.message,
        hint: 'Consent Gate langsung memblokir pesan promosi ke pelanggan ini dan menulis baris CONSENT_REVOKED.',
      });
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      setTargetFeedback({
        tone: 'error',
        title: 'Gagal mencabut izin',
        message: err instanceof Error ? err.message : 'Gagal mencabut izin.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleConfirmRedact() {
    if (!redactTarget) return;
    const customerId = redactTarget;
    setBusyKey(`redact:${customerId}`);
    setTableFeedback(null);
    try {
      const res = await api.redactCustomer(customerId);
      setRedactTarget(null);
      setTableFeedback({
        tone: 'ok',
        title: `Redaksi UU PDP selesai (${customerId})`,
        message: `Tercatat di Scope Ledger #${res.ledgerRowNo} tanpa merusak rantai hash.`,
      });
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      setTableFeedback({
        tone: 'error',
        title: 'Redaksi UU PDP gagal',
        message: err instanceof Error ? err.message : 'Redaksi gagal.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRenew(customerId: string, reconsentEvidence?: string) {
    setBusyKey(`renew:${customerId}`);
    setTableFeedback(null);
    try {
      const res = await api.renewConsent(customerId, reconsentEvidence);
      setRenewTarget(null);
      setTableFeedback({
        tone: 'ok',
        title: `Izin promosi ${customerId} diperbarui`,
        message: res.message,
      });
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      setTableFeedback({
        tone: 'error',
        title: 'Pembaruan izin gagal',
        message: err instanceof Error ? err.message : 'Gagal memperbarui izin.',
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    await handleRevoke(optOutId, optOutSource, 'form');
  }

  async function handleResetDemo() {
    if (!isOwner) {
      showToast('Akses ditolak: hanya Owner yang dapat mereset demo.', 'error');
      return;
    }
    setBusyKey('reset');
    try {
      const res = await api.resetDemo();
      setFilter('all');
      showToast(res.message, 'info');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.code === 'RESET_DEMO_DISABLED')) {
        showToast('Reset otomatis dikunci pada mode produksi ketat (ALLOW_DEMO_LOGIN=false).', 'info');
      } else {
        showToast(err instanceof Error ? err.message : 'Gagal mereset demo.', 'error');
      }
    } finally {
      setBusyKey(null);
    }
  }

  const tabs: Array<{ key: 'all' | ConsentStatus; label: string; count: number }> = [
    { key: 'all', label: 'Semua', count: counts.all },
    { key: 'aktif', label: 'Aktif', count: counts.aktif },
    { key: 'kedaluwarsa', label: 'Kedaluwarsa', count: counts.kedaluwarsa },
    { key: 'opt-out', label: 'Opt-out', count: counts.optOut },
    { key: 'tanpa-izin', label: 'Tanpa Izin', count: counts.tanpaIzin },
  ];

  const filtered = items.filter((row) => (filter === 'all' ? true : row.promoStatus === filter));

  if (loading) {
    return <ConsentSkeleton />;
  }

  if (loadError) {
    return (
      <div role="alert" className="bg-white border border-tier-3/40 rounded-2xl p-6 flex flex-col gap-3">
        <p className="font-title text-title-md text-tier-3">Gagal memuat Consent Pelanggan</p>
        <p className="font-body text-body-sm text-on-surface-variant">{loadError}</p>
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
          <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
            Consent &amp; Opt-out · UU PDP
          </span>
          <h1 className="font-headline text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-950 mt-1">
            Consent Pelanggan,{' '}
            <span className="text-slate-400 font-medium">izin per tujuan &amp; opt-out instan.</span>
          </h1>
          <p className="font-body text-body-md text-slate-600 mt-1">
            Kelola izin promosi dan transaksional pelanggan sintetis; pencabutan berlaku seketika pada Consent Gate.
          </p>
        </div>
        <span className="font-mono text-mono-sm px-3 py-1.5 rounded-full bg-white border border-slate-200/90 text-secondary shadow-sm">
          PII TERMASK · TANPA DATA MENTAH
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        <div className="flex flex-col gap-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
            {/* Filter Tab horizontal scroll halus tanpa scrollbar kasar di mobile */}
            <div
              className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full items-center gap-1 p-1 rounded-2xl bg-white border border-slate-200/80 shadow-sm"
              role="tablist"
              aria-label="Filter status izin promosi"
            >
              {tabs.map((t) => {
                const active = filter === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(t.key)}
                    className={`relative min-h-[38px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl font-label text-label-sm whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 hover:text-on-surface'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="consentFilterTab"
                        transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_NAV}
                        className="absolute inset-0 rounded-xl bg-[#112250]"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">
                      {t.label} ({t.count})
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-mono-sm text-[#3C5070]">0 PII mentah</span>
          </div>

          <InlineFeedback feedback={tableFeedback} onDismiss={() => setTableFeedback(null)} />

          <div className="hidden md:block bg-[#FDFBF7] border border-[#D9CBC2] rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(17,34,80,0.04),0_8px_24px_-12px_rgba(17,34,80,0.08)]">
            <div className="overflow-x-auto lg-scroll-thin">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] uppercase tracking-[0.06em] font-label text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">ID Anonim</th>
                    <th className="px-3.5 py-3">Izin Promosi</th>
                    <th className="px-3.5 py-3">Transaksional</th>
                    <th className="px-3.5 py-3">Sumber &amp; Berlaku</th>
                    <th className="px-3.5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-body-sm">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-on-surface-variant">
                        Tidak ada profil pelanggan pada kategori filter ini.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((row) => {
                      const isRedacted = Boolean(
                        row.redactedAt || row.sourceAndValidity.startsWith('[REDACTED-')
                      );
                      return (
                        <tr key={row.id} className={isRedacted ? 'bg-slate-50/80' : 'hover:bg-slate-50/70 transition-colors'}>
                          <td className="px-4 py-3.5 font-mono font-medium text-on-surface whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{row.id}</span>
                              {isRedacted ? (
                                <span className="px-2 py-0.5 rounded-full bg-[#112250] text-[#F5F0E9] font-label text-[10px]">
                                  Direduksi UU PDP
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">{promoPill(row.promoStatus)}</td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                                row.transactionalStatus === 'aktif'
                                  ? 'bg-tier-1-container text-on-tier-1-container'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {row.transactionalStatus === 'aktif' ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-on-surface-variant whitespace-nowrap">
                            {row.sourceAndValidity}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            {row.promoStatus === 'aktif' ? (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void handleRevoke(row.id, 'Tindakan Manual Admin', `revoke:${row.id}`)
                                }
                                className="min-h-[34px] px-3 py-1 rounded-full border border-tier-3/40 text-tier-3 hover:bg-tier-3 hover:text-on-tier-3 font-label text-label-sm transition-colors"
                              >
                                Cabut Izin
                              </button>
                            ) : row.promoStatus === 'opt-out' ? (
                              <button
                                type="button"
                                disabled={!isOwner || busyKey !== null}
                                title={isOwner ? 'Aktifkan ulang dengan bukti re-consent tertulis' : 'Khusus Owner'}
                                onClick={() => setRenewTarget(row)}
                                className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm transition-colors ${
                                  isOwner
                                    ? 'border-primary/40 text-primary hover:bg-primary hover:text-on-primary'
                                    : 'border-slate-200 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                {isOwner ? 'Aktifkan Ulang' : 'Tercabut (Owner)'}
                              </button>
                            ) : row.promoStatus === 'kedaluwarsa' ? (
                              <button
                                type="button"
                                disabled={!isOwner || busyKey !== null}
                                title={isOwner ? 'Perbarui masa berlaku izin promosi' : 'Khusus Owner'}
                                onClick={() => void handleRenew(row.id)}
                                className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm transition-colors ${
                                  isOwner
                                    ? 'border-primary/40 text-primary hover:bg-primary hover:text-on-primary'
                                    : 'border-slate-200 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                {isOwner ? 'Minta Ulang' : 'Khusus Owner'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void handleRevoke(row.id, 'Catat Opt-out Awal', `revoke:${row.id}`)
                                }
                                className="min-h-[34px] px-3 py-1 rounded-full border border-slate-200 bg-slate-50 text-on-surface hover:bg-slate-100 font-label text-label-sm transition-colors"
                              >
                                Catat Opt-out
                              </button>
                            )}
                            {isOwner && !isRedacted ? (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => setRedactTarget(row.id)}
                                className="ml-2 min-h-[34px] px-3 py-1 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 font-label text-label-sm transition-colors"
                              >
                                Redaksi UU PDP
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Customer Consent Cards (< md) */}
          <div className="md:hidden flex flex-col gap-3">
            {filtered.length === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center text-on-surface-variant font-body text-body-sm">
                Tidak ada profil pelanggan pada kategori filter ini.
              </div>
            ) : (
              filtered.map((row) => {
                const isRedacted = Boolean(
                  row.redactedAt || row.sourceAndValidity.startsWith('[REDACTED-')
                );
                return (
                  <div
                    key={`mob-${row.id}`}
                    className={`rounded-2xl border border-slate-200/85 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_-10px_rgba(15,23,42,0.08)] flex flex-col gap-3 ${
                      isRedacted ? 'bg-slate-50/90' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="font-mono font-semibold text-slate-950">{row.id}</span>
                        {isRedacted ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#112250] text-[#F5F0E9] font-label text-[10px]">
                            Direduksi UU PDP
                          </span>
                        ) : null}
                      </div>
                      <div className="shrink-0">{promoPill(row.promoStatus)}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-600">
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                          row.transactionalStatus === 'aktif'
                            ? 'bg-tier-1-container text-on-tier-1-container'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Transaksional: {row.transactionalStatus === 'aktif' ? 'Aktif' : 'Nonaktif'}
                      </span>
                      <span className="text-slate-500 break-words">{row.sourceAndValidity}</span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      {row.promoStatus === 'aktif' ? (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void handleRevoke(row.id, 'Tindakan Manual Admin', `revoke:${row.id}`)
                          }
                          className="min-h-[40px] flex-1 px-3 py-1.5 rounded-xl border border-tier-3/40 text-tier-3 hover:bg-tier-3 hover:text-on-tier-3 font-label text-label-sm transition-colors"
                        >
                          Cabut Izin
                        </button>
                      ) : row.promoStatus === 'opt-out' ? (
                        <button
                          type="button"
                          disabled={!isOwner || busyKey !== null}
                          onClick={() => setRenewTarget(row)}
                          className={`min-h-[40px] flex-1 px-3 py-1.5 rounded-xl border font-label text-label-sm transition-colors ${
                            isOwner
                              ? 'border-primary/40 text-primary hover:bg-primary hover:text-on-primary'
                              : 'border-slate-200 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {isOwner ? 'Aktifkan Ulang' : 'Tercabut (Owner)'}
                        </button>
                      ) : row.promoStatus === 'kedaluwarsa' ? (
                        <button
                          type="button"
                          disabled={!isOwner || busyKey !== null}
                          onClick={() => void handleRenew(row.id)}
                          className={`min-h-[40px] flex-1 px-3 py-1.5 rounded-xl border font-label text-label-sm transition-colors ${
                            isOwner
                              ? 'border-primary/40 text-primary hover:bg-primary hover:text-on-primary'
                              : 'border-slate-200 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {isOwner ? 'Minta Ulang' : 'Khusus Owner'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void handleRevoke(row.id, 'Catat Opt-out Awal', `revoke:${row.id}`)
                          }
                          className="min-h-[40px] flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-on-surface font-label text-label-sm"
                        >
                          Catat Opt-out
                        </button>
                      )}
                      {isOwner && !isRedacted ? (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => setRedactTarget(row.id)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-label text-label-sm"
                        >
                          Redaksi UU PDP
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Kolom Kanan Sticky: Catat Opt-out + Kontrol Ruang Kerja */}
        <div className="xl:sticky xl:top-24 flex flex-col gap-4 min-w-0">
          <SpotlightCard
            as="section"
            variant="light"
            className="bg-[#FDFBF7] border border-[#D9CBC2] rounded-2xl p-6 flex flex-col gap-4 shadow-[0_1px_2px_rgba(17,34,80,0.04),0_8px_24px_-12px_rgba(17,34,80,0.08)]"
          >
            <div>
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-tier-3">
                Alur Cabut Izin Instan
              </span>
              <h2 className="font-title text-title-lg text-on-surface mt-1">
                Catat Opt-out Pelanggan
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Berlaku seketika pada Consent Gate dan menulis baris{' '}
                <span className="font-mono text-on-surface">CONSENT_REVOKED</span>.
              </p>
            </div>

            <form onSubmit={(e) => void handleFormSubmit(e)} className="flex flex-col gap-3" noValidate>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">
                  ID Pelanggan (Termask)
                </span>
                <input
                  type="text"
                  value={optOutId}
                  onChange={(e) => setOptOutId(e.target.value)}
                  placeholder="#PLG-XXXX"
                  className="px-3 py-2 rounded-xl border border-[#D9CBC2] bg-white font-mono text-mono-md focus:border-[#112250] focus:ring-2 focus:ring-[#112250]/15"
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">
                  Sumber Permintaan
                </span>
                <GlassSelect
                  value={optOutSource}
                  onChange={setOptOutSource}
                  options={OPT_OUT_SOURCE_OPTIONS}
                  ariaLabel="Sumber permintaan opt-out"
                />
              </div>

              <InlineFeedback feedback={optOutFeedback} onDismiss={() => setOptOutFeedback(null)} />

              <MagneticButton disabled={busyKey !== null} className="w-full">
                <motion.button
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  type="submit"
                  disabled={busyKey !== null}
                  aria-busy={busyKey === 'form'}
                  className="min-h-[42px] w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-tier-3 text-on-tier-3 hover:bg-error hover:-translate-y-px font-label text-label-md transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-[#112250]/40 focus-visible:ring-offset-2"
                >
                  {busyKey === 'form' ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Ban className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {busyKey === 'form' ? 'Menyimpan opt-out ke Ledger...' : 'Simpan Opt-Out'}
                  </span>
                </motion.button>
              </MagneticButton>
            </form>
          </SpotlightCard>

          <section className="rounded-2xl bg-[#112250] border border-[#3C5070]/65 text-on-obsidian p-6 flex flex-col gap-2.5 shadow-[0_20px_50px_-24px_rgba(17,34,80,0.48)]">
            <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#E0C58F]">
              Kontrol Ruang Kerja
            </span>
            <h2 className="font-title text-title-lg text-[#F5F0E9]">
              Preset Simulasi 4 Menit
            </h2>
            <p className="font-body text-body-sm text-[#C4CEDF]">
              Kembalikan stok Produk A (6 sak · Tier 2), Produk B (180 karton · Tier 3), dan 4 profil consent ke kondisi awal demo.
            </p>
            <motion.button
              whileTap={isOwner && !prefersReducedMotion ? { scale: 0.985 } : undefined}
              type="button"
              disabled={!isOwner || busyKey !== null}
              title={!isOwner ? 'Khusus Owner' : undefined}
              onClick={() => void handleResetDemo()}
              className={`mt-2 min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md transition-colors ${
                isOwner
                  ? 'bg-[#FDFBF7] text-[#112250] hover:bg-[#E0C58F]'
                  : 'bg-[#182C61] text-[#C4CEDF]/70 border border-[#3C5070]/60 cursor-not-allowed'
              }`}
            >
              {busyKey === 'reset' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : isOwner ? (
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isOwner ? 'Reset Demo Sekarang' : 'Khusus Owner'}</span>
            </motion.button>
          </section>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(redactTarget)}
        title={`Redaksi-Poros UU PDP (${redactTarget ?? ''})`}
        body="Data pribadi internal pelanggan akan diganti token mati permanen tanpa merusak rantai hash Scope Ledger. Status promosi & transaksional dinonaktifkan."
        danger
        busy={busyKey === `redact:${redactTarget}`}
        confirmText="Jalankan Redaksi UU PDP"
        onCancel={() => setRedactTarget(null)}
        onConfirm={() => void handleConfirmRedact()}
      />

      <ConfirmModal
        open={Boolean(renewTarget)}
        title={`Aktifkan Ulang Izin Promosi (${renewTarget?.id ?? ''})`}
        body="Pelanggan ini sebelumnya berstatus opt-out. Masukkan referensi bukti re-consent tertulis (minimal 8 karakter) agar perubahan dapat dicatat sah ke Scope Ledger."
        inputLabel="Bukti Re-consent Pelanggan (min. 8 karakter)"
        inputPlaceholder="Contoh: Form WhatsApp Opt-in 25 Des 2026"
        inputRequired
        busy={busyKey === `renew:${renewTarget?.id}`}
        confirmText="Aktifkan & Catat Ledger"
        onCancel={() => setRenewTarget(null)}
        onConfirm={(evidence) => {
          if (!renewTarget) return;
          if (evidence.trim().length < 8) {
            showToast('Bukti re-consent minimal 8 karakter wajib diisi.', 'warn');
            return;
          }
          void handleRenew(renewTarget.id, evidence.trim());
        }}
      />
    </>
  );
}
