import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { LedgerEntry } from '@shared/policy-engine/types';
import { formatIDR, formatJakartaIsoDate, shortHash } from '@shared/policy-engine/router';
import { AppShell } from '@/components/layout/AppShell';
import { LuminaGateLoader } from '@/components/ui/LuminaGateLoader';
import { LedgerSkeleton } from '@/components/ui/Skeletons';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type LedgerListResponse } from '@/lib/api';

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
  }, [loadData]);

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

  const visibleEntries = (data?.entries ?? []).filter((row) => {
    const day = formatJakartaIsoDate(row.createdAtIso);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  });
  const selectedRow =
    visibleEntries.find((e) => e.rowNo === selectedRowNo) ?? visibleEntries[0] ?? null;

  return (
    <AppShell onSystemChanged={() => void loadData()}>
      {loading ? (
        <LedgerSkeleton />
      ) : loadError || !data ? (
        <div role="alert" className="bg-surface-container-lowest border border-tier-3/40 rounded-md p-6 flex flex-col gap-3">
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
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Scope Ledger</span>
              <h1 className="font-headline text-headline-lg text-on-surface mt-1">
                Scope Ledger,{' '}
                <span className="text-outline">jejak audit &amp; ekspor bukti.</span>
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Catatan kronologis append-only dengan rantai SHA-256 dan tanda tangan server HMAC-SHA256.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={verifying}
                onClick={() => void handleVerify()}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md border transition-opacity hover:opacity-90 ${
                  data.chainTampered
                    ? 'bg-tier-3-container text-on-tier-3-container border-tier-3'
                    : 'bg-tier-1-container text-on-tier-1-container border-tier-1/30'
                }`}
              >
                {verifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : data.chainTampered ? (
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {data.chainTampered ? 'Rantai Bermasalah!' : 'Verifikasi Rantai (Utuh)'}
                </span>
              </button>

              <button
                type="button"
                disabled={!isOwner || exporting !== 'none'}
                onClick={() => void handleExport('json')}
                title={isOwner ? 'Unduh bukti audit JSON' : 'Khusus peran Owner'}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md transition-colors ${
                  isOwner
                    ? 'bg-obsidian text-on-obsidian hover:bg-primary'
                    : 'bg-surface-container text-outline'
                }`}
              >
                {exporting === 'json' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Ekspor JSON</span>
              </button>

              <button
                type="button"
                disabled={!isOwner || exporting !== 'none'}
                onClick={() => void handleExport('csv')}
                title={isOwner ? 'Unduh bukti audit CSV (aman dari Formula Injection)' : 'Khusus peran Owner'}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-outline-variant font-label text-label-md transition-colors ${
                  isOwner
                    ? 'bg-surface-container-lowest text-on-surface hover:bg-surface-container-low'
                    : 'bg-surface-container text-outline'
                }`}
              >
                {exporting === 'csv' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : null}
                <span>CSV</span>
              </button>
            </div>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-body-sm">
                <span className="font-label text-label-md text-on-surface-variant">Atribusi:</span>
                <select
                  value={attrFilter}
                  onChange={(e) => setAttrFilter(e.target.value)}
                  className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-sm"
                >
                  <option value="all">Semua Atribusi</option>
                  <option value="ai">Draf AI</option>
                  <option value="staff">Edit Staf</option>
                  <option value="owner">Owner</option>
                  <option value="system">Sistem Deterministik</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-2 text-body-sm">
                <span className="font-label text-label-md text-on-surface-variant">Peristiwa:</span>
                <select
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value)}
                  className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-sm"
                >
                  <option value="all">Semua Peristiwa</option>
                  <option value="intent_activated">intent_activated</option>
                  <option value="pre_action_check">pre_action_check</option>
                  <option value="blocked">blocked</option>
                  <option value="consent_revoked">consent_revoked</option>
                  <option value="consent_renewed">consent_renewed</option>
                  <option value="kill_switch">kill_switch</option>
                  <option value="user_registered">user_registered</option>
                  <option value="oauth_login">oauth_login</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-2 text-body-sm">
                <span className="font-label text-label-md text-on-surface-variant">Dari:</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  aria-label="Filter tanggal mulai"
                  className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-mono text-mono-sm"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-body-sm">
                <span className="font-label text-label-md text-on-surface-variant">Sampai:</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  aria-label="Filter tanggal akhir"
                  className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-mono text-mono-sm"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-body-sm">
                <span className="sr-only">Cari peristiwa ledger</span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari aksi / alasan / hash..."
                  aria-label="Cari aksi, alasan, atau hash"
                  className="w-48 sm:w-56 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-sm"
                />
              </label>
            </div>
            <span className="font-mono text-mono-sm text-secondary">
              WIB · HEAD: {shortHash(data.chainHead)} ({visibleEntries.length}/{data.totalCount} ENTRI)
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden min-w-0">
              <div className="overflow-x-auto" data-lenis-prevent>
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-container-low border-b border-outline-variant text-label-sm font-label text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-3">Waktu</th>
                      <th className="px-4 py-3">Atribusi</th>
                      <th className="px-4 py-3">Aksi / Peristiwa</th>
                      <th className="px-4 py-3">Aturan</th>
                      <th className="px-4 py-3">Skor / Keputusan</th>
                      <th className="px-4 py-3">Nominal</th>
                      <th className="px-4 py-3">Hash</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant text-body-sm">
                    {visibleEntries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-on-surface-variant">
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
                            className={`cursor-pointer transition-colors ${
                              active ? 'bg-primary/5' : 'hover:bg-surface-container-low'
                            }`}
                          >
                            <td className="px-4 py-3 font-mono text-mono-sm whitespace-nowrap tabular-nums">
                              {row.timeWib}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-on-surface">
                              {row.attribution}
                            </td>
                            <td className="px-4 py-3 font-label text-label-md text-on-surface">
                              <button
                                type="button"
                                onClick={() => setSelectedRowNo(row.rowNo)}
                                className="text-left hover:text-primary"
                              >
                                {row.action}
                              </button>
                            </td>
                            <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant whitespace-nowrap">
                              {row.ruleVersionId ?? String(row.meta.rule_version ?? '-')}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col gap-1 items-start">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${verdictBadgeClass(
                                    row.verdictTone
                                  )}`}
                                >
                                  {row.verdict}
                                </span>
                                {row.decision || row.meta.risk_total !== undefined ? (
                                  <span className="font-mono text-[11px] text-outline whitespace-nowrap">
                                    {row.decision ?? '-'} · skor {String(row.meta.risk_total ?? '-')}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-mono-sm tabular-nums whitespace-nowrap">
                              {row.amountIdr !== null && row.amountIdr !== undefined
                                ? formatIDR(row.amountIdr)
                                : '-'}
                            </td>
                            <td className="px-4 py-3 font-mono text-mono-sm text-secondary whitespace-nowrap">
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

            <aside className="lg:col-span-4 bg-obsidian border border-obsidian-border text-on-obsidian rounded-md p-6 flex flex-col gap-4 min-w-0">
              {selectedRow ? (
                <>
                  <div>
                    <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-secondary-container">
                      Detail Baris #{selectedRow.rowNo}
                    </span>
                    <h2 className="font-title text-title-lg text-on-obsidian mt-1">
                      {selectedRow.detailTitle}
                    </h2>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="font-label text-label-sm text-on-obsidian-muted">
                      Diff Kolaborasi (Draf vs Keputusan)
                    </span>
                    <div className="p-3 rounded bg-obsidian-card border border-obsidian-border font-mono text-mono-sm flex flex-col gap-1.5 break-words">
                      <p className="text-error-container">- {selectedRow.diff.removed}</p>
                      <p className="text-secondary-container">+ {selectedRow.diff.added}</p>
                    </div>
                  </div>

                  {selectedRow.reason ? (
                    <div className="flex flex-col gap-1.5">
                      <span className="font-label text-label-sm text-on-obsidian-muted">
                        Alasan Routing
                      </span>
                      <p className="font-body text-body-sm text-on-obsidian">
                        {selectedRow.reason}
                      </p>
                    </div>
                  ) : null}

                  {selectedRow.payloadMaskedJson ? (
                    <div className="flex flex-col gap-1.5">
                      <span className="font-label text-label-sm text-on-obsidian-muted">
                        Payload Termask
                      </span>
                      <pre
                        data-lenis-prevent
                        className="p-3 rounded bg-obsidian-card border border-obsidian-border font-mono text-mono-sm text-on-obsidian overflow-x-auto max-h-40"
                      >
                        {selectedRow.payloadMaskedJson}
                      </pre>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-on-obsidian-muted">
                      Metadata Reproduksi
                    </span>
                    <p className="font-body text-body-sm text-on-obsidian">
                      Model: {selectedRow.modelId ?? String(selectedRow.meta.model ?? '-')} · Prompt:{' '}
                      {selectedRow.promptVersion ?? String(selectedRow.meta.prompt_version ?? '-')}
                    </p>
                    <pre
                      data-lenis-prevent
                      className="p-3 rounded bg-obsidian-card border border-obsidian-border font-mono text-mono-sm text-on-obsidian overflow-x-auto"
                    >
                      {JSON.stringify(selectedRow.meta, null, 2)}
                    </pre>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-2 border-t border-obsidian-border font-mono text-mono-sm break-all">
                    <span className="font-label text-label-sm text-on-obsidian-muted">
                      Rantai Kriptografis Server
                    </span>
                    <p className="text-on-obsidian-muted">
                      prev: <span className="text-on-obsidian">{shortHash(selectedRow.prevHash)}</span>
                    </p>
                    <p className="text-on-obsidian-muted">
                      sha256: <span className="text-secondary-container">{shortHash(selectedRow.entryHash)}</span>
                    </p>
                    <p className="text-on-obsidian-muted">
                      hmac: <span className="text-on-obsidian">{shortHash(selectedRow.hmacSignature)}</span>
                    </p>
                    <p className="text-body-sm text-on-obsidian-muted font-body mt-1">
                      Verifikasi terakhir: {data.lastChainVerifiedAt}
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-on-obsidian-muted">Pilih salah satu baris audit di tabel.</p>
              )}
            </aside>
          </div>
        </>
      )}
      {verifying ? (
        <LuminaGateLoader
          overlay
          variant="dark"
          label="Memverifikasi rantai SHA-256 & HMAC-SHA256..."
        />
      ) : null}
    </AppShell>
  );
}
