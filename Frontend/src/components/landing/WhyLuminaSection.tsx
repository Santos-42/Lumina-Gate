import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Eye, GitCommitHorizontal, ShieldCheck } from 'lucide-react';
import { formatIDR, shortHash } from '@shared/policy-engine/router';
import type { PublicSummary } from '@shared/policy-engine/types';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '@/lib/motion';

interface WhyLuminaSectionProps {
  summary: PublicSummary | null;
}

/**
 * Seksi "Mengapa Lumina Gate":
 * 3 kartu pilar interaktif dengan micro-UI asli dan animasi masuk bertahap.
 */
export function WhyLuminaSection({ summary }: WhyLuminaSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const maxPo = summary ? formatIDR(summary.maxPoTier2Idr) : 'Rp5.000.000';
  const tier1Pct = summary?.tier1Pct ?? 68;
  const headShort = summary?.chainHeadShort ? shortHash(summary.chainHeadShort) : '3badc8...9b25';

  return (
    <section
      id="mengapa"
      className="relative max-w-6xl mx-auto px-4 sm:px-page-margin py-16 flex flex-col gap-10"
    >
      <div className="text-center flex flex-col items-center gap-3 max-w-3xl mx-auto">
        <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
          Mengapa Lumina Gate
        </span>
        <h2 className="font-headline text-headline-lg text-on-surface text-balance">
          Risiko tidak muncul dari kecerdasan AI.
          <br />
          <span className="text-outline">Ia muncul di celah tanpa pengawasan.</span>
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {/* Pilar 01: Lumina - Explainability Trace */}
        <motion.article
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
          className="group relative rounded-2xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-5 overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-cobalt-bright/50 hover:shadow-[0_18px_40px_-20px_rgba(29,78,216,0.22)]"
        >
          {/* Garis sorot atas saat hover */}
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#2563EB] to-[#86F2E4] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            aria-hidden="true"
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-primary">01</span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cobalt-bright/10 text-primary font-label text-[11px]">
                <Eye className="w-3 h-3" aria-hidden="true" />
                Transparansi
              </span>
            </div>
            <h3 className="font-headline text-title-lg text-on-surface">
              Lumina: Alasan Jelas
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
              Setiap usulan PO dan draf pesan disertai perhitungan stok serta harga kontrak snapshot agar keputusan selalu terbaca.
            </p>
          </div>

          {/* Micro-UI: Explainability Trace */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 p-3.5 flex flex-col gap-2 font-mono text-[11px] transition-colors duration-300 group-hover:bg-cobalt-bright/[0.04] group-hover:border-cobalt-bright/30">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">stok_saat_ini</span>
              <span className="font-semibold text-slate-900 tabular-nums">4 karton (&lt;10)</span>
            </div>
            <div className="h-px bg-slate-200/80" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">proyeksi_tutup</span>
              <span className="font-semibold text-primary tabular-nums">15 hari jual</span>
            </div>
            <div className="h-px bg-slate-200/80" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">harga_snapshot</span>
              <span className="inline-flex items-center gap-1 font-semibold text-tier-1 tabular-nums">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                Rp48.000
              </span>
            </div>
          </div>
        </motion.article>

        {/* Pilar 02: Gate - 3-Track Signal Bar */}
        <motion.article
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.5, delay: 0.06, ease: EASE_EDITORIAL }}
          className="group relative rounded-2xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-5 overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-cobalt-bright/50 hover:shadow-[0_18px_40px_-20px_rgba(29,78,216,0.22)]"
        >
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#38BDF8] to-[#1D4ED8] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            aria-hidden="true"
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-primary">02</span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-tier-2-container text-on-tier-2-container font-label text-[11px]">
                RBAC Server
              </span>
            </div>
            <h3 className="font-headline text-title-lg text-on-surface">
              Gate: Validasi 3-Tier
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
              Rekap kecil otomatis (Tier 1), draf menengah ditinjau Staf (Tier 2), dan transaksi di atas {maxPo} dikunci khusus Owner.
            </p>
          </div>

          {/* Micro-UI: 3-Track Signal Bar */}
          <div className="rounded-xl border border-slate-200/80 bg-obsidian p-3.5 flex flex-col gap-2.5">
            {[
              { label: 'Tier 1 · Otomatis', width: `${Math.min(100, Math.max(45, tier1Pct))}%`, cls: 'bg-emerald-400', text: 'text-emerald-300', delay: '0s' },
              { label: 'Tier 2 · Staf', width: '58%', cls: 'bg-amber-400', text: 'text-amber-300', delay: '0.7s' },
              { label: 'Tier 3 · Owner', width: '34%', cls: 'bg-rose-400', text: 'text-rose-300', delay: '1.4s' },
            ].map((track) => (
              <div key={track.label} className="flex flex-col gap-1">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className={track.text}>{track.label}</span>
                  <span className="text-slate-400">Aktif</span>
                </div>
                <div className="relative h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`relative h-full rounded-full overflow-hidden ${track.cls}`}
                    style={{ width: track.width }}
                  >
                    <span
                      className="lg-track-glow absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-transparent via-white/80 to-transparent"
                      style={{ animationDelay: track.delay }}
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.article>

        {/* Pilar 03: Linked Hash Chain */}
        <motion.article
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.5, delay: 0.12, ease: EASE_EDITORIAL }}
          className="group relative rounded-2xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-5 overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-cobalt-bright/50 hover:shadow-[0_18px_40px_-20px_rgba(29,78,216,0.22)]"
        >
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#2DD4BF] to-[#2563EB] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            aria-hidden="true"
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-primary">03</span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-tier-1-container text-on-tier-1-container font-label text-[11px]">
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                Append-Only
              </span>
            </div>
            <h3 className="font-headline text-title-lg text-on-surface">
              Atribusi Jujur &amp; Audit
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
              Scope Ledger memisahkan draf AI, edit Staf, dan putusan Owner dengan rantai SHA-256 bertanda tangan HMAC-SHA256.
            </p>
          </div>

          {/* Micro-UI: Linked Hash Chain */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 p-3.5 flex flex-col gap-2.5 font-mono text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                <GitCommitHorizontal className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                #141 → #142
              </span>
              <span className="text-tier-1 font-semibold">UTUH</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">AI</span>
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">Staf</span>
              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800">Owner</span>
            </div>
            <div className="px-2.5 py-1.5 rounded bg-white border border-slate-200/80 text-slate-600 flex items-center justify-between gap-2">
              <span>HEAD</span>
              <span className="text-primary font-medium truncate">{headShort}</span>
            </div>
          </div>
        </motion.article>
      </div>
    </section>
  );
}
