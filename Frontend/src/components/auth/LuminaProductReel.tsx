import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, EyeOff, GitCommitHorizontal, Lock, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { shortHash } from '@shared/policy-engine/router';
import type { PublicSummary } from '@shared/policy-engine/types';
import { EASE_EDITORIAL } from '@/lib/motion';

interface LuminaProductReelProps {
  summary: PublicSummary | null;
}

const STAGES = [
  { id: 'privacy', code: '01', shortLabel: 'Privasi' },
  { id: 'gate', code: '02', shortLabel: 'Gate 3-Tier' },
  { id: 'ledger', code: '03', shortLabel: 'Ledger' },
] as const;

const CYCLE_MS = 5000;

/**
 * Retina Product Motion Stage (100% native React + crisp SVG/Lucide + GPU-only Framer Motion).
 * Menayangkan 3 tahap inti Lumina Gate secara tenang, tajam, dan ringan tanpa file video MP4.
 */
export function LuminaProductReel({ summary }: LuminaProductReelProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion || paused) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % STAGES.length);
    }, CYCLE_MS);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, paused]);

  const chainHead = summary?.chainHeadShort ? shortHash(summary.chainHeadShort) : '038af2...b4d7';
  const latencyP50 = summary?.gateLatencyP50 ?? 14;

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="relative w-full rounded-2xl border border-white/[0.08] bg-[#0E1219] shadow-[0_24px_56px_-24px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col"
      aria-label="Pratinjau 3 tahap inti produk Lumina Gate"
    >
      {/* Garis specular hairline halus di tepi atas */}
      <div
        className="pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-sky-400/35 to-transparent"
        aria-hidden="true"
      />

      {/* Header jendela micro-UI */}
      <div className="px-4 py-2.5 border-b border-white/[0.06] bg-white/[0.015] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-1.5 h-1.5 rounded-full bg-secondary-container shrink-0" aria-hidden="true" />
          <span className="font-mono text-[10.5px] tracking-[0.06em] text-slate-300 truncate">
            {activeIdx === 0
              ? 'TAHAP 01 · MASKING PRIVASI'
              : activeIdx === 1
                ? 'TAHAP 02 · PRE-ACTION GATE'
                : 'TAHAP 03 · SCOPE LEDGER'}
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
          {STAGES[activeIdx]?.code} / 03
        </span>
      </div>

      {/* Panggung 3 Tahap (tinggi tetap agar tidak pernah reflow saat berganti adegan) */}
      <div className="p-4 sm:p-5 min-h-[258px] flex flex-col justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {activeIdx === 0 ? (
            <motion.div
              key="reel-privacy"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
              className="flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-[15px] font-semibold text-white">
                    Masking Privasi (0 PII)
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 font-mono text-[10px] text-emerald-300 whitespace-nowrap">
                  UU PDP 27/2022
                </span>
              </div>

              {/* Sebelum (data mentah ditahan lokal) */}
              <div className="rounded-xl border border-white/[0.06] bg-[#0B0E14] p-3 flex flex-col gap-1.5">
                <span className="font-mono text-[10px] tracking-[0.08em] text-slate-400">
                  PESAN MASUK PELANGGAN
                </span>
                <p className="font-body text-[12px] text-slate-300 leading-relaxed">
                  Atas nama{' '}
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 line-through decoration-rose-400/70">
                    Siti Rahmawati
                  </span>{' '}
                  kontak{' '}
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 font-mono text-[11px] line-through decoration-rose-400/70">
                    0812-8890-4410
                  </span>
                </p>
              </div>

              {/* Sesudah (token anonim) */}
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-3 flex items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-mono text-[10px] text-emerald-300/90">TOKEN KE MODEL AI</span>
                  <span className="font-mono text-[12px] font-medium text-white truncate">
                    #PLG-8842 · [REDACTED_PHONE]
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 font-mono text-[10px] text-emerald-200 shrink-0">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  0 PII terkirim ke model
                </span>
              </div>
            </motion.div>
          ) : null}

          {activeIdx === 1 ? (
            <motion.div
              key="reel-gate"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
              className="flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 min-w-0">
                  <SlidersHorizontal className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-[15px] font-semibold text-white truncate">
                    Gerbang Pra-Aksi 3-Tier
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-full border border-rose-400/30 bg-rose-500/15 font-mono text-[10px] text-rose-200 tabular-nums shrink-0">
                  GAIE 10/12
                </span>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#0B0E14] px-3 py-2 flex items-center justify-between gap-2">
                <span className="font-body text-[12px] text-slate-200 truncate">
                  PO Beras 5 kg (90 sak)
                </span>
                <span className="font-mono text-[12px] font-medium text-white tabular-nums shrink-0">
                  Rp6.500.000
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-emerald-300">Tier 1 · Otomatis</span>
                  <span className="font-body text-[11px] text-slate-400">Rekap stok + Undo</span>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-amber-300">Tier 2 · Tinjauan Staf</span>
                  <span className="font-body text-[11px] text-slate-400">Draf di bawah ambang</span>
                </div>
                <div className="rounded-lg border border-rose-400/35 bg-rose-500/[0.1] px-3 py-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-rose-200">
                    <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    Tier 3 · Tahan Otorisasi Owner
                  </span>
                  <span className="font-mono text-[10px] text-rose-300 shrink-0">Wajib G-11</span>
                </div>
              </div>
            </motion.div>
          ) : null}

          {activeIdx === 2 ? (
            <motion.div
              key="reel-ledger"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
              className="flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <GitCommitHorizontal className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-[15px] font-semibold text-white">
                    Jejak Audit Kriptografi
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 font-mono text-[10px] text-emerald-200 shrink-0">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  SHA-256 + HMAC UTUH
                </span>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#0B0E14] divide-y divide-white/[0.06] font-mono text-[11px]">
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-300">#140 · Rekap Stok Harian</span>
                  <span className="text-emerald-300 shrink-0">Tier 1</span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-300">#141 · Blokir #PLG-4410</span>
                  <span className="text-rose-300 shrink-0">Consent</span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2 bg-white/[0.025]">
                  <span className="text-white">#142 · Otorisasi Owner</span>
                  <span className="text-secondary-container truncate">{chainHead}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 px-1 font-mono text-[10.5px] text-slate-400 tabular-nums">
                <span>Append-Only Cloudflare D1</span>
                <span className="text-secondary-container">{latencyP50} ms p50</span>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Indikator step tipis yang dapat diklik */}
      <div
        className="px-4 py-2.5 border-t border-white/[0.06] bg-[#0B0E14]/60 grid grid-cols-3 gap-2"
        role="tablist"
        aria-label="Pilih tahap pratinjau produk"
      >
        {STAGES.map((stage, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={stage.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveIdx(idx)}
              className="group flex flex-col gap-1.5 text-left focus-visible:outline-offset-2"
            >
              <span
                className={`font-mono text-[10px] transition-colors duration-200 ${
                  active ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                }`}
              >
                {stage.code} · {stage.shortLabel}
              </span>
              <span className="relative h-[2px] w-full rounded-full bg-white/[0.08] overflow-hidden">
                {active ? (
                  !prefersReducedMotion && !paused ? (
                    <motion.span
                      key={`bar-${stage.id}-${activeIdx}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: CYCLE_MS / 1000, ease: 'linear' }}
                      style={{ transformOrigin: '0% 50%' }}
                      className="block h-full w-full bg-gradient-to-r from-cobalt-bright via-sky-400 to-secondary-container"
                    />
                  ) : (
                    <span className="block h-full w-full bg-secondary-container/80" />
                  )
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
