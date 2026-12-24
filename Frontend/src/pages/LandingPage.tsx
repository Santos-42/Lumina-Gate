import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Ban, CheckCircle2 } from 'lucide-react';
import { formatIDR, shortHash } from '@shared/policy-engine/router';
import { FloatingPillNav } from '@/components/layout/FloatingPillNav';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { HowItWorksSection } from '@/components/landing/HowItWorksSection';
import { WhyLuminaSection } from '@/components/landing/WhyLuminaSection';
import { useAuth } from '@/context/AuthContext';
import { useLenisScroll } from '@/hooks/useLenisScroll';

export default function LandingPage() {
  useLenisScroll(true);
  const { user, summary, refreshSummary } = useAuth();

  useEffect(() => {
    void refreshSummary();
  }, [refreshSummary]);

  const passedChecks = summary?.passedChecks ?? 4;
  const totalChecks = summary?.totalChecks ?? 5;
  const pctDash = Math.round(314 * (1 - passedChecks / Math.max(1, totalChecks)));
  const maxPoLabel = summary ? formatIDR(summary.maxPoTier2Idr) : 'Rp5.000.000';
  const roleLabel = user ? `${user.role} · Sumber Pangan` : 'Toko Sumber Pangan Jaya';
  const heroTasks = summary?.heroTasks ?? [];

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <FloatingPillNav />

      <main id="top" className="flex-1 pt-24 sm:pt-28">
        {/* Hero */}
        <section className="relative bg-surface-container-lowest pb-12 sm:pb-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-page-margin flex flex-col gap-10">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }}
              className="flex flex-col gap-5 max-w-4xl"
            >
              <h1 className="font-headline text-display-lg-mobile sm:text-display-lg text-on-surface text-balance">
                Kendali agen AI untuk UMKM,
                <br />
                <span className="text-outline">terang alasannya, tegas batasnya.</span>
              </h1>
              <div className="flex flex-wrap items-center justify-between gap-6 pt-1">
                <p className="font-body text-body-lg text-on-surface-variant max-w-xl text-pretty">
                  Lumina Gate menyatukan kejelasan alasan keputusan agen AI, gerbang validasi deterministik 3-Tier, Consent Gate UU PDP, dan Scope Ledger SHA-256 dalam satu ruang kerja terukur.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to="/login"
                    className="min-h-[44px] inline-flex items-center gap-2 pl-5 pr-2 py-2 rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary transition-colors"
                  >
                    <span className="font-label text-label-lg">Masuk ke Aplikasi</span>
                    <span className="w-7 h-7 rounded-full bg-surface-container-lowest text-cobalt-bright flex items-center justify-center">
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </Link>
                  <Link
                    to="/register"
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-full bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors"
                  >
                    <span className="font-label text-label-lg">Buat Akun UMKM</span>
                  </Link>
                </div>
              </div>
            </motion.div>

            {/* Panel Live Hero tersinkronisasi API /api/v1/public/summary */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.2, 0, 0, 1] }}
              className="bg-obsidian border border-obsidian-border rounded-lg p-5 sm:p-6 text-on-obsidian grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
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
                      <circle cx="60" cy="60" r="50" fill="none" stroke="#262A34" strokeWidth="6" />
                      <circle
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke="#1D4ED8"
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
                      {summary?.killSwitchActive ? (
                        <Ban className="w-4 h-4 text-error-container shrink-0" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-secondary-container shrink-0" aria-hidden="true" />
                      )}
                      <span className="font-body text-body-md text-on-obsidian truncate">
                        Kill Switch Nonaktif
                      </span>
                    </div>
                    <span className={`font-mono text-mono-sm ${summary?.killSwitchActive ? 'text-error-container' : 'text-on-obsidian-muted'}`}>
                      {summary?.killSwitchActive ? 'BEKU' : 'LOLOS'}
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
                      {summary ? `${summary.consecutiveBlocks}/${summary.maxConsecutiveBlocks}` : '1/3'}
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
        </section>

        {/* Atmospheric Bridge: Hero (#FFFFFF) -> Mengapa (#FAFAFC) */}
        <div
          className="relative h-12 bg-gradient-to-b from-white via-[#F6F8FC] to-surface"
          aria-hidden="true"
        >
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent" />
        </div>

        {/* Mengapa Lumina Gate: 3 Kartu Pilar Interaktif dengan Micro-UI */}
        <WhyLuminaSection summary={summary} />

        {/* Atmospheric Bridge: Terang (#FAFAFC) -> Gelap (#0F1115) */}
        <div
          className="relative h-24 sm:h-28 overflow-hidden"
          style={{
            background:
              'linear-gradient(180deg, #FAFAFC 0%, #E2E8F0 28%, #334155 64%, #0F1115 100%)',
          }}
          aria-hidden="true"
        >
          <div
            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[70%] max-w-3xl h-px"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(37,99,235,0.65) 35%, rgba(134,242,228,0.8) 50%, rgba(37,99,235,0.65) 65%, transparent 100%)',
            }}
          />
        </div>

        {/* Cara Kerja: Redesign 2 Kolom (Vertical Stepper + Live Preview Stage) */}
        <HowItWorksSection summary={summary} isAuthenticated={Boolean(user)} />

        {/* Atmospheric Bridge: Gelap (#0F1115) -> Terang (#FAFAFC) */}
        <div
          className="relative h-24 sm:h-28 overflow-hidden"
          style={{
            background:
              'linear-gradient(180deg, #0F1115 0%, #1E293B 34%, #CBD5E1 72%, #FAFAFC 100%)',
          }}
          aria-hidden="true"
        >
          <div
            className="absolute top-0 left-1/2 -translate-x-1/2 w-[70%] max-w-3xl h-px"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(134,242,228,0.55) 45%, rgba(37,99,235,0.6) 60%, transparent 100%)',
            }}
          />
        </div>

        {/* Fitur Inti */}
        <section id="fitur-bento" className="max-w-6xl mx-auto px-4 sm:px-page-margin py-14 flex flex-col gap-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Halaman Inti</span>
              <h2 className="font-headline text-headline-lg text-on-surface mt-1">
                Semua kendali operasional,
                <br />
                <span className="text-outline">tanpa kerumitan berlebihan.</span>
              </h2>
            </div>
            <Link
              to="/login"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-obsidian text-on-obsidian font-label text-label-lg hover:bg-primary transition-colors"
            >
              <span>Masuk &amp; Uji Skenario</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <Link
              to={user ? '/intent-studio' : '/login'}
              className="md:col-span-7 bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md p-6 flex flex-col justify-between gap-4 transition-colors"
            >
              <div>
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Intent Studio</span>
                <h3 className="font-headline text-headline-md text-on-surface mt-1">
                  Aturan Bahasa Alami + Pratinjau JSON
                </h3>
                <p className="font-body text-body-md text-on-surface-variant mt-1">
                  Kompilasi instruksi pemilik toko, deteksi konflik nominal maupun consent UU PDP, lalu kunci versi kebijakan.
                </p>
              </div>
              <div className="p-3.5 rounded bg-surface-container-low font-mono text-mono-sm text-on-surface break-words">
                max_po_tier2_idr: {summary?.maxPoTier2Idr ?? 5000000} · require_promo_consent:{' '}
                {String(summary?.requirePromoConsent ?? true)}
              </div>
            </Link>

            <Link
              to={user ? '/observabilitas' : '/login'}
              className="md:col-span-5 bg-cobalt-bright text-on-cobalt-bright hover:bg-primary rounded-md p-6 flex flex-col justify-between gap-4 transition-colors"
            >
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-white/90">Telemetri Gerbang</span>
              <div className="flex items-baseline gap-2">
                <span className="font-headline text-display-lg tabular-nums">
                  {summary?.gateLatencyP50 ?? 14}
                </span>
                <span className="font-title text-title-lg">ms (p50)</span>
              </div>
              <p className="font-body text-body-sm">
                Distribusi persentase Tier dihitung memakai pembulatan Hamilton agar total selalu tepat 100%.
              </p>
            </Link>

            <Link
              to={user ? '/ledger' : '/login'}
              className="md:col-span-6 bg-obsidian text-on-obsidian border border-obsidian-border hover:border-cobalt-bright rounded-md p-6 flex flex-col justify-between gap-4 transition-colors"
            >
              <div>
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-secondary-container">Scope Ledger</span>
                <h3 className="font-headline text-headline-md text-on-obsidian mt-1">
                  Jejak Audit SHA-256 + HMAC-SHA256
                </h3>
              </div>
              <div className="divide-y divide-obsidian-border font-mono text-mono-sm">
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-on-obsidian-muted">HEAD Terbaru</span>
                  <span className="text-secondary-container">
                    {summary ? shortHash(summary.chainHead) : '-'}
                  </span>
                </div>
                <div className="py-2 flex justify-between items-center gap-2">
                  <span className="text-on-obsidian-muted">Ekspor CSV</span>
                  <span className="px-2 py-0.5 rounded-full bg-tier-1-container text-on-tier-1-container">
                    Anti Formula Injection
                  </span>
                </div>
              </div>
            </Link>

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
          </div>
        </section>
      </main>

      {/* Atmospheric Bridge: Fitur Inti (#FAFAFC) -> Footer (#0F1115) */}
      <div
        className="relative h-20 sm:h-24 overflow-hidden"
        style={{
          background:
            'linear-gradient(180deg, #FAFAFC 0%, #E2E8F0 30%, #334155 68%, #0F1115 100%)',
        }}
        aria-hidden="true"
      >
        <div
          className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[65%] max-w-2xl h-px"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(37,99,235,0.6) 40%, rgba(134,242,228,0.75) 55%, transparent 100%)',
          }}
        />
      </div>

      <SiteFooter />
    </div>
  );
}
