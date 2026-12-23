import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { TelemetrySnapshot } from '@shared/policy-engine/types';
import { formatNum } from '@shared/policy-engine/router';
import { AppShell } from '@/components/layout/AppShell';
import { ObservabilitasSkeleton } from '@/components/ui/Skeletons';
import { api } from '@/lib/api';

export default function ObservabilitasPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<TelemetrySnapshot | null>(null);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.getTelemetry();
      setData(res.telemetry);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat telemetri Observabilitas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const bars = data
    ? [
        {
          label: 'Tier 1: Otomatis Terpantau',
          pct: data.p1,
          count: data.tier1Count,
          textCls: 'text-tier-1',
          barCls: 'bg-tier-1',
        },
        {
          label: 'Tier 2: Human-Over-The-Loop (Staf)',
          pct: data.p2,
          count: data.tier2Count,
          textCls: 'text-tier-2',
          barCls: 'bg-tier-2',
        },
        {
          label: 'Tier 3: Human-In-The-Loop (Owner)',
          pct: data.p3,
          count: data.tier3Count,
          textCls: 'text-primary',
          barCls: 'bg-primary',
        },
        {
          label: 'Diblokir: Pre-Action Gate',
          pct: data.p4,
          count: data.blockedTotal,
          textCls: 'text-tier-3',
          barCls: 'bg-tier-3',
        },
      ]
    : [];

  const totalPct = data ? data.p1 + data.p2 + data.p3 + data.p4 : 0;

  return (
    <AppShell onSystemChanged={() => void loadData()}>
      {loading ? (
        <ObservabilitasSkeleton />
      ) : loadError || !data ? (
        <div role="alert" className="bg-surface-container-lowest border border-tier-3/40 rounded-md p-6 flex flex-col gap-3">
          <p className="font-title text-title-md text-tier-3">Gagal memuat Dasbor Observabilitas</p>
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
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Observabilitas</span>
              <h1 className="font-headline text-headline-lg text-on-surface mt-1">
                Dasbor Observabilitas,{' '}
                <span className="text-outline">kesehatan 3-tier &amp; telemetri.</span>
              </h1>
            </div>
            <span className="font-body text-body-sm text-on-surface-variant px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant tabular-nums">
              Pembulatan Hamilton: {totalPct}%
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-6 items-stretch">
            <section className="lg:col-span-5 bg-cobalt-bright text-on-cobalt-bright rounded-md p-6 flex flex-col justify-between gap-5">
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-white/85">Total Keputusan Teraudit</span>
              <div>
                <p className="font-headline text-display-lg tabular-nums">
                  {formatNum(data.total)}
                </p>
                <p className="font-body text-body-sm mt-1 opacity-90">
                  100% tercatat di Scope Ledger ({data.ledgerEntryCount} entri rantai aktif di server)
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-primary-container text-body-sm">
                <div>
                  <p className="opacity-80">Model Aktif</p>
                  <p className="font-mono font-medium">{data.modelName}</p>
                </div>
                <div>
                  <p className="opacity-80">Latensi Gate (p50 / p95)</p>
                  <p className="font-mono font-medium tabular-nums">
                    {data.gateLatencyP50} ms / {data.gateLatencyP95} ms
                  </p>
                </div>
                <div>
                  <p className="opacity-80">Token (In / Out)</p>
                  <p className="font-mono font-medium tabular-nums">
                    {formatNum(data.tokensIn)} / {formatNum(data.tokensOut)}
                  </p>
                </div>
                <div>
                  <p className="opacity-80">Error · Retry · Biaya LLM</p>
                  <p className="font-mono font-medium tabular-nums">
                    {data.llmErrors} error · {data.llmRetries} retry · ${data.llmCostUsd.toFixed(4).replace(/0$/, '')}
                  </p>
                </div>
              </div>
            </section>

            <section className="lg:col-span-7 bg-obsidian border border-obsidian-border text-on-obsidian rounded-md p-6 flex flex-col justify-between gap-5">
              <div className="flex items-center justify-between gap-2">
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-secondary-container">
                  Tier 1 Otomatis
                </span>
                <span className="font-mono text-mono-sm text-secondary-container tabular-nums">
                  {data.tier1Count} AKSI
                </span>
              </div>
              <div>
                <p className="font-headline text-display-lg tabular-nums">{data.p1}%</p>
                <p className="font-body text-body-md text-on-obsidian-muted mt-1 max-w-xl">
                  Rekap internal reversibel selesai tanpa intervensi manusia, dilengkapi opsi Undo deterministik.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-obsidian-border font-mono text-mono-sm">
                <span className="px-2.5 py-1 rounded bg-obsidian-card border border-obsidian-border text-on-obsidian">
                  Aturan: {data.activeVersion}
                </span>
                <span
                  className={`px-2.5 py-1 rounded bg-obsidian-card border border-obsidian-border ${
                    data.consecutiveBlocks > 0 ? 'text-error-container' : 'text-secondary-container'
                  }`}
                >
                  Blokir Beruntun: {data.consecutiveBlocks}/{data.maxConsecutiveBlocks}
                </span>
              </div>
            </section>
          </div>

          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 mb-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-title text-title-lg text-on-surface">
                Rasio Distribusi Pengawasan 3-Tier
              </h2>
              <span className="font-mono text-mono-sm text-outline tabular-nums">
                Skala proporsional tepat {totalPct}%
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant -mt-2">
              Proporsi pengamatan prototipe — bukan target literatur.
            </p>

            <div className="flex flex-col gap-4">
              {bars.map((b) => (
                <div key={b.label} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-on-surface">{b.label}</span>
                    <span className={`font-mono text-mono-sm tabular-nums ${b.textCls}`}>
                      {b.pct}% ({b.count})
                    </span>
                  </div>
                  <div
                    className="w-full h-2.5 rounded-full bg-surface-container-low overflow-hidden"
                    role="progressbar"
                    aria-valuenow={b.pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={b.label}
                  >
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${b.pct}%` }}
                      transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }}
                      className={`h-2.5 rounded-full ${b.barCls}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-1">
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-tier-3">
                Intent Drift Terblokir
              </span>
              <p className="font-headline text-display-lg text-tier-3 tabular-nums">
                {data.blockedTotal}
              </p>
              <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                {data.blockedConsentCount} tanpa consent · {data.blockedToolCount} izin alat nonaktif
              </p>
            </section>

            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-1">
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-outline">Penghematan Waktu</span>
              <p className="font-headline text-headline-lg text-on-surface">Belum diukur</p>
              <p className="font-body text-body-md text-on-surface-variant">
                Menunggu sesi evaluasi terstruktur bersama pemilik toko.
              </p>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-4">
            <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-title text-title-md text-on-surface">Telemetri LLM per Model</h2>
                <span className="font-mono text-mono-sm text-outline tabular-nums">
                  {data.llmCallsByModel.reduce((n, m) => n + m.calls, 0)} panggilan · {data.llmRetries} retry
                </span>
              </div>
              {data.llmCallsByModel.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Belum ada panggilan LLM pada sesi ini (mode deterministik tanpa API key).
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-body-sm">
                    <thead className="font-label text-label-sm text-on-surface-variant">
                      <tr>
                        <th className="py-1.5 pr-3">Model / Provider</th>
                        <th className="py-1.5 pr-3">Effort</th>
                        <th className="py-1.5 pr-3">Panggilan</th>
                        <th className="py-1.5 pr-3">Error / Retry</th>
                        <th className="py-1.5 pr-3">Token (in/out)</th>
                        <th className="py-1.5">Estimasi biaya</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant font-mono text-mono-sm tabular-nums">
                      {data.llmCallsByModel.map((m) => (
                        <tr key={m.modelId}>
                          <td className="py-2 pr-3">
                            <span className="text-on-surface">{m.modelId}</span>
                            <span className="block text-outline">{m.provider}</span>
                          </td>
                          <td className="py-2 pr-3">{m.reasoningEffort}</td>
                          <td className="py-2 pr-3">{m.calls}</td>
                          <td className="py-2 pr-3">{m.errors} / {m.retries}</td>
                          <td className="py-2 pr-3">{formatNum(m.tokensIn)} / {formatNum(m.tokensOut)}</td>
                          <td className="py-2">${m.costUsd.toFixed(5).replace(/0+$/, '').replace(/\.$/, '')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-3">
              <h2 className="font-title text-title-md text-on-surface">Insiden Terbaru</h2>
              {data.recentIncidents.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">Belum ada insiden tercatat.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-body-sm">
                  {data.recentIncidents.map((inc, i) => (
                    <li key={`${inc.timeWib}-${i}`} className="flex flex-col gap-0.5 pb-2 border-b border-outline-variant last:border-0">
                      <span className="font-label text-label-md text-tier-3">{inc.verdict}</span>
                      <span className="font-mono text-mono-sm text-on-surface-variant">{inc.timeWib} · {inc.action}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}
