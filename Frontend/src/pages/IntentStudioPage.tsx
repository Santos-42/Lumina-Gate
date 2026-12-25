import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  ScanSearch,
} from 'lucide-react';
import type { PolicyVersion, ToolPermissions } from '@shared/policy-engine/types';
import { formatIDR, formatNum } from '@shared/policy-engine/router';
import { AppShell } from '@/components/layout/AppShell';
import { IntentStudioSkeleton } from '@/components/ui/Skeletons';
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
  const isOwner = user?.role === 'Owner';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [active, setActive] = useState<PolicyVersion | null>(null);
  const [history, setHistory] = useState<PolicyVersion[]>([]);
  const [draft, setDraft] = useState<DraftIntentState | null>(null);
  const [parsing, setParsing] = useState(false);
  const [activating, setActivating] = useState(false);
  const [ttlManuallyEdited, setTtlManuallyEdited] = useState(false);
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
  }, [loadData]);

  async function handleCompile(useManualThreshold: boolean, overrideThreshold?: number, overrideTtl?: number) {
    if (!draft) return;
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
        showToast(
          `${sourceLabel} mengekstrak: ambang ${formatIDR(c.maxPoTier2Idr)}, stok < ${c.minStockTrigger} unit, TTL ${c.tier3TtlHours} jam.`,
          c.conflicts.length > 0 ? 'warn' : 'ok'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mem-parse aturan.', 'error');
    } finally {
      setParsing(false);
    }
  }

  async function handleActivate() {
    if (!draft) return;
    if (!isOwner) {
      showToast('Akses ditolak: hanya Owner yang dapat mengaktifkan versi aturan baru.', 'error');
      return;
    }
    const thresholdValue = parseInt(draft.thresholdRaw.replace(/\D/g, ''), 10) || 0;
    setActivating(true);
    try {
      const res = await api.activateIntent({
        ruleText: draft.ruleText,
        tools: draft.tools,
        minStockTrigger: draft.minStock,
        maxPoTier2Idr: thresholdValue,
        tier3TtlHours: draft.ttlHours,
        requirePromoConsent: draft.requirePromoConsent,
      });
      showToast(res.message, 'ok');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengaktifkan aturan.', 'error');
    } finally {
      setActivating(false);
    }
  }

  const numericThreshold = draft
    ? parseInt(draft.thresholdRaw.replace(/\D/g, ''), 10) || 0
    : 0;

  const jsonPreview = draft && active
    ? {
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
      }
    : null;

  return (
    <AppShell onSystemChanged={() => void loadData()}>
      {loading ? (
        <IntentStudioSkeleton />
      ) : loadError || !active || !draft ? (
        <div role="alert" className="bg-surface-container-lowest border border-tier-3/40 rounded-md p-6 flex flex-col gap-3">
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
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Intent Studio</span>
              <h1 className="font-headline text-headline-lg text-on-surface mt-1">
                Intent Studio,{' '}
                <span className="text-outline">penguncian aturan deterministik.</span>
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Tulis tujuan bisnis dalam bahasa sehari-hari; parser server mengunci angka, izin alat, dan status izin promosi.
              </p>
            </div>
            <span className="font-mono text-mono-sm px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant text-on-surface">
              {active.version} · AKTIF ({active.dateLabel})
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
              <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-title text-title-md text-on-surface">
                    01 · Aturan Bahasa Alami
                  </h2>
                  {compileSource ? (
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] ${
                        compileSource.llmUsed
                          ? 'bg-primary/10 text-primary'
                          : 'bg-surface-container-low text-on-surface-variant border border-outline-variant'
                      }`}
                    >
                      {compileSource.llmUsed
                        ? `LLM Gerbang A${compileSource.latencyMs !== undefined ? ` · ${compileSource.latencyMs} ms` : ''}`
                        : 'Parser Deterministik'}
                    </span>
                  ) : (
                    <span className="font-mono text-mono-sm text-secondary">
                      Belum Dikompilasi
                    </span>
                  )}
                </div>
                <label className="sr-only" htmlFor="gr-intent-rule-text">
                  Teks aturan bisnis
                </label>
                <textarea
                  id="gr-intent-rule-text"
                  rows={4}
                  value={draft.ruleText}
                  onChange={(e) => {
                    setDraft({ ...draft, ruleText: e.target.value });
                    setTtlManuallyEdited(false);
                  }}
                  className="w-full p-3.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Mendukung format Rp5.000.000, 3,5 juta, dan batas jam TTL.
                  </span>
                  <button
                    type="button"
                    disabled={parsing}
                    onClick={() => void handleCompile(false)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary font-label text-label-md transition-colors"
                  >
                    {parsing ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ScanSearch className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>Parse &amp; Pratinjau</span>
                  </button>
                </div>
              </section>

              <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
                <h2 className="font-title text-title-md text-on-surface">
                  02 · Izin Alat &amp; Ambang Nominal
                </h2>
                <div className="divide-y divide-outline-variant">
                  <label className="py-3 flex items-center justify-between gap-4">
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
                      checked={draft.tools.readStock}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          tools: { ...draft.tools, readStock: e.target.checked },
                        })
                      }
                      className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                    />
                  </label>
                  <label className="py-3 flex items-center justify-between gap-4">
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
                      checked={draft.tools.draftPO}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          tools: { ...draft.tools, draftPO: e.target.checked },
                        })
                      }
                      className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                    />
                  </label>
                  <label className="py-3 flex items-center justify-between gap-4">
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
                      checked={draft.tools.draftCustomerMsg}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          tools: { ...draft.tools, draftCustomerMsg: e.target.checked },
                        })
                      }
                      className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-on-surface">Ambang Tier 3 (Rp)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={draft.thresholdRaw}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '');
                        const val = parseInt(raw, 10) || 0;
                        setDraft({ ...draft, thresholdRaw: formatNum(val) });
                      }}
                      onBlur={() => {
                        const val = parseInt(draft.thresholdRaw.replace(/\D/g, ''), 10) || 0;
                        void handleCompile(true, val);
                      }}
                      className="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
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
                      value={draft.ttlHours}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(168, parseInt(e.target.value, 10) || 24));
                        setTtlManuallyEdited(true);
                        setDraft({ ...draft, ttlHours: val });
                      }}
                      className="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Lewat batas waktu = batal otomatis (gugur aman).
                    </span>
                  </label>
                </div>
              </section>

              <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-3">
                <h2 className="font-title text-title-md text-on-surface">03 · Riwayat Versi</h2>
                <div className="divide-y divide-outline-variant">
                  {history.map((h) => {
                    const isActive = h.status === 'Aktif';
                    return (
                      <div
                        key={h.version}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-body-sm"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-medium text-on-surface">{h.version}</span>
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
                              isActive
                                ? 'bg-tier-1-container text-on-tier-1-container'
                                : 'bg-surface-container-low text-on-surface-variant'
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

            <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
              <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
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
                  <div className="p-3 rounded bg-tier-2-container text-on-tier-2-container font-body text-body-sm flex flex-col gap-1" role="alert">
                    {draft.conflicts.map((c) => (
                      <p key={c}>· {c}</p>
                    ))}
                  </div>
                ) : null}

                {draft.warnings.length > 0 ? (
                  <div className="p-3 rounded bg-tier-3-container/80 text-on-tier-3-container font-body text-body-sm flex items-start gap-2" role="alert">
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
                  className={`p-3 rounded flex items-start gap-2 ${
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
                    <p>
                      Ambang {formatIDR(numericThreshold)} · Stok {draft.minStock} unit · TTL {draft.ttlHours} jam.
                    </p>
                  </div>
                </div>
              </section>

              <section className="bg-obsidian border border-obsidian-border text-on-obsidian rounded-md p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-on-obsidian-muted">
                    Skema Aturan JSON
                  </span>
                  <span className="font-mono text-mono-sm text-secondary-container">
                    JSON · {active.version}
                  </span>
                </div>
                <pre
                  data-lenis-prevent
                  className="bg-obsidian-card border border-obsidian-border rounded p-3.5 font-mono text-mono-sm text-secondary-container overflow-x-auto leading-relaxed"
                >
                  {JSON.stringify(jsonPreview, null, 2)}
                </pre>
                <button
                  type="button"
                  disabled={!isOwner || activating || draft.conflicts.length > 0}
                  onClick={() => void handleActivate()}
                  className={`min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full font-label text-label-md transition-colors ${
                    isOwner && draft.conflicts.length === 0
                      ? 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary'
                      : 'bg-obsidian-card text-on-obsidian-muted border border-obsidian-border'
                  }`}
                >
                  {activating ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {isOwner ? 'Aktifkan Aturan (Owner)' : 'Terkunci · Khusus Peran Owner'}
                  </span>
                </button>
                {!isOwner ? (
                  <p className="font-body text-body-sm text-on-obsidian-muted text-center">
                    Server menolak aktivasi aturan dari peran Staf (HTTP 403).
                  </p>
                ) : null}
              </section>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
