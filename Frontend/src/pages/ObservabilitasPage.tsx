import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Activity, Clock, Cpu, ShieldCheck } from 'lucide-react';
import type { TelemetrySnapshot } from '@shared/policy-engine/types';
import { formatNum } from '@shared/policy-engine/router';
import { useWorkspaceRevision } from '@/components/layout/AppShell';
import { ObservabilitasSkeleton } from '@/components/ui/Skeletons';
import { api } from '@/lib/api';
import { EASE_SNAPPY, STAGGER_FAST } from '@/lib/motion';

export default function ObservabilitasPage() {
  const prefersReducedMotion = useReducedMotion();
  const systemRevision = useWorkspaceRevision();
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
  }, [loadData, systemRevision]);

  const bars = data
    ? [
        {
          label: 'Tier 1: Otomatis Terpantau',
          pct: data.p1,
          count: data.tier1Count,
          textCls: 'text-tier-1',
          barCls: 'bg-tier-1',
          dotCls: 'bg-tier-1',
        },
        {
          label: 'Tier 2: Human-Over-The-Loop (Staf)',
          pct: data.p2,
          count: data.tier2Count,
          textCls: 'text-tier-2',
          barCls: 'bg-tier-2',
          dotCls: 'bg-tier-2',
        },
        {
          label: 'Tier 3: Human-In-The-Loop (Owner)',
          pct: data.p3,
          count: data.tier3Count,
          textCls: 'text-primary',
          barCls: 'bg-cobalt-bright',
          dotCls: 'bg-cobalt-bright',
        },
        {
          label: 'Diblokir: Pre-Action Gate',
          pct: data.p4,
          count: data.blockedTotal,
          textCls: 'text-tier-3',
          barCls: 'bg-tier-3',
          dotCls: 'bg-tier-3',
        },
      ]
    : [];

  const totalPct = data ? data.p1 + data.p2 + data.p3 + data.p4 : 0;

  if (loading) {
    return <ObservabilitasSkeleton />;
  }

  if (loadError || !data) {
    return (
      <div role="alert" className="bg-white border border-tier-3/40 rounded-2xl p-6 flex flex-col gap-3">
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
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Observabilitas</span>
          <h1 className="font-headline text-2xl sm:text-[28px] leading-[1.14] font-semibold tracking-[-0.025em] text-slate-950 mt-1">
            Dasbor Observabilitas,{' '}
            <span className="text-slate-500 font-medium">kesehatan 3-tier &amp; telemetri.</span>
          </h1>
          <p className="font-body text-body-md text-slate-600 mt-1">
            Pantau distribusi pengawasan deterministik, latensi gerbang, dan telemetri model secara real-time.
          </p>
        </div>
        <span className="font-mono text-mono-sm text-slate-700 px-3 py-1.5 rounded-md bg-white border border-slate-200 tabular-nums">
          Pembulatan Hamilton: {totalPct}%
        </span>
      </div>

      {/* Baris KPI Utama Simetris */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5 items-stretch">
        <section className="lg:col-span-5 bg-[#1D4ED8] border border-[#1E40AF] text-white rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-2">
            <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#BFDBFE]">
              Total Keputusan Teraudit
            </span>
            <Activity className="w-4 h-4 text-white/90" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div>
            <p className="font-headline text-4xl sm:text-display-lg tabular-nums">
              {formatNum(data.total)}
            </p>
            <p className="font-body text-body-sm mt-1 text-white/85 tabular-nums">
              100% tercatat di Scope Ledger ({data.ledgerEntryCount} entri rantai aktif di server)
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/15 text-body-sm">
            <div className="min-w-0">
              <p className="text-white/75 text-[11px]">Model Aktif</p>
              <p className="font-mono text-xs sm:text-sm font-medium mt-0.5 truncate">{data.modelName}</p>
            </div>
            <div className="min-w-0">
              <p className="text-white/75 text-[11px]">Latensi Gate (p50/p95)</p>
              <p className="font-mono text-xs sm:text-sm font-medium tabular-nums mt-0.5 truncate">
                {data.gateLatencyP50} ms / {data.gateLatencyP95} ms
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-white/75 text-[11px]">Token (In / Out)</p>
              <p className="font-mono text-xs sm:text-sm font-medium tabular-nums mt-0.5 truncate">
                {formatNum(data.tokensIn)} / {formatNum(data.tokensOut)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-white/75 text-[11px]">Error · Retry · Biaya</p>
              <p className="font-mono text-xs sm:text-sm font-medium tabular-nums mt-0.5 truncate">
                {data.llmErrors} err · {data.llmRetries} retry · ${data.llmCostUsd.toFixed(4).replace(/0$/, '')}
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 bg-[#0B0E14] border border-white/[0.10] text-on-obsidian rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-2">
            <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#34D399]">
              Tier 1 Otomatis
            </span>
            <span className="font-mono text-mono-sm text-secondary-container tabular-nums">
              {data.tier1Count} AKSI
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_240px] gap-4 sm:gap-5 items-center">
            <div>
              <p className="font-headline text-4xl sm:text-display-lg text-white tabular-nums">{data.p1}%</p>
              <p className="font-body text-body-sm sm:text-body-md text-slate-300 mt-1.5 max-w-md leading-relaxed">
                Rekap internal reversibel selesai tanpa intervensi manusia, dilengkapi opsi Undo deterministik.
              </p>
            </div>

            {/* Hairline 2x2 Matrix (tanpa 4 mini-card bertumpuk) */}
            <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-lg overflow-hidden font-mono bg-[#111622]">
              <div className="p-3">
                <span className="text-[10px] uppercase tracking-wider text-emerald-300">Tier 1</span>
                <p className="text-lg font-semibold text-white tabular-nums mt-0.5">{data.p1}%</p>
                <span className="text-[11px] text-slate-400 tabular-nums">{data.tier1Count} aksi</span>
              </div>
              <div className="p-3">
                <span className="text-[10px] uppercase tracking-wider text-amber-300">Tier 2 Staf</span>
                <p className="text-lg font-semibold text-white tabular-nums mt-0.5">{data.p2}%</p>
                <span className="text-[11px] text-slate-400 tabular-nums">{data.tier2Count} aksi</span>
              </div>
              <div className="p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#60A5FA]">Tier 3 Owner</span>
                <p className="text-lg font-semibold text-white tabular-nums mt-0.5">{data.p3}%</p>
                <span className="text-[11px] text-slate-400 tabular-nums">{data.tier3Count} aksi</span>
              </div>
              <div className="p-3">
                <span className="text-[10px] uppercase tracking-wider text-rose-300">Diblokir</span>
                <p className="text-lg font-semibold text-white tabular-nums mt-0.5">{data.p4}%</p>
                <span className="text-[11px] text-slate-400 tabular-nums">{data.blockedTotal} aksi</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-white/[0.08] font-mono text-[12px]">
            <span className="text-slate-300 tabular-nums">Aturan Aktif: {data.activeVersion}</span>
            <span
              className={`tabular-nums ${
                data.consecutiveBlocks > 0 ? 'text-error-container' : 'text-secondary-container'
              }`}
            >
              Blokir Beruntun: {data.consecutiveBlocks}/{data.maxConsecutiveBlocks}
            </span>
          </div>
        </section>
      </div>

      {/* Kartu Distribusi 3-Tier dengan GPU scaleX & hairline rows */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-5 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-title text-title-lg text-on-surface">
              Berapa persen aksi agen selesai otomatis vs ditahan gerbang?
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Distribusi pengawasan 3-Tier dihitung memakai pembulatan Hamilton agar total selalu tepat {totalPct}%.
            </p>
          </div>
          <span className="font-mono text-[12px] text-slate-600 tabular-nums">
            Total {totalPct}%
          </span>
        </div>

        {/* Segmented Overview Bar */}
        <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex gap-0.5 p-0.5" aria-hidden="true">
          {bars.map((b) =>
            b.pct > 0 ? (
              <motion.div
                key={`seg-${b.label}`}
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                style={{ width: `${b.pct}%`, transformOrigin: 'left center' }}
                transition={{ duration: 0.35, ease: EASE_SNAPPY }}
                className={`h-full rounded-full ${b.barCls}`}
              />
            ) : null
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-slate-200/80 md:divide-y-0">
          {bars.map((b, idx) => (
            <div
              key={b.label}
              className="py-3 md:border-b md:border-slate-200/80 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-label text-label-md text-on-surface">
                  <span className={`w-2 h-2 rounded-full ${b.dotCls}`} aria-hidden="true" />
                  <span>{b.label}</span>
                </span>
                <span className={`font-mono text-mono-sm font-semibold tabular-nums ${b.textCls}`}>
                  {b.pct}% ({b.count})
                </span>
              </div>
              <div
                className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden"
                role="progressbar"
                aria-valuenow={b.pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={b.label}
              >
                <motion.div
                  initial={prefersReducedMotion ? false : { scaleX: 0 }}
                  animate={{ scaleX: Math.max(0, Math.min(100, b.pct)) / 100 }}
                  style={{ transformOrigin: 'left center' }}
                  transition={{
                    duration: 0.35,
                    delay: prefersReducedMotion ? 0 : idx * STAGGER_FAST,
                    ease: EASE_SNAPPY,
                  }}
                  className={`h-full w-full rounded-full will-change-transform ${b.barCls}`}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Baris Metrik Sekunder Simetris */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-tier-3">
              Intent Drift Terblokir
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-tier-3-container text-on-tier-3-container">
              Pre-Action Gate
            </span>
          </div>
          <p className="font-headline text-display-lg text-tier-3 tabular-nums">
            {data.blockedTotal}
          </p>
          <p className="font-body text-body-md text-on-surface-variant tabular-nums">
            {data.blockedConsentCount} tanpa consent · {data.blockedToolCount} izin alat nonaktif
          </p>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-slate-600">
              Penghematan Waktu Operasional
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600">
              <Clock className="w-3 h-3" aria-hidden="true" />
              <span>Menunggu Baseline</span>
            </span>
          </div>
          <div>
            <p className="font-headline text-headline-md text-on-surface">
              Belum Diukur di Lapangan
            </p>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Metrik ini dicatat jujur hanya setelah sesi evaluasi terstruktur bersama pemilik toko.
            </p>
          </div>
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-600">
            <span>Tinjau PO</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Balas Tiket</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Rekap Audit</span>
          </div>
        </section>
      </div>

      {/* Telemetri LLM & Insiden */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-primary" aria-hidden="true" />
              <h2 className="font-title text-title-md text-on-surface">Telemetri LLM per Model</h2>
            </div>
            <span className="font-mono text-mono-sm text-slate-600 tabular-nums">
              {data.llmCallsByModel.reduce((n, m) => n + m.calls, 0)} panggilan · {data.llmRetries} retry
            </span>
          </div>
          {data.llmCallsByModel.length === 0 ? (
            <div className="pt-3 border-t border-slate-200 flex items-center gap-3">
              <Cpu className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-label text-label-md text-on-surface">Mode Parser Deterministik Aktif</p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Belum ada panggilan LLM eksternal pada sesi ini. Evaluasi aturan tetap berjalan 100% deterministik di server.
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto lg-scroll-thin">
              <table className="w-full text-left text-body-sm">
                <thead className="font-label text-[11px] uppercase tracking-[0.06em] text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 pr-3">Model / Provider</th>
                    <th className="py-2 pr-3">Effort</th>
                    <th className="py-2 pr-3">Panggilan</th>
                    <th className="py-2 pr-3">Error / Retry</th>
                    <th className="py-2 pr-3">Token (in/out)</th>
                    <th className="py-2 text-right">Estimasi Biaya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-mono-sm tabular-nums">
                  {data.llmCallsByModel.map((m) => (
                    <tr key={m.modelId}>
                      <td className="py-2.5 pr-3">
                        <span className="text-on-surface font-medium">{m.modelId}</span>
                        <span className="block text-[11px] text-slate-500">{m.provider}</span>
                      </td>
                      <td className="py-2.5 pr-3">{m.reasoningEffort}</td>
                      <td className="py-2.5 pr-3">{m.calls}</td>
                      <td className="py-2.5 pr-3">{m.errors} / {m.retries}</td>
                      <td className="py-2.5 pr-3">{formatNum(m.tokensIn)} / {formatNum(m.tokensOut)}</td>
                      <td className="py-2.5 text-right">${m.costUsd.toFixed(5).replace(/0+$/, '').replace(/\.$/, '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-tier-1" aria-hidden="true" />
            <h2 className="font-title text-title-md text-on-surface">Insiden Terbaru</h2>
          </div>
          {data.recentIncidents.length === 0 ? (
            <div className="pt-3 border-t border-slate-200 flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-tier-1 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-label text-label-md text-on-surface">Sistem Stabil</p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Belum ada insiden blokir kritis atau pelanggaran gerbang tercatat pada sesi ini.
                </p>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/80 text-body-sm">
              {data.recentIncidents.map((inc, i) => (
                <li
                  key={`${inc.timeWib}-${i}`}
                  className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-0.5"
                >
                  <span className="font-label text-label-md text-tier-3">{inc.verdict}</span>
                  <span className="font-mono text-mono-sm text-slate-600 tabular-nums">
                    {inc.timeWib} · {inc.action}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
