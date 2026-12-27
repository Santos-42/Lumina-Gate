import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, Ban, CheckCircle2 } from 'lucide-react';
import { formatIDR, shortHash } from '@shared/policy-engine/router';
import { FloatingPillNav } from '@/components/layout/FloatingPillNav';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { HowItWorksSection } from '@/components/landing/HowItWorksSection';
import { SectionBlend } from '@/components/landing/SectionBlend';
import { WhyLuminaSection } from '@/components/landing/WhyLuminaSection';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { useAuth } from '@/context/AuthContext';
import { useLenisScroll } from '@/hooks/useLenisScroll';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '@/lib/motion';

export default function LandingPage() {
  useLenisScroll(true);
  const { user, loading, summary, refreshSummary } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const dashboardRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: dashboardRef,
    offset: ['start end', 'end start'],
  });
  const dashboardY = useTransform(scrollYProgress, [0, 0.5, 1], [10, 0, -10]);
  const dashboardScale = useTransform(scrollYProgress, [0, 0.35, 1], [0.985, 1, 1]);

  useEffect(() => {
    if (!loading && summary === null) {
      void refreshSummary();
    }
  }, [loading, summary, refreshSummary]);

  const passedChecks = summary?.passedChecks ?? 4;
  const totalChecks = summary?.totalChecks ?? 5;
  const pctDash = Math.round(314 * (1 - passedChecks / Math.max(1, totalChecks)));
  const maxPoLabel = summary ? formatIDR(summary.maxPoTier2Idr) : 'Rp5.000.000';
  const roleLabel = user ? `${user.role} · Sumber Pangan` : 'Toko Sumber Pangan Jaya';
  const heroTasks = summary?.heroTasks ?? [];

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <FloatingPillNav />

      <main id="top" className="flex-1 pt-20 sm:pt-28">
        {/* Hero */}
        <section className="relative bg-surface pb-10 sm:pb-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-page-margin flex flex-col gap-8 sm:gap-10">
            {/* Hero heading & CTA render instan (opacity: 1) demi LCP optimal */}
            <div className="flex flex-col gap-4 sm:gap-5 max-w-4xl">
              <h1 className="font-headline text-[32px] leading-[1.1] tracking-[-0.02em] sm:text-display-lg text-[#112250] text-balance">
                Kendali deterministik agen AI untuk UMKM,
                <br />
                <span className="text-[#3C5070]">terang alasannya, tegas batasnya.</span>
              </h1>
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-5 sm:gap-6 pt-1">
                <p className="font-body text-body-md sm:text-body-lg text-[#3C5070] max-w-xl text-pretty">
                  Validasi 3-Tier berbasis aturan server, Consent Gate UU PDP, dan rantai audit SHA-256 dalam satu ruang kendali terukur.
                </p>
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                  <MagneticButton className="inline-flex w-full sm:w-auto">
                    <motion.div
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                      className="inline-flex w-full sm:w-auto"
                    >
                      <Link
                        to="/login"
                        className="group min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 pl-5 pr-2 py-2 rounded-full bg-[#112250] text-[#F5F0E9] hover:bg-[#1B3370] hover:-translate-y-0.5 transition-[transform,border-color,background-color,box-shadow] duration-200 ease-out"
                      >
                        <span className="font-label text-label-lg">Masuk Ruang Kerja</span>
                        <span className="w-7 h-7 rounded-full bg-[#E0C58F] text-[#112250] flex items-center justify-center">
                          <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                        </span>
                      </Link>
                    </motion.div>
                  </MagneticButton>
                  <MagneticButton className="inline-flex w-full sm:w-auto">
                    <motion.div
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                      className="inline-flex w-full sm:w-auto"
                    >
                      <Link
                        to="/register"
                        className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#FDFBF7] border border-[#D9CBC2] text-[#112250] hover:bg-[#ECE5DC] hover:border-[#3C5070]/50 hover:-translate-y-0.5 transition-[transform,border-color,background-color,box-shadow] duration-200 ease-out"
                      >
                        <span className="font-label text-label-lg">Daftar Akun Toko</span>
                      </Link>
                    </motion.div>
                  </MagneticButton>
                </div>
              </div>
            </div>

            {/* Panel Live Hero tersinkronisasi API /api/v1/public/summary dengan scroll-linked GPU depth */}
            <div ref={dashboardRef} className="relative">
              <motion.div
                style={
                  prefersReducedMotion
                    ? undefined
                    : { y: dashboardY, scale: dashboardScale }
                }
                className="bg-obsidian border border-obsidian-border rounded-xl sm:rounded-lg p-4 sm:p-6 text-on-obsidian grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch will-change-transform"
              >
              {/* Kartu 1: Skor Gerbang Pre-Action */}
              <div className="lg:col-span-4 flex flex-col gap-4 justify-between">
                <div className="bg-obsidian-card border border-obsidian-border rounded-md p-6 flex flex-col items-center justify-center gap-3 flex-1">
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-on-obsidian-muted">Pre-Action Gate</span>
                    <span className="font-mono text-mono-sm text-secondary-container tabular-nums">
                      {summary?.gateLatencyP50 ?? 14} ms
                    </span>
                  </div>
                  <div className="relative w-32 h-32 flex items-center justify-center my-1">
                    <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                      <circle cx="60" cy="60" r="50" fill="none" stroke="#3C5070" strokeWidth="6" />
                      <circle
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke="#E0C58F"
                        strokeWidth="6"
                        strokeDasharray="314"
                        strokeDashoffset={pctDash}
                        strokeLinecap="round"
                        style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.2, 0, 0, 1)' }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-headline text-headline-lg text-on-obsidian tabular-nums">
                        {passedChecks}/{totalChecks}
                      </span>
                      <span className="font-body text-body-sm text-on-obsidian-muted">gerbang lolos</span>
                    </div>
                  </div>
                </div>
                <div className="bg-surface-container-lowest text-on-surface rounded-md p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-outline">Penanggung Jawab</span>
                    <p className="font-title text-title-md text-on-surface truncate">{roleLabel}</p>
                  </div>
                  <Link
                    to={user ? '/inbox' : '/login'}
                    className="min-h-[36px] inline-flex items-center px-4 py-1.5 rounded-full bg-cobalt-bright text-on-cobalt-bright font-label text-label-sm hover:bg-primary shrink-0"
                  >
                    Tinjau
                  </Link>
                </div>
              </div>

              {/* Kartu 2: Status Pemeriksaan Gerbang Deterministik */}
              <div className="lg:col-span-4 bg-obsidian-card border border-obsidian-border rounded-md p-6 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between border-b border-obsidian-border pb-3 gap-2">
                  <div>
                    <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-on-obsidian-muted">Validasi Deterministik</span>
                    <h2 className="font-title text-title-lg text-on-obsidian">Pemeriksaan Gerbang</h2>
                  </div>
                  <span className="font-mono text-mono-sm text-secondary-container">
                    {summary?.activeVersion ?? 'v3'}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between py-1.5 border-b border-obsidian-border gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {summary?.operationalStatus === 'beku' ? (
                        <Ban className="w-4 h-4 text-error-container shrink-0" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                      )}
                      <span className="font-body text-body-md text-on-obsidian truncate">
                        Kill Switch Nonaktif
                      </span>
                    </div>
                    <span className={`font-mono text-mono-sm ${summary?.operationalStatus === 'beku' ? 'text-error-container' : 'text-on-obsidian-muted'}`}>
                      {summary?.operationalStatus === 'beku' ? 'BEKU' : 'LOLOS'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1.5 border-b border-obsidian-border gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                      <span className="font-body text-body-md text-on-obsidian truncate">
                        Masking PII ke LLM
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-on-obsidian-muted">AMAN</span>
                  </div>

                  <div className="flex items-center justify-between py-1.5 border-b border-obsidian-border gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                      <span className="font-body text-body-md text-on-obsidian truncate">
                        Rantai SHA-256 + HMAC
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-on-obsidian-muted">
                      {summary?.chainValid === false ? 'CEK' : 'UTUH'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1.5 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Ban className="w-4 h-4 text-error-container shrink-0" aria-hidden="true" />
                      <span className="font-body text-body-md text-on-obsidian truncate">
                        Blokir Consent Aktif
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-tier-3-container text-on-tier-3-container shrink-0 tabular-nums">
                      {!summary?.operationalStatus
                        ? '0/3'
                        : summary.operationalStatus === 'operasional'
                          ? '0/3'
                          : summary.operationalStatus === 'beku'
                            ? 'BEKU'
                            : 'PAUSE'}
                    </span>
                  </div>
                </div>

                <p className="font-body text-body-sm text-on-obsidian-muted">
                  Aturan ditegakkan oleh kode server deterministik, bukan oleh model bahasa.
                </p>
              </div>

              {/* Kartu 3: Antrean Menunggu Tinjauan (data live dari server) */}
              <div className="lg:col-span-4 bg-cobalt-bright text-on-cobalt-bright rounded-md p-6 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-white/90">Menunggu Tinjauan</span>
                  <span className="font-mono text-mono-sm tabular-nums">
                    {summary?.pendingTotal ?? 0} Tugas
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {heroTasks.length > 0 ? (
                    heroTasks.map((task) => (
                      <div
                        key={task.id}
                        className="p-4 rounded bg-primary border border-primary-container flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-sm">{task.label}</span>
                          <span className="font-mono text-mono-sm tabular-nums">
                            {task.nominalLabel}
                          </span>
                        </div>
                        <p className="font-title text-title-md truncate">{task.title}</p>
                      </div>
                    ))
                  ) : (
                    <div className="p-4 rounded bg-primary border border-primary-container">
                      <p className="font-title text-title-md">Seluruh antrean sudah ditinjau</p>
                      <p className="font-body text-body-sm opacity-90 mt-1">
                        Tidak ada PO atau draf pesan yang tertahan saat ini.
                      </p>
                    </div>
                  )}
                </div>

                <p className="font-body text-body-sm">
                  PO di atas {maxPoLabel} tertahan otomatis hingga Owner menyetujui.
                </p>
              </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Mengapa Lumina Gate: 3 Kartu Pilar Interaktif dengan Micro-UI */}
        <WhyLuminaSection summary={summary} />

        {/* Transisi full-bleed halus: Mengapa (#F5F0E9) -> Cara Kerja (#112250) */}
        <SectionBlend direction="light-to-dark" toColor="#112250" />

        {/* Cara Kerja: Full-Bleed Dark Surface */}
        <HowItWorksSection summary={summary} isAuthenticated={Boolean(user)} />

        {/* Transisi full-bleed halus: Cara Kerja (#112250) -> Fitur Inti (#F5F0E9) */}
        <SectionBlend direction="dark-to-light" darkColor="#112250" toColor="#F5F0E9" />

        {/* Fitur Inti */}
        <section id="fitur-bento" className="max-w-6xl mx-auto px-4 sm:px-page-margin py-10 sm:py-14 flex flex-col gap-8 sm:gap-10">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-4">
            <div>
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#8A6828]">Modul Inti</span>
              <h2 className="font-headline text-[26px] leading-[1.16] sm:text-headline-lg text-[#112250] mt-1">
                Lima kendali operasional,
                <br />
                <span className="text-[#3C5070]">dalam satu arsitektur terukur.</span>
              </h2>
            </div>
            <motion.div
              whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
              className="inline-flex w-full sm:w-auto"
            >
              <Link
                to="/login"
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#112250] text-[#F5F0E9] font-label text-label-lg hover:bg-[#1B3370] hover:-translate-y-0.5 transition-[transform,background-color] duration-200 ease-out"
              >
                <span>Masuk &amp; Uji Skenario</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </motion.div>
          </div>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.99 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
            className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch"
          >
            <SpotlightCard
              variant="light"
              className="md:col-span-7 bg-[#FDFBF7] border border-[#D9CBC2] hover:border-[#112250]/50 hover:-translate-y-0.5 hover:shadow-md rounded-2xl transition-[transform,border-color,background-color,box-shadow] duration-200 ease-out"
            >
              <Link
                to={user ? '/intent-studio' : '/login'}
                className="p-6 flex-1 flex flex-col justify-between gap-4"
              >
                <div>
                  <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#8A6828]">Intent Studio</span>
                  <h3 className="font-headline text-headline-md text-[#112250] mt-1">
                    Aturan Bahasa Alami + Pratinjau JSON
                  </h3>
                  <p className="font-body text-body-md text-[#3C5070] mt-1">
                    Kompilasi instruksi pemilik toko, deteksi konflik nominal maupun izin UU PDP, lalu kunci versi kebijakan.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F5F0E9] border border-[#D9CBC2] font-mono text-mono-sm text-[#112250] break-words">
                  max_po_tier2_idr: {summary?.maxPoTier2Idr ?? 5000000} · require_promo_consent:{' '}
                  {String(summary?.requirePromoConsent ?? true)}
                </div>
              </Link>
            </SpotlightCard>

            <SpotlightCard
              variant="dark"
              className="md:col-span-5 bg-[#112250] text-[#F5F0E9] border border-[#3C5070]/70 hover:bg-[#182C61] hover:-translate-y-0.5 hover:shadow-md rounded-2xl transition-[transform,border-color,background-color,box-shadow] duration-200 ease-out"
            >
              <Link
                to={user ? '/observabilitas' : '/login'}
                className="p-6 flex-1 flex flex-col justify-between gap-4"
              >
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#E0C58F]">Telemetri Gerbang</span>
                <div className="flex items-baseline gap-2">
                  <span className="font-headline text-display-lg tabular-nums">
                    {summary?.gateLatencyP50 ?? 14}
                  </span>
                  <span className="font-title text-title-lg">ms (p50)</span>
                </div>
                <p className="font-body text-body-sm text-[#C4CEDF]">
                  Distribusi persentase Tier dihitung memakai pembulatan Hamilton agar total selalu tepat 100%.
                </p>
              </Link>
            </SpotlightCard>

            <SpotlightCard
              variant="dark"
              className="md:col-span-6 bg-[#112250] text-[#F5F0E9] border border-[#3C5070]/70 hover:border-[#E0C58F]/60 hover:-translate-y-0.5 hover:shadow-md rounded-2xl transition-[transform,border-color,background-color,box-shadow] duration-200 ease-out"
            >
              <Link
                to={user ? '/ledger' : '/login'}
                className="p-6 flex-1 flex flex-col justify-between gap-4"
              >
                <div>
                  <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#E0C58F]">Scope Ledger</span>
                  <h3 className="font-headline text-headline-md text-[#F5F0E9] mt-1">
                    Jejak Audit SHA-256 + HMAC-SHA256
                  </h3>
                </div>
                <div className="divide-y divide-[#3C5070]/60 font-mono text-mono-sm">
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-[#C4CEDF]">HEAD Terbaru</span>
                    <span className="text-[#E0C58F]">
                      {summary?.chainHeadShort ? shortHash(summary.chainHeadShort) : '-'}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between items-center gap-2">
                    <span className="text-[#C4CEDF]">Ekspor CSV</span>
                    <span className="px-2 py-0.5 rounded-full bg-tier-1-container text-on-tier-1-container">
                      Anti Formula Injection
                    </span>
                  </div>
                </div>
              </Link>
            </SpotlightCard>

            <div className="md:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-4">
              <div>
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Inbox &amp; Consent</span>
                <h3 className="font-headline text-headline-md text-on-surface mt-1">
                  Kolaborasi Staf &amp; Owner Terkendali
                </h3>
                <p className="font-body text-body-md text-on-surface-variant mt-1">
                  Edit jumlah unit Tier 2 otomatis memicu eskalasi ke Tier 3 jika melampaui ambang. Pencabutan izin berlaku seketika.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={user ? '/inbox' : '/login'}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-low text-on-surface font-label text-label-md hover:bg-surface-container transition-colors"
                >
                  <span>Buka Inbox Tinjauan</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to={user ? '/consent' : '/login'}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-low transition-colors"
                >
                  <span>Consent Pelanggan</span>
                </Link>
              </div>
            </div>
          </motion.div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
