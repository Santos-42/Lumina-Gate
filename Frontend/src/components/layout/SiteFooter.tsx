import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import { shortHash } from '@shared/policy-engine/router';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';
import { SectionBlend } from '@/components/landing/SectionBlend';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

const PLATFORM_LINKS = [
  { to: '/intent-studio', label: 'Intent Studio' },
  { to: '/inbox', label: 'Inbox Tinjauan' },
  { to: '/observabilitas', label: 'Observabilitas' },
  { to: '/ledger', label: 'Scope Ledger' },
  { to: '/consent', label: 'Consent Pelanggan' },
] as const;

interface InfoModalDoc {
  title: string;
  tag: string;
  summary: string;
  points: string[];
}

const INFO_DOCS: Record<string, InfoModalDoc> = {
  'engine-3tier': {
    title: 'Mesin Deterministik 3-Tier',
    tag: 'Arsitektur Inti',
    summary:
      'Setiap usulan aksi dari agen AI melewati evaluasi aturan kode murni sebelum menyentuh transaksi atau kanal pelanggan.',
    points: [
      'Tier 1 (Otomatis): rekap stok internal reversibel dengan opsi Undo deterministik.',
      'Tier 2 (Peninjauan Staf): draf PO hingga batas nominal aktif serta balasan transaksional.',
      'Tier 3 (Khusus Owner): PO melewati ambang agregasi 7 hari pemasok; diverifikasi RBAC server.',
    ],
  },
  'audit-summary': {
    title: 'Kriptografi & Integritas Audit',
    tag: 'Scope Ledger',
    summary:
      'Setiap keputusan tercatat append-only dengan rantai hash SHA-256 dan tanda tangan server HMAC-SHA256.',
    points: [
      'Sesi cookie HttpOnly + SameSite=Lax + RBAC server-side (HTTP 401/403).',
      'Rantai SHA-256 + tanda tangan server HMAC-SHA256 pada Web Crypto API.',
      'Sanitasi Formula Injection ekspor CSV dan pembatasan laju autentikasi berbasis Cloudflare KV.',
    ],
  },
  'uu-pdp': {
    title: 'Masking PII & Prinsip UU PDP',
    tag: 'Pelindungan Data Pribadi',
    summary:
      'Identitas mentah pelanggan tidak pernah dikirim ke model bahasa eksternal dan opt-out berlaku seketika.',
    points: [
      'Persetujuan eksplisit per tujuan: izin promosi dipisahkan dari komunikasi transaksional.',
      'Hak pencabutan instan (opt-out): status berhenti langsung memblokir draf promosi di Consent Gate.',
      'Identitas pelanggan dipetakan ke kode anonim (#PLG-XXXX) sebelum pra-pemrosesan.',
    ],
  },
};

export function SiteFooter() {
  const { user, runtimeMode, summary } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const [copied, setCopied] = useState(false);
  const [activeDocKey, setActiveDocKey] = useState<string | null>(null);

  const chainHeadShort = summary?.chainHeadShort ?? '';
  const isFrozen = summary?.operationalStatus ? summary.operationalStatus !== 'operasional' : false;
  const currentYear = new Date().getFullYear();
  const storeName = user?.storeName ?? summary?.storeName ?? 'Toko Sumber Pangan Jaya';
  const activeDoc = activeDocKey ? INFO_DOCS[activeDocKey] ?? null : null;

  async function handleCopyHead() {
    if (!chainHeadShort) return;
    try {
      await navigator.clipboard.writeText(chainHeadShort);
      setCopied(true);
      showToast('Hash Chain Head disalin ke papan klip.', 'info');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Tidak dapat menyalin hash di konteks browser ini.', 'warn');
    }
  }

  function handlePlatformNavigate(targetPath: string) {
    if (user) {
      navigate(targetPath);
      return;
    }
    navigate(`/login?preset=owner&next=${encodeURIComponent(targetPath)}`);
  }

  function handleScrollTop() {
    const evt = new CustomEvent('lumina:scroll-top', { cancelable: true });
    window.dispatchEvent(evt);
    if (!evt.defaultPrevented) {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  }

  return (
    <>
      <SectionBlend direction="light-to-dark" toColor="#0B0E14" />
      <footer id="site-footer" className="relative w-full bg-[#0B0E14] text-[#F8FAFC]">
        <div className="relative overflow-hidden w-full">
          <div
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[60%] max-w-2xl h-px bg-gradient-to-r from-transparent via-[#3B82F6]/50 to-transparent"
            aria-hidden="true"
          />

          <div className="max-w-7xl mx-auto px-4 sm:px-page-margin pt-8 lg:pt-10 pb-6 flex flex-col">
            {/* Grid Asimetris 12-Kolom Padat Bernilai */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Kolom 1 (5 kolom): Brand + Deskripsi 2 Baris + Live Chain Head Pill */}
              <div className="sm:col-span-2 lg:col-span-5 flex flex-col gap-3.5">
                <Link to="/" className="inline-flex items-center w-fit hover:opacity-90 transition-opacity">
                  <LuminaGateWordmark variant="dark" size="md" />
                </Link>
                <p className="font-body text-body-sm text-[#94A3B8] leading-relaxed max-w-md">
                  Gerbang pengawasan deterministik 3-Tier untuk kolaborasi manusia dan agen AI UMKM, dilengkapi Consent Gate UU PDP dan jejak audit SHA-256.
                </p>

                <div className="inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-[#111622] border border-white/[0.10] w-fit max-w-full">
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium ${
                      summary?.chainValid === false ? 'text-[#FCA5A5]' : 'text-[#34D399]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>SHA-256 + HMAC · {summary?.chainValid === false ? 'Cek' : 'Utuh'}</span>
                  </span>
                  <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
                  <code className="font-mono text-[11px] text-[#60A5FA] truncate tabular-nums">
                    {chainHeadShort ? shortHash(chainHeadShort) : 'Memuat...'}
                  </code>
                  {chainHeadShort ? (
                    <button
                      type="button"
                      onClick={() => void handleCopyHead()}
                      aria-label="Salin hash chain head"
                      className="p-1 rounded-md border border-white/10 text-[#94A3B8] hover:text-white hover:border-[#3B82F6]/60 transition-colors duration-state-change shrink-0"
                    >
                      {copied ? (
                        <Check className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Kolom 2 (3 kolom): PLATFORM (5 tautan aktif) */}
              <div className="lg:col-span-3 flex flex-col gap-2.5">
                <h3 className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#94A3B8]">
                  Platform
                </h3>
                <ul className="flex flex-col gap-2 font-body text-body-sm">
                  {PLATFORM_LINKS.map((item) => (
                    <li key={item.to}>
                      <button
                        type="button"
                        onClick={() => handlePlatformNavigate(item.to)}
                        className="group inline-flex items-center gap-1.5 text-left text-[#F8FAFC]/90 hover:text-[#60A5FA] transition-colors"
                      >
                        <span>{item.label}</span>
                        <ArrowRight
                          className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all duration-150"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Kolom 3 (2 kolom): TATA KELOLA */}
              <div className="lg:col-span-2 flex flex-col gap-2.5">
                <h3 className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#94A3B8]">
                  Tata Kelola
                </h3>
                <ul className="flex flex-col gap-2 font-body text-body-sm">
                  <li>
                    <a
                      href="/#alur-kerja"
                      className="text-[#F8FAFC]/90 hover:text-[#60A5FA] transition-colors"
                    >
                      Cara Kerja
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setActiveDocKey('engine-3tier')}
                      className="text-left text-[#F8FAFC]/90 hover:text-[#60A5FA] transition-colors"
                    >
                      3-Tier Gate
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setActiveDocKey('uu-pdp')}
                      className="text-left text-[#F8FAFC]/90 hover:text-[#60A5FA] transition-colors"
                    >
                      Masking UU PDP
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setActiveDocKey('audit-summary')}
                      className="text-left text-[#F8FAFC]/90 hover:text-[#60A5FA] transition-colors"
                    >
                      Kriptografi
                    </button>
                  </li>
                </ul>
              </div>

              {/* Kolom 4 (2 kolom): AKSES */}
              <div className="lg:col-span-2 flex flex-col gap-2.5">
                <h3 className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#94A3B8]">
                  Akses
                </h3>
                <ul className="flex flex-col gap-2 font-body text-body-sm">
                  <li>
                    <Link
                      to="/login"
                      className="text-[#F8FAFC]/90 hover:text-[#60A5FA] transition-colors"
                    >
                      Masuk Workspace
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/register"
                      className="text-[#F8FAFC]/90 hover:text-[#60A5FA] transition-colors"
                    >
                      Daftar Toko
                    </Link>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={handleScrollTop}
                  className="mt-1 min-h-[44px] sm:min-h-[36px] w-fit inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#3B82F6]/45 bg-[#111622] text-[#F8FAFC] hover:border-[#60A5FA] hover:text-[#60A5FA] font-label text-label-sm transition-colors duration-state-change"
                >
                  <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Kembali ke Atas</span>
                </button>
              </div>
            </div>

            {/* Bottom Strip Ringkas */}
            <div className="mt-7 pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 font-body text-body-sm text-[#94A3B8]">
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                <span className="text-[#F8FAFC] tabular-nums">© {currentYear} Lumina Gate</span>
                <span>{storeName}</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#F8FAFC]/85">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isFrozen ? 'bg-[#DC2626]' : 'bg-[#34D399]'}`}
                    aria-hidden="true"
                  />
                  {runtimeMode === 'cloudflare-d1' ? 'Cloudflare D1 Edge' : 'Cloudflare D1 Lokal'}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span>Asia/Jakarta</span>
                <button
                  type="button"
                  onClick={() => setActiveDocKey('audit-summary')}
                  aria-label="Pembaruan produk Lumina Gate di X"
                  className="w-8 h-8 rounded-full border border-white/10 bg-white/[0.03] text-[#94A3B8] hover:text-white hover:border-[#3B82F6]/60 inline-flex items-center justify-center transition-colors font-title text-xs font-semibold"
                >
                  <span aria-hidden="true">𝕏</span>
                </button>
                <a
                  href="mailto:halo@luminagate.id"
                  aria-label="Kirim email ke tim Lumina Gate"
                  className="w-8 h-8 rounded-full border border-white/10 bg-white/[0.03] text-[#94A3B8] hover:text-white hover:border-[#3B82F6]/60 inline-flex items-center justify-center transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Detail Teknis & Kepatuhan */}
        <AnimatePresence>
          {activeDoc ? (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="footer-doc-title"
              data-lenis-prevent
              data-lenis-overlay-lock="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setActiveDocKey(null);
              }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0E14]/75 backdrop-blur-xs"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                transition={{ duration: 0.12, ease: [0.23, 1, 0.32, 1] }}
                className="w-full max-w-lg rounded-xl bg-white text-[#0F172A] border border-slate-200 p-6 shadow-2xl flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-[#1D4ED8]">
                      {activeDoc.tag}
                    </span>
                    <h3 id="footer-doc-title" className="font-headline text-title-lg text-[#0F172A] mt-1">
                      {activeDoc.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveDocKey(null)}
                    aria-label="Tutup dialog"
                    className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="font-body text-body-sm text-slate-600 leading-relaxed">
                  {activeDoc.summary}
                </p>
                <ul className="flex flex-col gap-2 bg-[#F8FAFC] border border-slate-200 rounded-lg p-4">
                  {activeDoc.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2 font-body text-body-sm text-[#0F172A]">
                      <ShieldCheck className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveDocKey(null)}
                    className="min-h-[44px] sm:min-h-[40px] px-5 py-1.5 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] font-label text-label-sm transition-colors duration-state-change"
                  >
                    Mengerti
                  </button>
                </div>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </footer>
    </>
  );
}
