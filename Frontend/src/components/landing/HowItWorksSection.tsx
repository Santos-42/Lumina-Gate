import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  EyeOff,
  FileCode2,
  GitCommitHorizontal,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { formatIDR } from '@shared/policy-engine/router';
import type { PublicSummary } from '@shared/policy-engine/types';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '@/lib/motion';

interface StepSpec {
  index: number;
  code: string;
  title: string;
  roleTag: string;
  summary: string;
}

const STEPS: StepSpec[] = [
  {
    index: 0,
    code: '01',
    title: 'Intent Locking',
    roleTag: 'Owner',
    summary:
      'Owner menulis aturan dan batas nominal dalam bahasa sehari-hari; parser mengompilasinya ke skema JSON dan menolak konflik angka sebelum aturan aktif.',
  },
  {
    index: 1,
    code: '02',
    title: 'Pre-Processing Anonim 0 PII',
    roleTag: 'Proxy Masking',
    summary:
      'Data transaksi dan pelanggan toko disaring otomatis menjadi kode anonim sebelum dibaca model AI sehingga data pribadi mentah tidak pernah keluar.',
  },
  {
    index: 2,
    code: '03',
    title: 'Pre-Action Gate & Routing 3-Tier',
    roleTag: 'Kode Deterministik',
    summary:
      'Gerbang backend menilai risiko setiap aksi lalu membaginya ke Tier 1 Otomatis, Tier 2 Staf, Tier 3 Owner, atau memblokir pesan tanpa izin promosi.',
  },
  {
    index: 3,
    code: '04',
    title: 'Scope Ledger Append-Only',
    roleTag: 'Cloudflare D1',
    summary:
      'Setiap putusan gerbang dan atribusi AI vs manusia dirantai SHA-256 dan ditandatangani HMAC-SHA256 secara permanen agar siap diverifikasi kapan saja.',
  },
];

interface HowItWorksSectionProps {
  summary: PublicSummary | null;
  isAuthenticated: boolean;
}

export function HowItWorksSection({ summary, isAuthenticated }: HowItWorksSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const progressRatio = (activeIndex + 1) / STEPS.length;

  const activeVersion = summary?.activeVersion ?? 'v3';
  const maxPoTier2 = summary?.maxPoTier2Idr ?? 5000000;
  const tier1Pct = summary?.tier1Pct ?? 68;
  const gateLatency = summary?.gateLatencyP50 ?? 14;
  const chainHeadShort = summary?.chainHeadShort ?? '';
  const ledgerLabel = 'entri aktif di rantai server D1 / mock-edge';
  const operationalStatus = summary?.operationalStatus ?? 'operasional';

  return (
    <section id="alur-kerja" className="w-full bg-[#0B0E14] text-on-obsidian py-16 sm:py-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-page-margin flex flex-col gap-10">
        {/* Header Seksi */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-secondary-container">
              Cara Kerja · Lumina Gate
            </span>
            <h2 className="font-headline text-headline-lg text-on-obsidian mt-2 text-balance">
              Empat tahap deterministik dari aturan toko ke bukti audit terverifikasi.
            </h2>
          </div>
          <p className="font-body text-body-sm text-on-obsidian-muted max-w-sm">
            Pilih setiap langkah untuk melihat pratinjau langsung cara Lumina Gate memproses data dan menahan risiko.
          </p>
        </div>

        {/* Grid 2 Kolom Lapang (5 : 7) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Kolom Kiri: Interactive 4-Step Vertical Stepper Timeline */}
          <div className="lg:col-span-5 relative flex flex-col gap-3" role="tablist" aria-label="Tahapan cara kerja Lumina Gate">
            {/* Garis trek vertikal */}
            <div
              className="hidden sm:block absolute left-[19px] top-6 bottom-6 w-[2px] bg-obsidian-border rounded-full overflow-hidden"
              aria-hidden="true"
            >
              <motion.div
                className="w-full h-full bg-gradient-to-b from-secondary-container to-cobalt-bright origin-top"
                animate={{ scaleY: progressRatio }}
                transition={prefersReducedMotion ? { duration: 0.01 } : { duration: 0.4, ease: EASE_EDITORIAL }}
              />
            </div>

            {STEPS.map((step) => {
              const isActive = step.index === activeIndex;
              return (
                <motion.button
                  key={step.code}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveIndex(step.index)}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={VIEWPORT_ONCE}
                  transition={{
                    duration: 0.4,
                    delay: prefersReducedMotion ? 0 : step.index * 0.06,
                    ease: EASE_EDITORIAL,
                  }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  className={`relative text-left w-full rounded-xl border p-4 sm:pl-14 transition-[transform,border-color,background-color,color] duration-200 ease-out hover:-translate-y-0.5 ${
                    isActive
                      ? 'bg-obsidian-card border-cobalt-bright text-on-obsidian'
                      : 'bg-obsidian/60 border-obsidian-border text-on-obsidian-muted hover:border-outline hover:text-on-obsidian'
                  }`}
                >
                  {/* Node angka di trek vertikal */}
                  <span
                    className={`hidden sm:flex items-center justify-center w-8 h-8 rounded-full font-mono text-mono-sm font-semibold absolute left-1 top-4 border transition-colors ${
                      isActive
                        ? 'bg-cobalt-bright border-secondary-container text-on-cobalt-bright'
                        : 'bg-obsidian border-obsidian-border text-on-obsidian-muted'
                    }`}
                    aria-hidden="true"
                  >
                    {step.code}
                  </span>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-title text-title-md">
                      <span className="sm:hidden font-mono text-mono-sm text-secondary-container mr-2">
                        {step.code}
                      </span>
                      {step.title}
                    </span>
                    <span
                      className={`font-mono text-mono-sm px-2 py-0.5 rounded-full border ${
                        isActive
                          ? 'border-secondary-container/40 text-secondary-container bg-secondary/20'
                          : 'border-obsidian-border text-on-obsidian-muted bg-obsidian-card'
                      }`}
                    >
                      {step.roleTag}
                    </span>
                  </div>
                  <p className={`font-body text-body-sm mt-2 leading-relaxed ${isActive ? 'text-on-obsidian-muted' : 'opacity-80'}`}>
                    {step.summary}
                  </p>
                </motion.button>
              );
            })}
          </div>

          {/* Kolom Kanan: Live Interactive Product Preview Stage */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-obsidian-border bg-obsidian-card overflow-hidden">
              {/* Bar jendela pratinjau */}
              <div className="px-5 py-3.5 border-b border-obsidian-border flex flex-wrap items-center justify-between gap-2 bg-obsidian/70">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-cobalt-bright" aria-hidden="true" />
                  <span className="font-mono text-mono-sm text-on-obsidian">
                    Lumina Gate Preview · Step {STEPS[activeIndex]?.code}
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-secondary-container">
                  {activeVersion} · LIVE SNAPSHOT
                </span>
              </div>

              <div className="p-5 sm:p-6 min-h-[340px] flex flex-col justify-between">
                <AnimatePresence mode="wait">
                  {activeIndex === 0 ? (
                    <motion.div
                      key="stage-0"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
                      className="flex flex-col gap-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-on-obsidian">
                          <FileCode2 className="w-4 h-4 text-secondary-container" aria-hidden="true" />
                          <span className="font-title text-title-md">
                            Kompilasi Aturan Bahasa Alami ke JSON
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-tier-1-container text-on-tier-1-container font-label text-label-sm">
                          0 Konflik · Deterministik
                        </span>
                      </div>

                      <div className="p-4 rounded-xl bg-obsidian border border-obsidian-border flex flex-col gap-1.5">
                        <span className="font-mono text-mono-sm text-on-obsidian-muted">
                          INPUT OWNER (BAHASA SEHARI-HARI)
                        </span>
                        <p className="font-body text-body-md text-on-obsidian leading-relaxed">
                          "Pantau stok dan siapkan draf order ulang maksimal{' '}
                          <span className="text-secondary-container font-medium">
                            {formatIDR(maxPoTier2)}
                          </span>{' '}
                          bila stok di bawah <span className="text-secondary-container font-medium">10 unit</span>; dilarang menghubungi pelanggan tanpa izin promosi aktif."
                        </p>
                      </div>

                      <div className="flex items-center gap-3 text-on-obsidian-muted font-mono text-mono-sm">
                        <span className="h-[1px] flex-1 bg-obsidian-border" aria-hidden="true" />
                        <span>DITERJEMAHKAN OTOMATIS</span>
                        <span className="h-[1px] flex-1 bg-obsidian-border" aria-hidden="true" />
                      </div>

                      <pre
                        data-lenis-prevent
                        className="p-4 rounded-xl bg-[#111622] border border-obsidian-border font-mono text-mono-sm text-secondary-container overflow-x-auto leading-relaxed"
                      >
{`{
  "rule_version": "${activeVersion}",
  "max_po_tier2_idr": ${maxPoTier2},
  "min_stock_trigger": 10,
  "aggregation_window_days": 7,
  "require_promo_consent": ${String(summary?.requirePromoConsent ?? true)}
}`}
                      </pre>
                    </motion.div>
                  ) : null}

                  {activeIndex === 1 ? (
                    <motion.div
                      key="stage-1"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
                      className="flex flex-col gap-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-on-obsidian">
                          <EyeOff className="w-4 h-4 text-secondary-container" aria-hidden="true" />
                          <span className="font-title text-title-md">
                            Transformasi Masking PII Sebelum Model AI
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-secondary/30 text-secondary-container border border-secondary-container/30 font-mono text-mono-sm">
                          0 PII ke LLM
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="p-4 rounded-xl bg-obsidian border border-tier-3/40 flex flex-col gap-2">
                          <span className="font-mono text-mono-sm text-error-container">
                            SEBELUM (INTERNAL TOKO)
                          </span>
                          <div className="font-mono text-mono-sm text-on-obsidian-muted space-y-1.5 break-all">
                            <p>nama: <span className="text-error-container">Budi S. (disensor)</span></p>
                            <p>no_wa: <span className="text-error-container">0812-XXXX-XXXX</span></p>
                            <p>pesanan: <span className="text-on-obsidian">#ORD-2091</span></p>
                            <p>izin_promo: <span className="text-secondary-container">aktif</span></p>
                          </div>
                        </div>

                        <div className="p-4 rounded-xl bg-obsidian border border-secondary-container/40 flex flex-col gap-2">
                          <span className="font-mono text-mono-sm text-secondary-container">
                            SESUDAH (KE MODEL AI)
                          </span>
                          <div className="font-mono text-mono-sm text-on-obsidian space-y-1.5">
                            <p>customer_id: <span className="text-secondary-container">#PLG-8842</span></p>
                            <p>no_wa: <span className="text-on-obsidian-muted">[DIHAPUS]</span></p>
                            <p>pesanan: <span className="text-on-obsidian">#ORD-2091</span></p>
                            <p>tujuan: <span className="text-secondary-container">transaksional</span></p>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-obsidian/80 border border-obsidian-border flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-secondary-container shrink-0 mt-0.5" aria-hidden="true" />
                        <p className="font-body text-body-sm text-on-obsidian-muted">
                          Proxy backend memetakan balik ID anonim <code className="text-on-obsidian">#PLG-8842</code> hanya setelah lolos Pre-Action Gate dan persetujuan manusia.
                        </p>
                      </div>
                    </motion.div>
                  ) : null}

                  {activeIndex === 2 ? (
                    <motion.div
                      key="stage-2"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
                      className="flex flex-col gap-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-on-obsidian">
                          <SlidersHorizontal className="w-4 h-4 text-secondary-container" aria-hidden="true" />
                          <span className="font-title text-title-md">
                            Tiga Jalur Pengawasan + Blokir Consent
                          </span>
                        </div>
                        <span className="font-mono text-mono-sm text-on-obsidian-muted tabular-nums">
                          {gateLatency} ms (p50)
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-4 rounded-xl bg-obsidian border border-tier-1/40 flex flex-col gap-1.5">
                          <span className="font-mono text-mono-sm text-tier-1-container">TIER 1</span>
                          <p className="font-headline text-headline-md text-on-obsidian tabular-nums">
                            {tier1Pct}% Otomatis
                          </p>
                          <p className="font-body text-body-sm text-on-obsidian-muted">
                            Rekap stok internal reversibel dengan opsi Undo.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-obsidian border border-tier-2/50 flex flex-col gap-1.5">
                          <span className="font-mono text-mono-sm text-tier-2-container">TIER 2</span>
                          <p className="font-headline text-headline-md text-on-obsidian">
                            Edit Staf
                          </p>
                          <p className="font-body text-body-sm text-on-obsidian-muted">
                            Draf PO hingga {formatIDR(maxPoTier2)} dapat disesuaikan.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-obsidian border border-cobalt-bright flex flex-col gap-1.5">
                          <span className="font-mono text-mono-sm text-secondary-container">TIER 3</span>
                          <p className="font-headline text-headline-md text-on-obsidian">
                            Kunci Owner
                          </p>
                          <p className="font-body text-body-sm text-on-obsidian-muted">
                            Wajib persetujuan Owner (diverifikasi RBAC server).
                          </p>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-tier-3/15 border border-tier-3/40 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Ban className="w-5 h-5 text-error-container shrink-0 mt-0.5" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="font-label text-label-md text-error-container">
                              Simulasi Blokir Consent Gate: #PLG-4410
                            </p>
                            <p className="font-body text-body-sm text-on-obsidian-muted">
                              Status Opt-out (balasan STOP). Promosi dihentikan sebelum terkirim.
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-tier-3-container text-on-tier-3-container shrink-0 tabular-nums">
                          {operationalStatus === 'operasional' ? '0/3 Blokir' : operationalStatus === 'beku' ? 'BEKU' : 'AUTO-PAUSE'}
                        </span>
                      </div>
                    </motion.div>
                  ) : null}

                  {activeIndex === 3 ? (
                    <motion.div
                      key="stage-3"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
                      className="flex flex-col gap-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-on-obsidian">
                          <GitCommitHorizontal className="w-4 h-4 text-secondary-container" aria-hidden="true" />
                          <span className="font-title text-title-md">
                            Rantai Audit Append-Only (#139 s/d #142+)
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tier-1-container text-on-tier-1-container font-label text-label-sm">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          SHA-256 + HMAC Utuh
                        </span>
                      </div>

                      <div className="divide-y divide-obsidian-border rounded-xl border border-obsidian-border bg-obsidian overflow-hidden font-mono text-mono-sm">
                        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-on-obsidian">#139 · INTENT_ACTIVATED ({activeVersion})</span>
                          <span className="text-on-obsidian-muted">prev: 0000...0000</span>
                        </div>
                        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-on-obsidian">#140 · Rekap Stok Harian</span>
                          <span className="text-tier-1-container">Tier 1 Otomatis</span>
                        </div>
                        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-on-obsidian">#141 · Pesan Promo #PLG-4410</span>
                          <span className="text-error-container">Diblokir Consent</span>
                        </div>
                        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-obsidian-card">
                          <span className="text-secondary-container">#142 · PO Beras Pandan Wangi</span>
                          <span className="text-secondary-container">
                            head: {chainHeadShort || '-'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="font-body text-body-sm text-on-obsidian-muted">
                          {ledgerLabel}
                        </span>
                        <motion.div
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                          className="inline-flex"
                        >
                          <Link
                            to={isAuthenticated ? '/ledger' : '/login'}
                            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary font-label text-label-sm transition-colors"
                          >
                            <span>Buka Demo Scope Ledger</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </Link>
                        </motion.div>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* Strip Metrik Ringkas */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-obsidian-border">
          <div className="rounded-xl bg-obsidian-card border border-obsidian-border hover:border-white/20 hover:-translate-y-0.5 transition-[transform,border-color] duration-200 ease-out p-4">
            <span className="font-mono text-mono-sm text-on-obsidian-muted">TIER 1 OTOMATIS</span>
            <p className="font-headline text-headline-md text-on-obsidian tabular-nums mt-1">
              {tier1Pct}%
            </p>
          </div>
          <div className="rounded-xl bg-obsidian-card border border-obsidian-border hover:border-secondary-container/40 hover:-translate-y-0.5 transition-[transform,border-color] duration-200 ease-out p-4">
            <span className="font-mono text-mono-sm text-on-obsidian-muted">LATENSI GATE (P50)</span>
            <p className="font-headline text-headline-md text-secondary-container tabular-nums mt-1">
              {gateLatency} ms
            </p>
          </div>
          <div className="rounded-xl bg-obsidian-card border border-obsidian-border hover:border-white/20 hover:-translate-y-0.5 transition-[transform,border-color] duration-200 ease-out p-4">
            <span className="font-mono text-mono-sm text-on-obsidian-muted">SAFE DEFAULT</span>
            <p className="font-headline text-headline-md text-on-obsidian mt-1">
              Auto-Pause {3}/3
            </p>
          </div>
          <div className="rounded-xl bg-obsidian-card border border-obsidian-border hover:border-white/20 hover:-translate-y-0.5 transition-[transform,border-color] duration-200 ease-out p-4">
            <span className="font-mono text-mono-sm text-on-obsidian-muted">INTEGRITAS AUDIT</span>
            <p className="font-headline text-headline-md text-on-obsidian mt-1">
              SHA-256 + HMAC
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
