import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, Ban, CheckCircle2 } from 'lucide-react';
import { formatIDR } from '@shared/policy-engine/router';
import { FloatingPillNav } from '@/components/layout/FloatingPillNav';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { HowItWorksSection } from '@/components/landing/HowItWorksSection';
import { SectionBlend } from '@/components/landing/SectionBlend';
import { WhyLuminaSection } from '@/components/landing/WhyLuminaSection';
import { MagneticButton } from '@/components/ui/MagneticButton';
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
              <h1 className="font-headline text-[32px] leading-[1.09] tracking-[-0.028em] sm:text-display-lg text-on-surface text-balance">
                Kendali agen AI untuk UMKM,
                <br />
                <span className="text-slate-500">terang alasannya, tegas batasnya.</span>
              </h1>
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-5 sm:gap-6 pt-1">
                <p className="font-body text-body-md sm:text-body-lg text-on-surface-variant max-w-xl text-pretty">
                  Agen AI membantu menyusun pesanan ke pemasok dan membalas pelanggan. Pesanan besar menunggu persetujuan pemilik toko.
                </p>
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                  <MagneticButton className="inline-flex w-full sm:w-auto">
                    <motion.div
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                      className="inline-flex w-full sm:w-auto"
                    >
                      <Link
                        to="/login"
                        className="group min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors duration-state-change ease-state-change"
                      >
                        <span className="font-label text-label-lg">Uji Ruang Kerja Demo</span>
                        <ArrowRight className="w-4 h-4 transition-transform duration-state-change group-hover:translate-x-0.5" aria-hidden="true" />
                      </Link>
                    </motion.div>
                  </MagneticButton>
                  <Link
                    to="/register"
                    className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-white border border-slate-200 text-[#0F172A] hover:bg-slate-100 hover:border-slate-300 transition-colors duration-state-change ease-state-change"
                  >
                    <span className="font-label text-label-lg">Buat Akun UMKM</span>
                  </Link>
                </div>
              </div>

              {/* Strip Pintasan Uji Juri 1-Klik */}
              <div className="pt-3 border-t border-slate-200/90 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-slate-600">
                
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/login?preset=owner"
                    className="min-h-[44px] sm:min-h-[30px] inline-flex items-center px-2.5 py-1 rounded-md border border-slate-200 bg-white font-label text-[12px] text-[#0F172A] hover:border-[#2563EB]/50 hover:text-[#1D4ED8] transition-colors duration-state-change"
                  >
                    Demo 1-Klik: Owner
                  </Link>
                  <Link
                    to="/login?preset=staf"
                    className="min-h-[44px] sm:min-h-[30px] inline-flex items-center px-2.5 py-1 rounded-md border border-slate-200 bg-white font-label text-[12px] text-[#0F172A] hover:border-[#2563EB]/50 hover:text-[#1D4ED8] transition-colors duration-state-change"
                  >
                    Demo 1-Klik: Staf
                  </Link>
                </div>
                
              </div>
            </div>

            {/* Panel Live Hero tersinkronisasi API /api/v1/public/summary dengan grid hairline datar */}
            <div ref={dashboardRef} className="relative">
              <motion.div
                style={
                  prefersReducedMotion
                    ? undefined
                    : { y: dashboardY, scale: dashboardScale }
                }
                className="bg-obsidian border border-obsidian-border rounded-xl text-on-obsidian overflow-hidden will-change-transform"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.09]">
                  {/* Kolom 1: Skor Gerbang Pre-Action */}
                  <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-on-obsidian-muted">Pemeriksaan</span>
                      
                    </div>

                    <div className="relative w-32 h-32 flex items-center justify-center mx-auto my-1">
                      <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                        <circle cx="60" cy="60" r="50" fill="none" stroke="#1E293B" strokeWidth="6" />
                        <circle
                          cx="60"
                          cy="60"
                          r="50"
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth="6"
                          strokeDasharray="314"
                          strokeDashoffset={pctDash}
                          strokeLinecap="round"
                          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.23, 1, 0.32, 1)' }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="font-headline text-headline-lg text-on-obsidian tabular-nums">
                          {passedChecks}/{totalChecks}
                        </span>
                        <span className="font-body text-body-sm text-on-obsidian-muted">cek lolos</span>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-white/[0.09] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="uppercase tracking-[0.12em] text-[10px] font-semibold text-on-obsidian-muted">Penanggung Jawab</span>
                        <p className="font-title text-title-md text-on-obsidian truncate mt-0.5">{roleLabel}</p>
                      </div>
                      <Link
                        to={user ? '/inbox' : '/login'}
                        className="min-h-[44px] sm:min-h-[36px] inline-flex items-center px-3.5 py-1.5 rounded-md bg-cobalt-bright text-on-cobalt-bright font-label text-label-sm hover:bg-primary transition-colors duration-state-change shrink-0"
                      >
                        Tinjau
                      </Link>
                    </div>
                  </div>

                  {/* Kolom 2: Status Hasil Cek Deterministik */}
                  <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between border-b border-white/[0.09] pb-3 gap-2">
                      <div>
                        <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-on-obsidian-muted">Keamanan</span>
                        <h2 className="font-title text-title-lg text-on-obsidian">Hasil Cek</h2>
                      </div>
                      
                    </div>

                    <div className="divide-y divide-white/[0.08]">
                      <div className="flex items-center justify-between py-2.5 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {summary?.operationalStatus === 'beku' ? (
                            <Ban className="w-4 h-4 text-error-container shrink-0" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                          )}
                          <span className="font-body text-body-md text-on-obsidian truncate">
                            Tombol darurat
                          </span>
                        </div>
                        <span className={`font-mono text-mono-sm ${summary?.operationalStatus === 'beku' ? 'text-error-container' : 'text-on-obsidian-muted'}`}>
                          {summary?.operationalStatus === 'beku' ? 'BEKU' : 'LOLOS'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-2.5 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                          <span className="font-body text-body-md text-on-obsidian truncate">
                            Data pelanggan disamarkan
                          </span>
                        </div>
                        <span className="font-mono text-mono-sm text-on-obsidian-muted">AMAN</span>
                      </div>

                      <div className="flex items-center justify-between py-2.5 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                          <span className="font-body text-body-md text-on-obsidian truncate">
                            Catatan riwayat
                          </span>
                        </div>
                        <span className="font-mono text-mono-sm text-on-obsidian-muted">
                          {summary?.chainValid === false ? 'CEK' : 'UTUH'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-2.5 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Ban className="w-4 h-4 text-error-container shrink-0" aria-hidden="true" />
                          <span className="font-body text-body-md text-on-obsidian truncate">
                            Izin pelanggan
                          </span>
                        </div>
                        <span className="font-mono text-mono-sm px-2 py-0.5 rounded-md bg-tier-3-container text-on-tier-3-container shrink-0 tabular-nums">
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

                    
                  </div>

                  {/* Kolom 3: Antrean Menunggu Tinjauan (data live dari server) */}
                  <div className="lg:col-span-4 p-5 sm:p-6 bg-[#111622] flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between border-b border-white/[0.09] pb-3 gap-2">
                      <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#60A5FA]">
                        Menunggu Tinjauan
                      </span>
                      <span className="font-mono text-mono-sm text-white tabular-nums">
                        {summary?.pendingTotal ?? 0} Tugas
                      </span>
                    </div>

                    <div className="divide-y divide-white/[0.09] flex-1">
                      {heroTasks.length > 0 ? (
                        heroTasks.map((task) => (
                          <div
                            key={task.id}
                            className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] text-[#60A5FA]">{task.label}</span>
                              <span className="font-mono text-mono-sm text-white tabular-nums">
                                {task.nominalLabel}
                              </span>
                            </div>
                            <p className="font-title text-title-md text-on-obsidian truncate">{task.title}</p>
                          </div>
                        ))
                      ) : (
                        <div className="py-3">
                          <p className="font-title text-title-md text-on-obsidian">Seluruh antrean sudah ditinjau</p>
                          <p className="font-body text-body-sm text-on-obsidian-muted mt-1">
                            Tidak ada PO atau draf pesan yang tertahan saat ini.
                          </p>
                        </div>
                      )}
                    </div>

                    <p className="font-body text-body-sm text-on-obsidian-muted pt-3 border-t border-white/[0.09] tabular-nums">
                      PO di atas <span className="text-white font-mono">{maxPoLabel}</span> tertahan otomatis hingga Owner menyetujui.
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Mengapa Lumina Gate: 3 Kartu Pilar Interaktif dengan Micro-UI */}
        <WhyLuminaSection summary={summary} />

        {/* Transisi full-bleed halus: Mengapa (#F8FAFC) -> Cara Kerja (#0B0E14) */}
        <SectionBlend direction="light-to-dark" toColor="#0B0E14" />

        {/* Cara Kerja: Full-Bleed Dark Surface */}
        <HowItWorksSection summary={summary} isAuthenticated={Boolean(user)} />

        {/* Transisi full-bleed halus: Cara Kerja (#0B0E14) -> Fitur Inti (#F8FAFC) */}
        <SectionBlend direction="dark-to-light" darkColor="#0B0E14" toColor="#F8FAFC" />

        {/* Fitur Inti */}
        <section id="fitur-bento" className="max-w-6xl mx-auto px-4 sm:px-page-margin py-10 sm:py-14 flex flex-col gap-8 sm:gap-10">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-4">
            <div>
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Halaman Inti</span>
              <h2 className="font-headline text-[26px] leading-[1.14] tracking-[-0.025em] sm:text-headline-lg text-on-surface mt-1">
                Semua kendali operasional,
                <br />
                <span className="text-slate-500">tanpa kerumitan berlebihan.</span>
              </h2>
            </div>
            <Link
              to="/login"
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-obsidian text-on-obsidian font-label text-label-lg hover:bg-primary transition-colors duration-state-change ease-state-change"
            >
              <span>Masuk &amp; Uji Skenario</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.32, ease: EASE_EDITORIAL }}
            className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch"
          >
            <Link
              to={user ? '/intent-studio' : '/login'}
              className="md:col-span-12 bg-white border border-slate-200 hover:border-[#2563EB]/60 rounded-xl p-6 flex flex-col justify-between gap-4 transition-colors duration-state-change ease-state-change"
            >
              <div>
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#1D4ED8]">Intent Studio</span>
                <h3 className="font-headline text-headline-md text-[#0F172A] mt-1">
                  Atur aturan toko dengan bahasa sehari-hari
                </h3>
                <p className="font-body text-body-md text-slate-600 mt-1">
                  Tentukan batas pesanan dan izin promosi, lalu simpan.
                </p>
              </div>
              
            </Link>

            

            <Link
              to={user ? '/ledger' : '/login'}
              className="md:col-span-6 bg-[#0B0E14] text-[#F8FAFC] border border-white/[0.10] hover:border-[#3B82F6]/60 rounded-xl p-6 flex flex-col justify-between gap-4 transition-colors duration-state-change ease-state-change"
            >
              <div>
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#60A5FA]">Scope Ledger</span>
                <h3 className="font-headline text-headline-md text-[#F8FAFC] mt-1">
                  Riwayat semua keputusan
                </h3>
              </div>
              
            </Link>

            <div className="md:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
              <div>
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Inbox &amp; Consent</span>
                <h3 className="font-headline text-headline-md text-on-surface mt-1">
                  Staf dan pemilik bekerja bareng
                </h3>
                <p className="font-body text-body-md text-on-surface-variant mt-1">
                  Pesanan yang melewati batas diteruskan ke pemilik toko.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={user ? '/inbox' : '/login'}
                  className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 text-on-surface font-label text-label-md hover:bg-slate-200 transition-colors duration-state-change"
                >
                  <span>Buka Inbox Tinjauan</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to={user ? '/consent' : '/login'}
                  className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 text-on-surface font-label text-label-md hover:bg-slate-100 transition-colors duration-state-change"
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
