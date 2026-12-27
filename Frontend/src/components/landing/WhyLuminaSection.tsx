import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Eye, GitCommitHorizontal, ShieldCheck } from 'lucide-react';
import { formatIDR, shortHash } from '@shared/policy-engine/router';
import type { PublicSummary } from '@shared/policy-engine/types';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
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
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
          className="flex"
        >
          <SpotlightCard
            variant="light"
            className="w-full rounded-2xl border border-[#E4E0D7] bg-white p-6 transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-[#B87924]/55 hover:shadow-[0_18px_40px_-20px_rgba(18,38,63,0.18)]"
          >
            <div className="flex-1 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#8A5612]">01</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF2F7] text-[#12263F] font-label text-[11px]">
                    <Eye className="w-3 h-3" aria-hidden="true" />
                    Transparansi
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-[#111622]">
                  Lumina: Alasan Jelas
                </h3>
                <p className="font-body text-body-sm text-[#525B6B] leading-relaxed">
                  Setiap usulan PO dan draf pesan disertai perhitungan stok serta harga kontrak snapshot agar keputusan selalu terbaca.
                </p>
              </div>

              <div className="rounded-xl border border-[#E4E0D7] bg-[#F6F5F1] p-3.5 flex flex-col gap-2 font-mono text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#525B6B]">stok_saat_ini</span>
                  <span className="font-semibold text-[#111622] tabular-nums">4 karton (&lt;10)</span>
                </div>
                <div className="h-px bg-[#E4E0D7]" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#525B6B]">proyeksi_tutup</span>
                  <span className="font-semibold text-[#12263F] tabular-nums">15 hari jual</span>
                </div>
                <div className="h-px bg-[#E4E0D7]" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#525B6B]">harga_snapshot</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0F6E56] tabular-nums">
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
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.5, delay: 0.06, ease: EASE_EDITORIAL }}
          className="flex"
        >
          <SpotlightCard
            variant="light"
            className="w-full rounded-2xl border border-[#E4E0D7] bg-white p-6 transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-[#B87924]/55 hover:shadow-[0_18px_40px_-20px_rgba(18,38,63,0.18)]"
          >
            <div className="flex-1 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#8A5612]">02</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FAF3E6] text-[#78350F] border border-[#E8D4B0] font-label text-[11px]">
                    RBAC Server
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-[#111622]">
                  Gate: Validasi 3-Tier
                </h3>
                <p className="font-body text-body-sm text-[#525B6B] leading-relaxed">
                  Rekap kecil otomatis (Tier 1), draf menengah ditinjau Staf (Tier 2), dan transaksi di atas {maxPo} dikunci khusus Owner.
                </p>
              </div>

              <div className="rounded-xl border border-[#252B37] bg-[#0E1117] p-3.5 flex flex-col gap-2.5">
                {[
                  { label: 'Tier 1 · Otomatis', width: `${Math.min(100, Math.max(45, tier1Pct))}%`, cls: 'bg-[#34D399]', text: 'text-[#34D399]', delay: '0s' },
                  { label: 'Tier 2 · Staf', width: '58%', cls: 'bg-[#D49538]', text: 'text-[#D49538]', delay: '0.7s' },
                  { label: 'Tier 3 · Owner', width: '34%', cls: 'bg-[#F87171]', text: 'text-[#FCA5A5]', delay: '1.4s' },
                ].map((track) => (
                  <div key={track.label} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className={track.text}>{track.label}</span>
                      <span className="text-[#9AA3B2]">Aktif</span>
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
            </div>
          </SpotlightCard>
        </motion.div>

        {/* Pilar 03: Linked Hash Chain */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.5, delay: 0.12, ease: EASE_EDITORIAL }}
          className="flex"
        >
          <SpotlightCard
            variant="light"
            className="w-full rounded-2xl border border-[#E4E0D7] bg-white p-6 transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-[#B87924]/55 hover:shadow-[0_18px_40px_-20px_rgba(18,38,63,0.18)]"
          >
            <div className="flex-1 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#8A5612]">03</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E6F4EF] text-[#0A4A3A] font-label text-[11px]">
                    <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                    Append-Only
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-[#111622]">
                  Atribusi Jujur &amp; Audit
                </h3>
                <p className="font-body text-body-sm text-[#525B6B] leading-relaxed">
                  Scope Ledger memisahkan draf AI, edit Staf, dan putusan Owner dengan rantai SHA-256 bertanda tangan HMAC-SHA256.
                </p>
              </div>

              <div className="rounded-xl border border-[#E4E0D7] bg-[#F6F5F1] p-3.5 flex flex-col gap-2.5 font-mono text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#111622] font-semibold">
                    <GitCommitHorizontal className="w-3.5 h-3.5 text-[#12263F]" aria-hidden="true" />
                    #141 → #142
                  </span>
                  <span className="text-[#0F6E56] font-semibold">UTUH</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-[#E5E1D8] text-[#111622]">AI</span>
                  <span className="px-2 py-0.5 rounded bg-[#FAF3E6] text-[#78350F] border border-[#E8D4B0]">Staf</span>
                  <span className="px-2 py-0.5 rounded bg-[#EEF2F7] text-[#12263F]">Owner</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4E0D7] text-[#525B6B] flex items-center justify-between gap-2">
                  <span>HEAD</span>
                  <span className="text-[#12263F] font-medium truncate">{headShort}</span>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </motion.div>
      </div>
    </section>
  );
}
