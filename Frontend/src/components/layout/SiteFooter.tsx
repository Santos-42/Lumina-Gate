import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Copy,
  Github,
  Linkedin,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { shortHash } from '@shared/policy-engine/router';
import type { UserRole } from '@shared/policy-engine/types';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';
import { SectionBlend } from '@/components/landing/SectionBlend';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/lib/api';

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
      'Setiap usulan aksi dari agen AI melewati evaluasi aturan kode murni sebelum dapat menyentuh sistem transaksi atau kanal pelanggan.',
    points: [
      'Tier 1 (Otomatis): rekap stok internal reversibel dengan opsi Undo deterministik.',
      'Tier 2 (Peninjauan Staf): draf PO hingga batas nominal aktif serta balasan transaksional.',
      'Tier 3 (Khusus Owner): PO melewati ambang agregasi 7 hari pemasok; diverifikasi RBAC server.',
    ],
  },
  'api-v1': {
    title: 'Spesifikasi REST API v1',
    tag: 'Cloudflare Pages Functions',
    summary:
      'Seluruh operasi Lumina Gate berjalan lewat endpoint REST terstruktur dengan sesi cookie HttpOnly dan catch-all JSON 404.',
    points: [
      'Autentikasi: POST /api/v1/auth/login, /register, /oauth, /logout, GET /session.',
      'Tata Kelola: /intents/compile, /intents/activate, /inbox/:id/qty, /approve, /reject, /simulate.',
      'Audit & Privasi: /consents/revoke, /renew, /ledger, /ledger/verify, /ledger/export, /telemetry.',
    ],
  },
  'audit-summary': {
    title: 'Ringkasan Audit Keamanan',
    tag: 'Verifikasi Internal',
    summary:
      'Seluruh temuan keamanan kritis dan integritas telah ditutup dan diuji otomatis menggunakan Vitest.',
    points: [
      'Sesi cookie HttpOnly + SameSite=Lax + RBAC server-side (HTTP 401/403).',
      'Rantai SHA-256 + tanda tangan server HMAC-SHA256 pada Web Crypto API.',
      'Sanitasi Formula Injection ekspor CSV dan pembatasan laju autentikasi berbasis Cloudflare KV.',
    ],
  },
  'cf-edge': {
    title: 'Arsitektur Cloudflare Edge',
    tag: 'Infrastruktur Produksi',
    summary:
      'Berjalan dengan latensi rendah di jaringan edge Cloudflare sekaligus tetap mulus saat dijalankan secara lokal.',
    points: [
      'Cloudflare Pages menayangkan bundel statis Vite dengan cache immutable dan CSP ketat.',
      'Cloudflare D1 (SQLite) menyimpan tabel operasional serta trigger append-only Scope Ledger.',
      'Cloudflare KV menangani rate-limit autentikasi dan percepatan baca sesi.',
    ],
  },
  'uu-pdp': {
    title: 'Prinsip UU PDP No. 27/2022',
    tag: 'Kepatuhan Data Pribadi',
    summary:
      'Lumina Gate menerapkan dukungan kontrol teknis agar operasional pemasaran dan layanan pelanggan selaras prinsip pelindungan data pribadi.',
    points: [
      'Persetujuan eksplisit per tujuan: izin promosi dipisahkan dari komunikasi transaksional.',
      'Hak pencabutan instan (opt-out): status berhenti langsung memblokir draf promosi di Consent Gate.',
      'Catatan: platform ini adalah alat bantu kontrol teknis, bukan nasihat atau sertifikasi hukum otomatis.',
    ],
  },
  'iso-42001': {
    title: 'Kontrol Teknis ISO/IEC 42001',
    tag: 'Tata Kelola AI',
    summary:
      'Struktur pengawasan dan pencatatan Lumina Gate mendukung praktik manajemen sistem AI yang dapat diaudit.',
    points: [
      'Penguncian tujuan tertulis (Intent Studio) dengan riwayat versi dan validasi konflik.',
      'Mekanisme pengawasan manusia 3-Tier serta tombol Kill Switch dan Auto-Pause otomatis.',
      'Jejak audit append-only yang memisahkan draf agen, edit Staf, dan putusan Owner.',
    ],
  },
  'privacy-pii': {
    title: 'Kebijakan Privasi & Masking PII',
    tag: 'Pelindungan Privasi',
    summary:
      'Data pribadi mentah pelanggan tidak pernah dikirim ke model bahasa eksternal selama proses analisis maupun penyusunan draf.',
    points: [
      'Identitas pelanggan dipetakan ke kode anonim (#PLG-XXXX) sebelum pra-pemrosesan.',
      'Entri Scope Ledger dan peristiwa registrasi/OAuth tidak menyimpan email atau nama asli di diff audit.',
      'Kata sandi disimpan sebagai hash PBKDF2-SHA256 100.000 iterasi dengan salt unik.',
    ],
  },
  terms: {
    title: 'Ketentuan Layanan Ruang Kerja',
    tag: 'Penggunaan Platform',
    summary:
      'Ketentuan penggunaan ruang kerja Lumina Gate untuk pemilik usaha dan staf operasional UMKM.',
    points: [
      'Setiap keputusan Tier 3 dan pengaktifan versi kebijakan menjadi tanggung jawab akun Owner.',
      'Staf operasional wajib meninjau draf pesan serta mematuhi hasil blokir Consent Gate.',
      'Bukti audit CSV/JSON yang diekspor tetap wajib dijaga kerahasiaannya oleh pengelola toko.',
    ],
  },
};

export function SiteFooter() {
  const { user, runtimeMode, summary, loginDemo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [copied, setCopied] = useState(false);
  const [digestEmail, setDigestEmail] = useState('');
  const [activeDocKey, setActiveDocKey] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState<'none' | UserRole>('none');
  const [navBusyPath, setNavBusyPath] = useState<string | null>(null);

  const chainHeadShort = summary?.chainHeadShort ?? '';
  const isFrozen = summary?.operationalStatus ? summary.operationalStatus !== 'operasional' : false;
  const currentYear = new Date().getFullYear();
  const storeName = user?.storeName ?? summary?.storeName ?? 'Toko Sumber Pangan Jaya';
  const activeDoc = activeDocKey ? INFO_DOCS[activeDocKey] ?? null : null;

  async function handleCopyHead() {
    // Sprint 3: head penuh tidak dikirim ke client publik; salin singkatan saja.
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

  function handleDigestSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = digestEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      showToast('Masukkan alamat email yang valid untuk berlangganan ringkasan rilis.', 'warn');
      return;
    }
    setDigestEmail('');
    showToast(`Terima kasih! Ringkasan rilis & audit akan dikirim ke ${cleaned}.`, 'ok');
  }

  async function handleQuickSwitch(role: UserRole) {
    setDemoBusy(role);
    try {
      await loginDemo(role);
      showToast(`Masuk cepat sebagai ${role}.`, 'ok');
      navigate(role === 'Staf' ? '/inbox' : '/intent-studio');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal masuk mode demo.', 'error');
    } finally {
      setDemoBusy('none');
    }
  }

  async function handlePlatformNavigate(targetPath: string) {
    if (user) {
      navigate(targetPath);
      return;
    }
    setNavBusyPath(targetPath);
    try {
      await loginDemo('Owner');
      showToast('Masuk demo Owner otomatis untuk membuka ruang kerja.', 'ok');
      navigate(targetPath);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        showToast('Masuk cepat nonaktif di mode ini. Silakan masuk terlebih dahulu.', 'info');
      } else {
        showToast(
          err instanceof Error ? err.message : 'Silakan masuk terlebih dahulu untuk membuka halaman ini.',
          'info'
        );
      }
      navigate(`/login?next=${encodeURIComponent(targetPath)}`);
    } finally {
      setNavBusyPath(null);
    }
  }

  return (
    <>
      <SectionBlend direction="light-to-dark" toColor="#0B0D12" />
      <footer id="site-footer" className="relative w-full bg-[#0B0D12] text-on-obsidian">
        <div className="relative overflow-hidden w-full">
          {/* Satu aksen garis cahaya halus 1px terpusat di tepi puncak atas */}
          <div
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[56%] max-w-xl h-px bg-gradient-to-r from-transparent via-[#86F2E4]/55 to-transparent"
            aria-hidden="true"
          />

        <div className="max-w-7xl mx-auto px-5 sm:px-page-margin pt-12 sm:pt-14 pb-8 flex flex-col">
          {/* Band 1: Integrated Top Band (menyatu langsung pada permukaan #0B0D12) */}
          <div className="pb-10 border-b border-white/[0.07] flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="flex flex-col gap-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.09] w-fit">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isFrozen ? 'bg-tier-3' : 'bg-secondary-container'}`}
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px] text-slate-200 tabular-nums">
                  {isFrozen ? 'Mode Beku Aktif' : 'Operasional'} · {summary?.gateLatencyP50 ?? 14} ms p50 · 0 PII
                </span>
              </div>
              <h2 className="font-headline text-headline-md sm:text-headline-lg text-white tracking-[-0.02em] text-balance">
                Siap menjaga setiap keputusan agen AI di toko Anda?
              </h2>
              <p className="font-body text-body-sm text-slate-400">
                Uji alur pengawasan 3-Tier secara langsung atau daftarkan ruang kerja UMKM Anda dalam hitungan detik.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/login"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#0B0D12] hover:bg-secondary-container font-label text-label-md transition-colors"
              >
                <span>Coba Demo Interaktif</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/register"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-white/20 bg-white/[0.03] text-white hover:bg-white/[0.09] font-label text-label-md transition-colors"
              >
                <span>Daftar Akun Toko</span>
              </Link>
            </div>
          </div>

          {/* Band 2: Direktori Utama 12 Kolom dengan Vertical Lumina Light-Slit Divider */}
          <div className="relative grid grid-cols-1 lg:grid-cols-12">
            {/* Kolom Brand (4 kolom) */}
            <div className="lg:col-span-4 py-10 lg:pr-10 flex flex-col gap-4">
              <Link to="/" className="inline-flex items-center w-fit hover:opacity-90 transition-opacity">
                <LuminaGateWordmark variant="dark" size="lg" />
              </Link>
              <p className="font-body text-body-sm text-slate-400 leading-relaxed max-w-sm">
                Lumina menghadirkan transparansi alasan di balik usulan agen AI; Gate menegakkan gerbang validasi deterministik 3-Tier sebelum setiap eksekusi menyentuh bisnis Anda.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] font-mono text-[11px] text-slate-200">
                  <span className={`w-1.5 h-1.5 rounded-full ${isFrozen ? 'bg-tier-3' : 'bg-secondary-container'}`} aria-hidden="true" />
                  {runtimeMode === 'cloudflare-d1' ? 'Cloudflare D1 Edge' : 'Mode Lokal Edge'}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08] font-mono text-[11px] text-slate-300">
                  {summary?.modelName ?? 'Muse Ember 1.1'}
                </span>
              </div>

              {/* Form Ringkasan Rilis & Audit */}
              <form onSubmit={handleDigestSubmit} className="flex flex-col gap-2 pt-1 max-w-sm" noValidate>
                <label htmlFor="footer-digest-email" className="font-label text-label-sm text-slate-200">
                  Ringkasan Rilis &amp; Audit
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="footer-digest-email"
                    type="email"
                    value={digestEmail}
                    onChange={(e) => setDigestEmail(e.target.value)}
                    placeholder="email@toko.id"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-full border border-white/[0.1] bg-[#11141C] text-white placeholder:text-slate-500 font-body text-body-sm focus:border-secondary-container focus:ring-0"
                  />
                  <button
                    type="submit"
                    aria-label="Kirim pendaftaran ringkasan rilis"
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-cobalt-bright text-white hover:bg-primary font-label text-label-sm transition-colors shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kirim</span>
                  </button>
                </div>
              </form>

              {/* Tautan Ikon */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveDocKey('cf-edge')}
                  aria-label="Repositori dan arsitektur GitHub"
                  className="w-9 h-9 rounded-full border border-white/[0.09] bg-white/[0.03] text-slate-300 hover:text-white hover:border-white/25 flex items-center justify-center transition-colors"
                >
                  <Github className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDocKey('audit-summary')}
                  aria-label="Profil LinkedIn Lumina Gate"
                  className="w-9 h-9 rounded-full border border-white/[0.09] bg-white/[0.03] text-slate-300 hover:text-white hover:border-white/25 flex items-center justify-center transition-colors"
                >
                  <Linkedin className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDocKey('api-v1')}
                  aria-label="Pembaruan produk di X"
                  className="w-9 h-9 rounded-full border border-white/[0.09] bg-white/[0.03] text-slate-300 hover:text-white hover:border-white/25 flex items-center justify-center transition-colors font-title text-sm font-semibold"
                >
                  𝕏
                </button>
                <a
                  href="mailto:halo@luminagate.id"
                  aria-label="Kirim email ke tim Lumina Gate"
                  className="w-9 h-9 rounded-full border border-white/[0.09] bg-white/[0.03] text-slate-300 hover:text-white hover:border-white/25 flex items-center justify-center transition-colors"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Kolom Navigasi & Integritas (8 kolom) dengan Light-Slit vertikal */}
            <div className="lg:col-span-8 py-10 lg:pl-10 relative border-t border-white/[0.07] lg:border-t-0">
              {/* Vertical Lumina Light-Slit Divider */}
              <span
                className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 w-px bg-white/[0.07]"
                aria-hidden="true"
              >
                <span className="absolute top-0 inset-x-0 h-16 bg-gradient-to-b from-[#86F2E4]/75 via-[#2563EB]/45 to-transparent" />
              </span>
              {/* Penanda registrasi mikro (+) di simpul garis struktural */}
              <span
                className="hidden lg:block pointer-events-none select-none absolute -top-[5px] -left-[3px] font-mono text-[9px] leading-none text-white/20"
                aria-hidden="true"
              >
                +
              </span>
              <span
                className="hidden lg:block pointer-events-none select-none absolute -bottom-[5px] -left-[3px] font-mono text-[9px] leading-none text-white/20"
                aria-hidden="true"
              >
                +
              </span>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(215px,1.25fr)] gap-8 lg:gap-6">
                {/* Platform */}
                <div className="flex flex-col gap-3">
                  <h3 className="uppercase tracking-[0.12em] text-[11px] font-semibold text-slate-400">
                    Platform
                  </h3>
                  <ul className="flex flex-col gap-2.5 font-body text-body-sm">
                    {PLATFORM_LINKS.map((item) => (
                      <li key={item.to}>
                        <button
                          type="button"
                          disabled={navBusyPath !== null || demoBusy !== 'none'}
                          onClick={() => void handlePlatformNavigate(item.to)}
                          className="inline-flex items-center gap-1.5 text-left text-slate-200 hover:text-secondary-container transition-colors"
                        >
                          <span>{item.label}</span>
                          {navBusyPath === item.to ? (
                            <Loader2 className="w-3 h-3 animate-spin text-secondary-container" aria-hidden="true" />
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Arsitektur */}
                <div className="flex flex-col gap-3">
                  <h3 className="uppercase tracking-[0.12em] text-[11px] font-semibold text-slate-400">
                    Arsitektur
                  </h3>
                  <ul className="flex flex-col gap-2.5 font-body text-body-sm">
                    <li>
                      <a href="/#alur-kerja" className="text-slate-200 hover:text-secondary-container transition-colors">
                        Cara Kerja 4 Tahap
                      </a>
                    </li>
                    <li>
                      <button type="button" onClick={() => setActiveDocKey('engine-3tier')} className="text-left text-slate-200 hover:text-secondary-container transition-colors">
                        Mesin Deterministik 3-Tier
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setActiveDocKey('api-v1')} className="text-left text-slate-200 hover:text-secondary-container transition-colors">
                        Spesifikasi API v1
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setActiveDocKey('audit-summary')} className="text-left text-slate-200 hover:text-secondary-container transition-colors">
                        Ringkasan Audit Keamanan
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setActiveDocKey('cf-edge')} className="text-left text-slate-200 hover:text-secondary-container transition-colors">
                        Arsitektur Cloudflare Edge
                      </button>
                    </li>
                  </ul>
                </div>

                {/* Kepatuhan & Legal */}
                <div className="flex flex-col gap-3">
                  <h3 className="uppercase tracking-[0.12em] text-[11px] font-semibold text-slate-400">
                    Kepatuhan &amp; Legal
                  </h3>
                  <ul className="flex flex-col gap-2.5 font-body text-body-sm">
                    <li>
                      <button type="button" onClick={() => setActiveDocKey('uu-pdp')} className="text-left text-slate-200 hover:text-secondary-container transition-colors">
                        Prinsip UU PDP No. 27/2022
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setActiveDocKey('iso-42001')} className="text-left text-slate-200 hover:text-secondary-container transition-colors">
                        Kontrol ISO/IEC 42001
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setActiveDocKey('privacy-pii')} className="text-left text-slate-200 hover:text-secondary-container transition-colors">
                        Privasi &amp; Masking PII
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setActiveDocKey('terms')} className="text-left text-slate-200 hover:text-secondary-container transition-colors">
                        Ketentuan Layanan
                      </button>
                    </li>
                  </ul>
                </div>

                {/* Integritas & Akses */}
                <div className="flex flex-col gap-3">
                  <h3 className="uppercase tracking-[0.12em] text-[11px] font-semibold text-slate-400">
                    Integritas &amp; Akses
                  </h3>
                  <div className="p-3 rounded-xl bg-[#11141C] border border-white/[0.08] flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-slate-400">CHAIN HEAD</span>
                      <span className={`inline-flex items-center gap-1 font-mono text-[10px] ${summary?.chainValid === false ? 'text-error-container' : 'text-secondary-container'}`}>
                        <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                        {summary?.chainValid === false ? 'CEK' : 'UTUH'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <code className="font-mono text-[11px] text-white truncate">
                        {chainHeadShort ? shortHash(chainHeadShort) : 'Memuat...'}
                      </code>
                      {chainHeadShort ? (
                        <button
                          type="button"
                          onClick={() => void handleCopyHead()}
                          aria-label="Salin hash chain head"
                          className="p-1 rounded border border-white/[0.1] text-slate-300 hover:text-white hover:border-white/25 transition-colors shrink-0"
                        >
                          {copied ? <Check className="w-3 h-3 text-secondary-container" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={navBusyPath !== null || demoBusy !== 'none'}
                    onClick={() => void handlePlatformNavigate('/ledger')}
                    className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] text-white hover:border-cobalt-bright font-label text-label-sm whitespace-nowrap transition-colors"
                  >
                    {navBusyPath === '/ledger' ? (
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : null}
                    <span>Verifikasi Ledger</span>
                  </button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={demoBusy !== 'none' || navBusyPath !== null}
                      onClick={() => void handleQuickSwitch('Owner')}
                      className="min-h-[34px] inline-flex items-center justify-center px-2.5 py-1.5 rounded-full bg-cobalt-bright text-white hover:bg-primary font-label text-[11px] whitespace-nowrap transition-colors"
                    >
                      {demoBusy === 'Owner' ? '...' : 'Masuk Owner'}
                    </button>
                    <button
                      type="button"
                      disabled={demoBusy !== 'none' || navBusyPath !== null}
                      onClick={() => void handleQuickSwitch('Staf')}
                      className="min-h-[34px] inline-flex items-center justify-center px-2.5 py-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] text-slate-200 hover:text-white font-label text-[11px] whitespace-nowrap transition-colors"
                    >
                      {demoBusy === 'Staf' ? '...' : 'Masuk Staf'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Band 3: Bottom Metadata Bar bersih tanpa watermark */}
          <div className="pt-6 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3 font-body text-body-sm text-slate-400">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-slate-200">© {currentYear} Lumina Gate</span>
              <span>Workspace: {storeName}</span>
              <span className="font-mono text-[11px]">Kebijakan: {summary?.activeVersion ?? 'v3'}</span>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px]">
              <span>Asia/Jakarta</span>
              <span className="text-slate-200">Server: {summary?.serverTimeWib ?? '-'}</span>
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
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveDocKey(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian/75 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
              className="w-full max-w-lg rounded-2xl bg-surface-container-lowest text-on-surface border border-outline-variant p-6 shadow-2xl flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
                    {activeDoc.tag}
                  </span>
                  <h3 id="footer-doc-title" className="font-headline text-title-lg text-on-surface mt-1">
                    {activeDoc.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDocKey(null)}
                  aria-label="Tutup dialog"
                  className="p-1.5 rounded-full text-on-surface-variant hover:bg-surface-container-low"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
                {activeDoc.summary}
              </p>
              <ul className="flex flex-col gap-2 bg-surface-container-low rounded-xl p-4">
                {activeDoc.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2 font-body text-body-sm text-on-surface">
                    <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveDocKey(null)}
                  className="min-h-[38px] px-5 py-1.5 rounded-full bg-obsidian text-white hover:bg-primary font-label text-label-sm transition-colors"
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
