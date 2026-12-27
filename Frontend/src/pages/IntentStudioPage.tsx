import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Loader2,
  Lock,
  ScanSearch,
} from 'lucide-react';
import type { PolicyVersion, ToolPermissions } from '@shared/policy-engine/types';
import { formatIDR, formatNum } from '@shared/policy-engine/router';
import { useWorkspaceRevision } from '@/components/layout/AppShell';
import { InlineFeedback, type InlineFeedbackState } from '@/components/ui/InlineFeedback';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { IntentStudioSkeleton } from '@/components/ui/Skeletons';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';

interface DraftIntentState {
  ruleText: string;
  tools: ToolPermissions;
  thresholdRaw: string;
  ttlHours: number;
  minStock: number;
  requirePromoConsent: boolean;
  conflicts: string[];
  warnings: string[];
}

export default function IntentStudioPage() {
  const { user, refreshSummary } = useAuth();
  const { showToast } = useToast();
  const [mobileJsonOpen, setMobileJsonOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const systemRevision = useWorkspaceRevision();
  const isOwner = user?.role === 'Owner';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [active, setActive] = useState<PolicyVersion | null>(null);
  const [history, setHistory] = useState<PolicyVersion[]>([]);
  const [draft, setDraft] = useState<DraftIntentState | null>(null);
  const [parsing, setParsing] = useState(false);
  const [activating, setActivating] = useState(false);
  const [ttlManuallyEdited, setTtlManuallyEdited] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [compileFeedback, setCompileFeedback] = useState<InlineFeedbackState | null>(null);
  const [activateFeedback, setActivateFeedback] = useState<InlineFeedbackState | null>(null);
  const [compileSource, setCompileSource] = useState<{
    llmUsed: boolean;
    modelId?: string;
    latencyMs?: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.getIntents();
      setActive(res.active);
      setHistory(res.history);
      setDraft({
        ruleText: res.active.ruleText,
        tools: { ...res.active.tools },
        thresholdRaw: formatNum(res.active.maxPoTier2Idr),
        ttlHours: res.active.tier3TtlHours,
        minStock: res.active.minStockTrigger,
        requirePromoConsent: res.active.requirePromoConsent,
        conflicts: [],
        warnings: [],
      });
      setTtlManuallyEdited(false);
      setCompileSource(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat aturan Intent Studio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, systemRevision]);

  async function handleCompile(useManualThreshold: boolean, overrideThreshold?: number, overrideTtl?: number) {
    if (!draft || !isOwner) return;
    setParsing(true);
    try {
      const manualThreshold = useManualThreshold
        ? (overrideThreshold ?? (parseInt(draft.thresholdRaw.replace(/\D/g, ''), 10) || 0))
        : undefined;
      const res = await api.compileIntent({
        ruleText: draft.ruleText,
        manualThresholdIdr: manualThreshold,
        ...(ttlManuallyEdited || overrideTtl !== undefined
          ? { manualTtlHours: overrideTtl ?? draft.ttlHours }
          : {}),
      });
      const c = res.compiled;
      const usedLlm = Boolean(res.llmUsed);
      setCompileSource({
        llmUsed: usedLlm,
        modelId: res.llmMeta?.modelId,
        latencyMs: res.llmMeta?.latencyMs,
      });
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              minStock: c.minStockTrigger,
              thresholdRaw: formatNum(c.maxPoTier2Idr),
              ttlHours: c.tier3TtlHours,
              requirePromoConsent: c.requirePromoConsent,
              conflicts: c.conflicts,
              warnings: c.warnings,
            }
          : prev
      );
      if (!useManualThreshold) {
        const sourceLabel = usedLlm ? 'LLM Gerbang A' : 'Parser deterministik';
        setCompileFeedback({
          tone: c.conflicts.length > 0 ? 'warn' : 'ok',
          title:
            c.conflicts.length > 0
              ? 'Pratinjau aturan mendeteksi konflik angka'
              : `Pratinjau siap (${sourceLabel})`,
          message: `Ambang Tier 2: ${formatIDR(c.maxPoTier2Idr)}, stok minimum < ${c.minStockTrigger} unit, TTL Tier 3 ${c.tier3TtlHours} jam.`,
          hint:
            c.conflicts.length > 0
              ? 'Sesuaikan angka ambang atau teks aturan sebelum menekan Terapkan Aturan Ini.'
              : 'Periksa skema JSON di panel kanan lalu tekan Terapkan Aturan Ini untuk menyimpan ke D1.',
        });
      }
    } catch (err) {
      setCompileFeedback({
        tone: 'error',
        title: 'Gagal menyusun pratinjau aturan',
        message: err instanceof Error ? err.message : 'Gagal mem-parse aturan.',
        hint: 'Periksa format nominal (contoh: Rp5.000.000) lalu coba lagi.',
      });
    } finally {
      setParsing(false);
    }
  }

  async function handleActivate() {
    if (!draft) return;
    if (!isOwner) {
      setActivateFeedback({
        tone: 'warn',
        title: 'Khusus peran Owner',
        message: 'Hanya Owner yang dapat mengaktifkan versi aturan baru di server.',
      });
      return;
    }
    const thresholdValue = parseInt(draft.thresholdRaw.replace(/\D/g, ''), 10) || 0;
    setActivating(true);
    setActivateFeedback(null);
    try {
      const res = await api.activateIntent({
        ruleText: draft.ruleText,
        tools: draft.tools,
        minStockTrigger: draft.minStock,
        maxPoTier2Idr: thresholdValue,
        tier3TtlHours: draft.ttlHours,
        requirePromoConsent: draft.requirePromoConsent,
      });
      setActivateFeedback({
        tone: 'ok',
        title: 'Versi aturan baru aktif',
        message: res.message,
        hint: 'Semua evaluasi Pre-Action Gate berikutnya langsung memakai versi ini.',
      });
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      setActivateFeedback({
        tone: 'error',
        title: 'Aktivasi aturan gagal',
        message: err instanceof Error ? err.message : 'Gagal mengaktifkan aturan.',
      });
    } finally {
      setActivating(false);
    }
  }

  const numericThreshold = draft
    ? parseInt(draft.thresholdRaw.replace(/\D/g, ''), 10) || 0
    : 0;

  const { draftJsonLines, baselineJsonLines, hasJsonChanges, draftJsonString } = useMemo(() => {
    if (!draft || !active) {
      return {
        draftJsonLines: [] as string[],
        baselineJsonLines: [] as string[],
        hasJsonChanges: false,
        draftJsonString: '',
      };
    }
    const baselineObj = {
      rule_version: active.version,
      min_stock_trigger: active.minStockTrigger,
      max_po_tier2_idr: active.maxPoTier2Idr,
      aggregation_window_days: active.aggregationWindowDays,
      require_promo_consent: active.requirePromoConsent,
      forbid_raw_pii_to_llm: active.forbidRawPiiToLlm,
      tier3_ttl_hours: active.tier3TtlHours,
      tools: {
        read_stock: active.tools.readStock,
        draft_po: active.tools.draftPO,
        draft_customer_msg: active.tools.draftCustomerMsg,
      },
    };
    const draftObj = {
      rule_version: active.version,
      min_stock_trigger: draft.minStock,
      max_po_tier2_idr: numericThreshold,
      aggregation_window_days: active.aggregationWindowDays,
      require_promo_consent: draft.requirePromoConsent,
      forbid_raw_pii_to_llm: active.forbidRawPiiToLlm,
      tier3_ttl_hours: draft.ttlHours,
      tools: {
        read_stock: draft.tools.readStock,
        draft_po: draft.tools.draftPO,
        draft_customer_msg: draft.tools.draftCustomerMsg,
      },
    };
    const baseStr = JSON.stringify(baselineObj, null, 2);
    const nextStr = JSON.stringify(draftObj, null, 2);
    return {
      draftJsonLines: nextStr.split('\n'),
      baselineJsonLines: baseStr.split('\n'),
      hasJsonChanges: baseStr !== nextStr || draft.ruleText !== active.ruleText,
      draftJsonString: nextStr,
    };
  }, [active, draft, numericThreshold]);

  async function handleCopyJson() {
    if (!draftJsonString) return;
    try {
      await navigator.clipboard.writeText(draftJsonString);
      setCopiedJson(true);
      showToast('Skema aturan JSON disalin ke papan klip.', 'info');
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      showToast('Tidak dapat menyalin JSON di konteks browser ini.', 'warn');
    }
  }

  if (loading) {
    return <IntentStudioSkeleton />;
  }

  if (loadError || !active || !draft) {
    return (
      <div role="alert" className="bg-white border border-tier-3/40 rounded-2xl p-6 flex flex-col gap-3">
        <p className="font-title text-title-md text-tier-3">Gagal memuat Intent Studio</p>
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
          <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Intent Studio</span>
          <h1 className="font-headline text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-950 mt-1">
            Intent Studio,{' '}
            <span className="text-slate-400 font-medium">penguncian aturan deterministik.</span>
          </h1>
          <p className="font-body text-body-md text-slate-600 mt-1">
            Tulis tujuan bisnis dalam bahasa sehari-hari; parser server mengunci angka, izin alat, dan status izin promosi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isOwner ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-tier-2-container/80 border border-tier-2/30 text-on-tier-2-container font-label text-label-sm">
              <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Mode Baca · Khusus Owner</span>
            </span>
          ) : null}
          <span className="font-mono text-mono-sm px-3 py-1.5 rounded-full bg-[#FDFBF7] border border-[#D9CBC2] text-[#112250] shadow-sm">
            {active.version} · AKTIF ({active.dateLabel})
          </span>
        </div>
      </div>

      {!isOwner ? (
        <div className="mb-5 rounded-2xl border border-[#D9CBC2] bg-[#FDFBF7] p-4 flex items-center gap-3 text-body-sm text-[#3C5070]">
          <span className="w-8 h-8 rounded-xl bg-[#ECE5DC] border border-[#D9CBC2] flex items-center justify-center shrink-0 text-[#3C5070]">
            <Lock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p>
            <strong className="text-[#112250]">Mode Baca (Staf):</strong> Anda dapat meninjau kebijakan aktif beserta skema JSON. Perubahan dan penerapan aturan dikunci khusus untuk peran <strong>Owner</strong>.
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.2fr)_420px] gap-5 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          <SpotlightCard
            as="section"
            variant="light"
            className="bg-[#FDFBF7] border border-[#D9CBC2] rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-[0_1px_2px_rgba(17,34,80,0.04),0_8px_24px_-12px_rgba(17,34,80,0.08)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-title text-title-md text-[#112250]">
                01 · Aturan Bahasa Alami
              </h2>
              {compileSource ? (
                <span
                  className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] ${
                    compileSource.llmUsed
                      ? 'bg-[#ECE5DC] text-[#112250]'
                      : 'bg-[#ECE5DC] text-[#3C5070] border border-[#D9CBC2]'
                  }`}
                >
                  {compileSource.llmUsed
                    ? `LLM Gerbang A${compileSource.latencyMs !== undefined ? ` · ${compileSource.latencyMs} ms` : ''}`
                    : 'Parser Deterministik'}
                </span>
              ) : (
                <span className="font-mono text-mono-sm text-secondary">
                  {isOwner ? 'Siap Diuji' : 'Kebijakan Aktif'}
                </span>
              )}
            </div>
            <label className="sr-only" htmlFor="gr-intent-rule-text">
              Teks aturan bisnis
            </label>
            <textarea
              id="gr-intent-rule-text"
              rows={4}
              disabled={!isOwner}
              title={!isOwner ? 'Khusus Owner' : undefined}
              value={draft.ruleText}
              onChange={(e) => {
                setDraft({ ...draft, ruleText: e.target.value });
                setTtlManuallyEdited(false);
              }}
              className={`w-full p-3.5 rounded-xl border font-body text-body-md transition-all duration-200 ${
                isOwner
                  ? 'border-[#D9CBC2] bg-white text-[#112250] focus:border-[#112250] focus:ring-2 focus:ring-[#112250]/15'
                  : 'border-[#D9CBC2]/80 bg-[#F5F0E9] text-[#3C5070] cursor-not-allowed'
              }`}
            />
            <InlineFeedback feedback={compileFeedback} onDismiss={() => setCompileFeedback(null)} />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 px-5 sm:px-6 pb-4 rounded-b-2xl border-t border-[#D9CBC2]/80 bg-[#F5F0E9]/80">
              <span className="font-body text-body-sm text-[#3C5070]">
                Mendukung format Rp5.000.000, 3,5 juta, dan batas jam TTL.
              </span>
              <motion.button
                whileTap={isOwner && !prefersReducedMotion ? { scale: 0.985 } : undefined}
                type="button"
                disabled={!isOwner || parsing}
                aria-busy={parsing}
                title={!isOwner ? 'Khusus Owner' : undefined}
                onClick={() => void handleCompile(false)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-label text-label-sm transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-[#112250]/40 focus-visible:ring-offset-2 ${
                  isOwner
                    ? 'bg-[#112250] text-[#F5F0E9] hover:bg-[#1B3370] hover:-translate-y-px'
                    : 'bg-[#D9CBC2] text-[#3C5070] cursor-not-allowed'
                }`}
              >
                {parsing ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : isOwner ? (
                  <ScanSearch className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>
                  {parsing
                    ? 'Menyusun pratinjau aturan...'
                    : isOwner
                      ? 'Uji Aturan'
                      : 'Khusus Owner'}
                </span>
              </motion.button>
            </div>
          </SpotlightCard>

          <section className="bg-[#FDFBF7] border border-[#D9CBC2] rounded-2xl p-6 flex flex-col gap-4 shadow-[0_1px_2px_rgba(17,34,80,0.04),0_8px_24px_-12px_rgba(17,34,80,0.08)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-title-md text-on-surface">
                02 · Izin Alat &amp; Ambang Nominal
              </h2>
              {!isOwner ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  <span>Khusus Owner</span>
                </span>
              ) : null}
            </div>

            <div className="divide-y divide-slate-100">
              <label className={`py-3 flex items-center justify-between gap-4 ${!isOwner ? 'opacity-75' : ''}`}>
                <div>
                  <p className="font-label text-label-md text-on-surface">
                    Baca stok &amp; riwayat penjualan
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Hanya menerima snapshot anonim (SKU, stok, harga).
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  title={!isOwner ? 'Khusus Owner' : undefined}
                  checked={draft.tools.readStock}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tools: { ...draft.tools, readStock: e.target.checked },
                    })
                  }
                  className="w-5 h-5 rounded border-slate-300 text-primary focus:ring-primary disabled:opacity-50"
                />
              </label>
              <label className={`py-3 flex items-center justify-between gap-4 ${!isOwner ? 'opacity-75' : ''}`}>
                <div>
                  <p className="font-label text-label-md text-on-surface">
                    Susun draf PO ke pemasok
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Tidak pernah terkirim tanpa persetujuan Tier 2 atau Tier 3.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  title={!isOwner ? 'Khusus Owner' : undefined}
                  checked={draft.tools.draftPO}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tools: { ...draft.tools, draftPO: e.target.checked },
                    })
                  }
                  className="w-5 h-5 rounded border-slate-300 text-primary focus:ring-primary disabled:opacity-50"
                />
              </label>
              <label className={`py-3 flex items-center justify-between gap-4 ${!isOwner ? 'opacity-75' : ''}`}>
                <div>
                  <p className="font-label text-label-md text-on-surface">
                    Susun draf pesan pelanggan
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Wajib lolos Consent Gate per tujuan dan masking PII.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  title={!isOwner ? 'Khusus Owner' : undefined}
                  checked={draft.tools.draftCustomerMsg}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tools: { ...draft.tools, draftCustomerMsg: e.target.checked },
                    })
                  }
                  className="w-5 h-5 rounded border-slate-300 text-primary focus:ring-primary disabled:opacity-50"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Ambang Tier 3 (Rp)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={!isOwner}
                  title={!isOwner ? 'Khusus Owner' : undefined}
                  value={draft.thresholdRaw}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, '');
                    const val = parseInt(raw, 10) || 0;
                    setDraft({ ...draft, thresholdRaw: formatNum(val) });
                  }}
                  onBlur={() => {
                    if (!isOwner) return;
                    const val = parseInt(draft.thresholdRaw.replace(/\D/g, ''), 10) || 0;
                    void handleCompile(true, val);
                  }}
                  className={`px-3 py-2 rounded-xl border font-mono text-mono-md tabular-nums ${
                    isOwner
                      ? 'border-slate-200/90 bg-white focus:border-primary focus:ring-1 focus:ring-primary/20'
                      : 'border-slate-200/70 bg-slate-50 text-slate-500 cursor-not-allowed'
                  }`}
                />
                <span className="font-body text-body-sm text-on-surface-variant">
                  Termasuk agregasi PO 7 hari per pemasok.
                </span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">
                  Batas Waktu Tier 3 (TTL Jam)
                </span>
                <input
                  type="number"
                  min={1}
                  max={168}
                  disabled={!isOwner}
                  title={!isOwner ? 'Khusus Owner' : undefined}
                  value={draft.ttlHours}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(168, parseInt(e.target.value, 10) || 24));
                    setTtlManuallyEdited(true);
                    setDraft({ ...draft, ttlHours: val });
                  }}
                  className={`px-3 py-2 rounded-xl border font-mono text-mono-md tabular-nums ${
                    isOwner
                      ? 'border-slate-200/90 bg-white focus:border-primary focus:ring-1 focus:ring-primary/20'
                      : 'border-slate-200/70 bg-slate-50 text-slate-500 cursor-not-allowed'
                  }`}
                />
                <span className="font-body text-body-sm text-on-surface-variant">
                  Lewat batas waktu = batal otomatis (gugur aman).
                </span>
              </label>
            </div>
          </section>

          <section className="bg-white border border-slate-200/80 rounded-2xl p-6 flex flex-col gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.08)]">
            <h2 className="font-title text-title-md text-on-surface">03 · Riwayat Versi</h2>
            <div className="divide-y divide-slate-100">
              {history.map((h) => {
                const isRowActive = h.status === 'Aktif';
                return (
                  <div
                    key={h.version}
                    className="py-3 flex flex-wrap items-center justify-between gap-2 text-body-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-on-surface">{h.version}</span>
                      <span className="text-on-surface-variant">
                        {h.actor} · {h.timestampLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-on-surface">
                        {formatIDR(h.maxPoTier2Idr)}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          isRowActive
                            ? 'bg-tier-1-container text-on-tier-1-container'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {h.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Kolom Kanan Sticky: Validasi + Dark JSON Code Editor */}
        <div className="xl:sticky xl:top-24 flex flex-col gap-4 min-w-0">
          <section className="bg-white border border-slate-200/80 rounded-2xl p-6 flex flex-col gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.08)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
                  Pratinjau Dua Lapis
                </span>
                <h2 className="font-title text-title-lg text-on-surface">
                  Validasi &amp; Kunci Aturan
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-label text-label-sm tabular-nums ${
                  draft.conflicts.length === 0
                    ? 'bg-tier-1-container text-on-tier-1-container'
                    : 'bg-tier-2-container text-on-tier-2-container'
                }`}
              >
                {draft.conflicts.length} Konflik
              </span>
            </div>

            {draft.conflicts.length > 0 ? (
              <div className="p-3 rounded-xl bg-tier-2-container text-on-tier-2-container font-body text-body-sm flex flex-col gap-1" role="alert">
                {draft.conflicts.map((c) => (
                  <p key={c}>· {c}</p>
                ))}
              </div>
            ) : null}

            {draft.warnings.length > 0 ? (
              <div className="p-3 rounded-xl bg-tier-3-container/80 text-on-tier-3-container font-body text-body-sm flex items-start gap-2" role="alert">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-tier-3" aria-hidden="true" />
                <div className="flex flex-col gap-1">
                  {draft.warnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-2 text-body-sm">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-tier-1 shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  <strong>Sistem akan:</strong> Memantau stok &lt;{' '}
                  <span className="tabular-nums">{draft.minStock}</span> unit dan menyiapkan draf PO hingga{' '}
                  <span className="tabular-nums">{formatIDR(numericThreshold)}</span> ke Tier 2.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Ban className="w-4 h-4 text-tier-3 shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  <strong>Dilarang:</strong> Mengirim PO &gt;{' '}
                  <span className="tabular-nums">{formatIDR(numericThreshold)}</span> tanpa Owner
                  {draft.requirePromoConsent
                    ? ' atau menghubungi pelanggan tanpa izin promosi aktif.'
                    : ' (cek izin promosi dinonaktifkan pada draf ini).'}
                </p>
              </div>
            </div>

            <div
              className={`p-3 rounded-xl flex items-start gap-2 ${
                draft.conflicts.length === 0
                  ? 'bg-tier-1-container/70 text-on-tier-1-container'
                  : 'bg-tier-2-container text-on-tier-2-container'
              }`}
            >
              <ClipboardCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-body-sm">
                <p className="font-label text-label-sm">
                  {draft.conflicts.length === 0
                    ? 'CEK ANGKA DETERMINISTIK: LOLOS'
                    : 'CEK ANGKA DETERMINISTIK: PERLU PENYESUAIAN'}
                </p>
                <p className="tabular-nums">
                  Ambang {formatIDR(numericThreshold)} · Stok {draft.minStock} unit · TTL {draft.ttlHours} jam.
                </p>
              </div>
            </div>
          </section>

          {/* Modern Dark JSON Code Editor (#112250) - Collapsible di Mobile (< xl) agar CTA langsung terjangkau */}
          <section className="rounded-2xl bg-[#112250] border border-[#3C5070]/65 text-on-obsidian overflow-hidden shadow-[0_20px_50px_-24px_rgba(17,34,80,0.48)] flex flex-col">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#3C5070]/60 bg-[#182C61]/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[#E0C58F] shrink-0" aria-hidden="true" />
                <span className="font-mono text-[12px] text-[#F5F0E9] truncate">
                  policy.{active.version}.json
                </span>
                {hasJsonChanges ? (
                  <span className="px-2 py-0.5 rounded-full bg-[#E0C58F]/15 text-[#E0C58F] font-mono text-[10px] shrink-0">
                    Diubah
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileJsonOpen((v) => !v)}
                  aria-expanded={mobileJsonOpen}
                  className="xl:hidden min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/15 bg-white/[0.05] text-slate-200 font-label text-[11px]"
                >
                  <span>{mobileJsonOpen ? 'Tutup JSON' : 'Lihat JSON'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${mobileJsonOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  aria-label="Salin skema aturan JSON"
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/10 text-slate-200 font-mono text-[11px] transition-colors shrink-0"
                >
                  {copiedJson ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-secondary-container" aria-hidden="true" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div
              data-lenis-scroll-box="true"
              className={`${mobileJsonOpen ? 'block' : 'hidden xl:block'} p-4 overflow-x-auto max-h-[300px] sm:max-h-[340px] overflow-y-auto lg-scroll-dark font-mono text-[12px] leading-relaxed`}
            >
              {draftJsonLines.map((line, idx) => {
                const changed = baselineJsonLines[idx] !== line;
                return (
                  <div
                    key={idx}
                    className={`flex items-start gap-3 px-2 rounded ${
                      changed
                        ? 'bg-secondary-container/10 border-l-2 border-secondary-container'
                        : 'border-l-2 border-transparent'
                    }`}
                  >
                    <span className="w-5 text-right select-none text-slate-600 tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <span className={`whitespace-pre ${changed ? 'text-secondary-container' : 'text-slate-200'}`}>
                      {line}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="p-5 pt-4 border-t border-white/[0.08] flex flex-col gap-3">
              <InlineFeedback
                feedback={activateFeedback}
                onDismiss={() => setActivateFeedback(null)}
              />
              <MagneticButton
                disabled={!isOwner || activating || draft.conflicts.length > 0}
                className="w-full"
              >
                <motion.button
                  whileTap={isOwner && draft.conflicts.length === 0 && !prefersReducedMotion ? { scale: 0.985 } : undefined}
                  type="button"
                  disabled={!isOwner || activating || draft.conflicts.length > 0}
                  aria-busy={activating}
                  title={!isOwner ? 'Khusus Owner' : undefined}
                  onClick={() => void handleActivate()}
                  className={`min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full font-label text-label-md transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-[#E0C58F]/60 ${
                    isOwner && draft.conflicts.length === 0
                      ? 'bg-[#E0C58F] text-[#112250] hover:bg-[#F5F0E9] border border-[#E0C58F]/45 hover:-translate-y-px'
                      : 'bg-[#182C61] text-[#C4CEDF]/70 border border-[#3C5070]/60 cursor-not-allowed'
                  }`}
                >
                  {activating ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {activating
                      ? 'Menyimpan aturan ke D1...'
                      : isOwner
                        ? 'Kunci & Terapkan'
                        : 'Terkunci · Khusus Owner'}
                  </span>
                </motion.button>
              </MagneticButton>
              {!isOwner ? (
                <p className="font-body text-[12px] text-slate-400 text-center">
                  Server menolak aktivasi aturan dari peran Staf (HTTP 403).
                </p>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
