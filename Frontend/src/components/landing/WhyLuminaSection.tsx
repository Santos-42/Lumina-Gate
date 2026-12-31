import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, GitCommitHorizontal } from 'lucide-react';
import { formatIDR, shortHash } from '@shared/policy-engine/router';
import type { PublicSummary } from '@shared/policy-engine/types';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '@/lib/motion';

interface WhyLuminaSectionProps {
  summary: PublicSummary | null;
}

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
          <span className="text-slate-500">Ia muncul di celah tanpa pengawasan.</span>
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {/* Pilar 01: Lumina - Explainability Trace */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.32, ease: EASE_EDITORIAL }}
          className="flex"
        >
          <SpotlightCard
            variant="light"
            className="w-full rounded-xl border border-slate-200 bg-white p-6 transition-colors duration-state-change ease-state-change hover:border-[#2563EB]/55"
          >
            <div className="flex-1 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[11px] font-medium text-slate-600">
                  01 · TRANSPARANSI ALASAN
                </span>
                <h3 className="font-headline text-title-lg text-[#0F172A]">
                  Lumina: Alasan Jelas
                </h3>
                <p className="font-body text-body-sm text-slate-600 leading-relaxed">
                  Setiap usulan PO dan draf pesan disertai perhitungan stok serta harga kontrak snapshot agar keputusan selalu terbaca.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-col gap-2 font-mono text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">stok_saat_ini</span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">4 karton (&lt;10)</span>
                </div>
                <div className="h-px bg-slate-100" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">proyeksi_tutup</span>
                  <span className="font-semibold text-[#1D4ED8] tabular-nums">15 hari jual</span>
                </div>
                <div className="h-px bg-slate-100" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">harga_snapshot</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#059669] tabular-nums">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Rp48.000
                  </span>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </motion.div>

        {/* Pilar 02: Gate - 3-Track Signal Bar */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.32, delay: 0.05, ease: EASE_EDITORIAL }}
          className="flex"
        >
          <SpotlightCard
            variant="light"
            className="w-full rounded-xl border border-slate-200 bg-white p-6 transition-colors duration-state-change ease-state-change hover:border-[#2563EB]/55"
          >
            <div className="flex-1 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[11px] font-medium text-slate-600">
                  02 · RBAC SERVER 3-TIER
                </span>
                <h3 className="font-headline text-title-lg text-[#0F172A]">
                  Gate: Validasi 3-Tier
                </h3>
                <p className="font-body text-body-sm text-slate-600 leading-relaxed tabular-nums">
                  Rekap kecil otomatis (Tier 1), draf menengah ditinjau Staf (Tier 2), dan transaksi di atas {maxPo} dikunci khusus Owner.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-col gap-2.5">
                {[
                  { label: 'Tier 1 · Otomatis', value: `${tier1Pct}%`, width: `${Math.min(100, Math.max(45, tier1Pct))}%`, cls: 'bg-[#059669]', text: 'text-[#065F46]' },
                  { label: 'Tier 2 · Staf', value: 'Edit & Cek', width: '58%', cls: 'bg-[#2563EB]', text: 'text-[#1D4ED8]' },
                  { label: 'Tier 3 · Owner', value: 'Wajib Kunci', width: '34%', cls: 'bg-[#DC2626]', text: 'text-[#991B1B]' },
                ].map((track) => (
                  <div key={track.label} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span className={track.text}>{track.label}</span>
                      <span className="text-slate-600">{track.value}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${track.cls}`}
                        style={{ width: track.width }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </SpotlightCard>
        </motion.div>

        {/* Pilar 03: Linked Hash Chain */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.32, delay: 0.1, ease: EASE_EDITORIAL }}
          className="flex"
        >
          <SpotlightCard
            variant="light"
            className="w-full rounded-xl border border-slate-200 bg-white p-6 transition-colors duration-state-change ease-state-change hover:border-[#2563EB]/55"
          >
            <div className="flex-1 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[11px] font-medium text-slate-600">
                  03 · APPEND-ONLY LEDGER
                </span>
                <h3 className="font-headline text-title-lg text-[#0F172A]">
                  Atribusi Jujur &amp; Audit
                </h3>
                <p className="font-body text-body-sm text-slate-600 leading-relaxed">
                  Scope Ledger memisahkan draf AI, edit Staf, dan putusan Owner dengan rantai SHA-256 bertanda tangan HMAC-SHA256.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-col gap-2 font-mono text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#0F172A] font-semibold tabular-nums">
                    <GitCommitHorizontal className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
                    #141 -&gt; #142
                  </span>
                  <span className="text-[#059669] font-semibold">UTUH</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-600">
                  <span>Atribusi</span>
                  <span className="text-[#0F172A]">AI · Staf · Owner</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-600">
                  <span>HEAD</span>
                  <span className="text-[#1D4ED8] font-medium truncate tabular-nums">{headShort}</span>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </motion.div>
      </div>
    </section>
  );
}
