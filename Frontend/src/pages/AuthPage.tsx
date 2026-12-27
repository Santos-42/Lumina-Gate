import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Pause,
  Play,
  User,
} from 'lucide-react';
import { resolveSafeNextPath, shortHash } from '@shared/policy-engine/router';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';
import {
  GitHubLogoSvg,
  GoogleLogoSvg,
  MicrosoftLogoSvg,
} from '@/components/auth/OAuthModal';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { InlineFeedback, type InlineFeedbackState } from '@/components/ui/InlineFeedback';
import { MagneticButton } from '@/components/ui/MagneticButton';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useLenisScroll } from '@/hooks/useLenisScroll';
import { EASE_EDITORIAL, SPRING_SLIDER } from '@/lib/motion';

const REMEMBER_EMAIL_KEY = 'lumina_gate_remember_email';

const DEMO_PRESETS = {
  owner: {
    email: 'owner@sumberpangan.id',
    password: 'OwnerDemo#Pass',
    label: 'Owner',
  },
  staf: {
    email: 'staf@sumberpangan.id',
    password: 'StafDemo#Pass',
    label: 'Staf',
  },
} as const;

function computePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
} {
  if (!password) return { score: 0, label: 'Min. 8 karakter', barClass: 'bg-outline-variant' };
  let points = 0;
  if (password.length >= 8) points += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) points += 1;

  if (points <= 1) return { score: 1, label: 'Lemah', barClass: 'bg-tier-3' };
  if (points === 2) return { score: 2, label: 'Cukup', barClass: 'bg-tier-2' };
  if (points === 3) return { score: 3, label: 'Kuat', barClass: 'bg-cobalt-bright' };
  return { score: 4, label: 'Sangat Kuat', barClass: 'bg-tier-1' };
}

export default function AuthPage() {
  useLenisScroll(true);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { loginWithCredentials, registerAccount, runtimeMode, summary } = useAuth();
  const { showToast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const loginSubmitRef = useRef<HTMLButtonElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [reducedMotionPlaying, setReducedMotionPlaying] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const [mode, setMode] = useState<'login' | 'register'>(
    pathname === '/register' ? 'register' : 'login'
  );

  // Form Masuk
  const [loginEmail, setLoginEmail] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBER_EMAIL_KEY) || 'owner@sumberpangan.id';
    } catch {
      return 'owner@sumberpangan.id';
    }
  });
  const [rememberMe, setRememberMe] = useState(true);
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginFeedback, setLoginFeedback] = useState<InlineFeedbackState | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  // Form Daftar
  const [regName, setRegName] = useState('');
  const [regStore, setRegStore] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [regError, setRegError] = useState('');
  const [regFeedback, setRegFeedback] = useState<InlineFeedbackState | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  useEffect(() => {
    setMode(pathname === '/register' ? 'register' : 'login');
  }, [pathname]);

  useEffect(() => {
    const presetParam = new URLSearchParams(search).get('preset')?.toLowerCase();
    if (presetParam === 'owner' || presetParam === 'staf') {
      const target = DEMO_PRESETS[presetParam];
      setMode('login');
      setLoginError('');
      setLoginEmail(target.email);
      setLoginPassword(target.password);
      window.requestAnimationFrame(() => loginSubmitRef.current?.focus());
    }
  }, [search]);

  function switchMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    setLoginError('');
    setLoginFeedback(null);
    setRegError('');
    setRegFeedback(null);
    const targetPath = nextMode === 'register' ? '/register' : '/login';
    if (pathname !== targetPath) {
      navigate(`${targetPath}${search}`, { replace: true });
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    const email = loginEmail.trim();
    if (!email || !email.includes('@')) {
      const msg = 'Masukkan alamat email pengelola yang valid.';
      setLoginError(msg);
      setLoginFeedback({ tone: 'error', title: 'Email tidak valid', message: msg });
      return;
    }
    if (!loginPassword) {
      const msg = 'Kata sandi wajib diisi, atau gunakan tombol Isi Demo Owner/Staf.';
      setLoginError(msg);
      setLoginFeedback({ tone: 'error', title: 'Kata sandi kosong', message: msg });
      return;
    }
    setLoginError('');
    setLoginFeedback(null);
    setLoginBusy(true);
    try {
      const user = await loginWithCredentials(email, loginPassword);
      try {
        if (rememberMe) window.localStorage.setItem(REMEMBER_EMAIL_KEY, email);
        else window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
      } catch {
        // abaikan error penyimpanan lokal
      }
      showToast(`Berhasil masuk sebagai ${user.role}.`, 'ok');
      navigate(resolveSafeNextPath(search, user.role === 'Staf' ? '/inbox' : '/intent-studio'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk ke sistem.';
      setLoginError(msg);
      setLoginFeedback({ tone: 'error', title: 'Autentikasi ditolak', message: msg });
    } finally {
      setLoginBusy(false);
    }
  }

  function applyDemoPreset(preset: 'owner' | 'staf') {
    const target = DEMO_PRESETS[preset];
    setMode('login');
    setLoginError('');
    setRegError('');
    setLoginEmail(target.email);
    setLoginPassword(target.password);
    if (pathname !== '/login') {
      const nextParam = new URLSearchParams(search).get('next');
      const nextQs = nextParam ? `?next=${encodeURIComponent(nextParam)}` : '';
      navigate(`/login${nextQs}`, { replace: true });
    }
    setLoginFeedback({
      tone: 'info',
      title: `Kredensial Demo ${target.label} Siap`,
      message: `${target.email} telah diisi. Tekan Masuk ke Ruang Kerja untuk verifikasi PBKDF2-SHA256 di Cloudflare D1.`,
    });
    window.requestAnimationFrame(() => loginSubmitRef.current?.focus());
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    const name = regName.trim();
    const storeName = regStore.trim();
    const email = regEmail.trim().toLowerCase();

    if (name.length < 2) {
      const msg = 'Nama lengkap pengelola minimal 2 karakter.';
      setRegError(msg);
      setRegFeedback({ tone: 'error', title: 'Periksa nama lengkap', message: msg });
      return;
    }
    if (storeName.length < 2) {
      const msg = 'Nama usaha atau toko UMKM minimal 2 karakter.';
      setRegError(msg);
      setRegFeedback({ tone: 'error', title: 'Periksa nama usaha', message: msg });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      const msg = 'Format alamat email tidak valid.';
      setRegError(msg);
      setRegFeedback({ tone: 'error', title: 'Format email salah', message: msg });
      return;
    }
    if (regPassword.length < 8) {
      const msg = 'Kata sandi wajib minimal 8 karakter.';
      setRegError(msg);
      setRegFeedback({ tone: 'error', title: 'Kata sandi terlalu pendek', message: msg });
      return;
    }
    if (regPassword !== regConfirm) {
      const msg = 'Konfirmasi kata sandi tidak cocok.';
      setRegError(msg);
      setRegFeedback({ tone: 'error', title: 'Konfirmasi tidak cocok', message: msg });
      return;
    }

    setRegError('');
    setRegFeedback(null);
    setRegBusy(true);
    try {
      const user = await registerAccount({
        name,
        storeName,
        email,
        role: 'Staf',
        password: regPassword,
      });
      showToast(`Akun ${user.role} untuk ${user.storeName} berhasil dibuat.`, 'ok');
      navigate(resolveSafeNextPath(search, user.role === 'Staf' ? '/inbox' : '/intent-studio'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Pendaftaran akun gagal.';
      setRegError(msg);
      setRegFeedback({ tone: 'error', title: 'Pendaftaran gagal', message: msg });
    } finally {
      setRegBusy(false);
    }
  }

  const strength = computePasswordStrength(regPassword);
  const isRegister = mode === 'register';

  function renderOAuthButtons() {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3 text-slate-500 text-[11px] font-medium">
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          <span className="whitespace-nowrap">SSO Eksternal (Integrasi Produksi, Segera)</span>
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Integrasi SSO eksternal segera tersedia untuk produksi"
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 opacity-60 cursor-not-allowed font-label text-label-sm"
          >
            <GoogleLogoSvg />
            <span>Google</span>
          </button>
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Integrasi SSO eksternal segera tersedia untuk produksi"
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 opacity-60 cursor-not-allowed font-label text-label-sm"
          >
            <MicrosoftLogoSvg />
            <span>Microsoft</span>
          </button>
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Integrasi SSO eksternal segera tersedia untuk produksi"
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 opacity-60 cursor-not-allowed font-label text-label-sm"
          >
            <GitHubLogoSvg />
            <span>GitHub</span>
          </button>
        </div>
      </div>
    );
  }

  const loginFormContent = (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-col gap-1">
        <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
          Akses Ruang Kerja
        </span>
        <h1 className="font-headline text-2xl sm:text-headline-lg text-on-surface leading-tight">
          Masuk ke Lumina Gate
        </h1>
        <p className="font-body text-body-sm text-on-surface-variant">
          Pantau keputusan agen AI, tinjau antrean Tier 2 &amp; Tier 3, dan verifikasi Scope Ledger.
        </p>
      </div>

      <form onSubmit={(e) => void handleLoginSubmit(e)} className="flex flex-col gap-3.5" noValidate>
        <label className="flex flex-col gap-1 w-full">
          <span className="font-label text-label-md text-on-surface">Email Pengelola</span>
          <div className="relative flex items-center">
            <Mail className="w-4 h-4 absolute left-3 text-on-surface-variant pointer-events-none" aria-hidden="true" />
            <input
              type="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="nama@toko.id"
              inputMode="email"
              autoComplete="email"
              className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
        </label>

        <label className="flex flex-col gap-1 w-full">
          <span className="font-label text-label-md text-on-surface">Kata Sandi</span>
          <div className="relative flex items-center">
            <Lock className="w-4 h-4 absolute left-3 text-on-surface-variant pointer-events-none" aria-hidden="true" />
            <input
              type={showLoginPwd ? 'text' : 'password'}
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              autoComplete="current-password"
              className="w-full pl-10 pr-11 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <button
              type="button"
              onClick={() => setShowLoginPwd((v) => !v)}
              aria-label={showLoginPwd ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              className="absolute right-2.5 p-1 text-on-surface-variant hover:text-on-surface rounded"
            >
              {showLoginPwd ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </label>

        <div className="flex items-center justify-between gap-2 text-body-sm">
          <label className="inline-flex items-center gap-2 text-on-surface-variant select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded border-outline text-primary focus:ring-primary"
            />
            <span>Ingat saya</span>
          </label>
          <button
            type="button"
            onClick={() => setForgotOpen(true)}
            className="font-label text-label-sm text-primary hover:underline"
          >
            Lupa kata sandi?
          </button>
        </div>

        <InlineFeedback
          feedback={
            loginFeedback ??
            (loginError
              ? { tone: 'error', title: 'Gagal masuk', message: loginError }
              : null)
          }
          onDismiss={() => {
            setLoginFeedback(null);
            setLoginError('');
          }}
        />

        <MagneticButton className="w-full">
          <motion.button
            ref={loginSubmitRef}
            whileTap={{ scale: 0.985 }}
            type="submit"
            disabled={loginBusy}
            aria-busy={loginBusy}
            className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#112250] text-[#F5F0E9] hover:bg-[#1B3370] transition-colors font-label text-label-lg"
          >
            {loginBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
            <span>{loginBusy ? 'Memverifikasi kredensial...' : 'Masuk ke Ruang Kerja'}</span>
            {!loginBusy ? <ArrowRight className="w-4 h-4" aria-hidden="true" /> : null}
          </motion.button>
        </MagneticButton>
      </form>

      {/* Kartu Info Kredensial Uji Terverifikasi D1 */}
      <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-3.5 py-2.5 flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-700">
          <span>
            <strong className="text-slate-900">Owner:</strong> owner@sumberpangan.id
          </span>
          <span>
            <strong className="text-slate-900">Staf:</strong> staf@sumberpangan.id
          </span>
        </div>
        <p className="font-body text-[11px] text-slate-500 leading-snug">
          Seluruh login diverifikasi nyata melalui PBKDF2-SHA256 di Cloudflare D1 dengan sesi cookie HttpOnly.
        </p>
      </div>

      {renderOAuthButtons()}
    </div>
  );

  const registerFormContent = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
          Pendaftaran UMKM
        </span>
        <h1 className="font-headline text-2xl sm:text-headline-lg text-on-surface leading-tight">
          Buat Akun Toko
        </h1>
        <p className="font-body text-body-sm text-on-surface-variant">
          Mode Sandbox Toko Sumber Pangan Jaya: akun baru otomatis berstatus <strong>Staf</strong>. Untuk menguji peran <strong>Owner</strong>, gunakan tombol <strong>Isi Demo Owner</strong>.
        </p>
      </div>

      <form onSubmit={(e) => void handleRegisterSubmit(e)} className="flex flex-col gap-2.5" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface">Nama Pengelola</span>
            <div className="relative flex items-center">
              <User className="w-4 h-4 absolute left-3 text-on-surface-variant pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Nama lengkap"
                autoComplete="name"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface">Nama Usaha / Toko</span>
            <div className="relative flex items-center">
              <Building2 className="w-4 h-4 absolute left-3 text-on-surface-variant pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={regStore}
                onChange={(e) => setRegStore(e.target.value)}
                placeholder="Contoh: Toko Maju"
                autoComplete="organization"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="sm:col-span-2 flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface">Email</span>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 absolute left-3 text-on-surface-variant pointer-events-none" aria-hidden="true" />
              <input
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="pemilik@toko.id"
                inputMode="email"
                autoComplete="email"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          </label>

          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface">Peran Awal</span>
            <span
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low font-label text-label-sm text-on-surface-variant inline-flex items-center justify-center min-h-[38px]"
              title="Registrasi publik dikunci ke peran Staf"
            >
              Staf
            </span>
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface">Kata Sandi</span>
            <span className="font-mono text-[11px] text-on-surface-variant">{strength.label}</span>
          </div>
          <div className="relative flex items-center">
            <Lock className="w-4 h-4 absolute left-3 text-on-surface-variant pointer-events-none" aria-hidden="true" />
            <input
              type={showRegPwd ? 'text' : 'password'}
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              autoComplete="new-password"
              className="w-full pl-9 pr-11 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <button
              type="button"
              onClick={() => setShowRegPwd((v) => !v)}
              aria-label={showRegPwd ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              className="absolute right-2.5 p-1 text-on-surface-variant hover:text-on-surface rounded"
            >
              {showRegPwd ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5 pt-0.5" aria-hidden="true">
            {[1, 2, 3, 4].map((lvl) => (
              <div
                key={lvl}
                className={`h-1 rounded-full transition-colors ${
                  strength.score >= lvl ? strength.barClass : 'bg-surface-container'
                }`}
              />
            ))}
          </div>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface">Konfirmasi Kata Sandi</span>
          <input
            type={showRegPwd ? 'text' : 'password'}
            value={regConfirm}
            onChange={(e) => setRegConfirm(e.target.value)}
            placeholder="Ulangi kata sandi"
            autoComplete="new-password"
            className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </label>

        <InlineFeedback
          feedback={
            regFeedback ??
            (regError
              ? { tone: 'error', title: 'Pendaftaran belum berhasil', message: regError }
              : null)
          }
          onDismiss={() => {
            setRegFeedback(null);
            setRegError('');
          }}
        />

        <MagneticButton className="w-full mt-0.5">
          <motion.button
            whileTap={{ scale: 0.985 }}
            type="submit"
            disabled={regBusy}
            aria-busy={regBusy}
            className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#112250] text-[#F5F0E9] hover:bg-[#1B3370] transition-colors font-label text-label-md"
          >
            {regBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
            <span>{regBusy ? 'Membuat akun di D1...' : 'Buat Akun & Masuk'}</span>
            {!regBusy ? <ArrowRight className="w-4 h-4" aria-hidden="true" /> : null}
          </motion.button>
        </MagneticButton>
      </form>

      {renderOAuthButtons()}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Header Auth: Desktop menampilkan pil autofill kanan atas; Mobile ringkas 1 baris */}
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-2.5 lg:py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Link to="/" className="inline-flex items-center hover:opacity-85 transition-opacity">
            <LuminaGateWordmark variant="light" size="md" />
          </Link>
          <Link
            to="/"
            className="hidden lg:inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Beranda</span>
          </Link>
        </div>

        <Link
          to="/"
          className="lg:hidden min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-full border border-slate-200 bg-white font-label text-label-sm text-slate-700"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Beranda</span>
        </Link>

        {/* Pil Autofill Kredensial Demo Desktop (Opsi B: Autentikasi Penuh via D1) */}
        <div
          className="hidden lg:inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white border border-slate-200/90 shadow-sm"
          aria-label="Isi Kredensial Akun Demo"
        >
          <button
            type="button"
            disabled={loginBusy}
            onClick={() => applyDemoPreset('owner')}
            className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-obsidian text-on-obsidian hover:bg-primary font-label text-label-sm transition-colors whitespace-nowrap"
          >
            <span>Isi Akun Demo Owner</span>
          </button>
          <button
            type="button"
            disabled={loginBusy}
            onClick={() => applyDemoPreset('staf')}
            className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-800 hover:bg-slate-200 font-label text-label-sm transition-colors whitespace-nowrap"
          >
            <span>Isi Akun Demo Staf</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-start lg:items-center justify-center px-4 sm:px-page-margin py-3 lg:py-8">
        {isDesktop ? (
          /* === DESKTOP DOUBLE SLIDER (>= lg) === */
          <div className="relative w-full max-w-5xl min-h-[630px] rounded-2xl border border-slate-200/90 bg-white shadow-2xl overflow-hidden">
          <div className="grid grid-cols-2 min-h-[630px]">
            {/* Kiri: Form Masuk (memudar cepat sebelum panel gelap melintas) */}
            <motion.div
              aria-hidden={isRegister}
              inert={isRegister ? true : undefined}
              initial={false}
              animate={isRegister ? { opacity: 0, x: -10 } : { opacity: 1, x: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.01 }
                  : isRegister
                    ? { duration: 0.14, ease: EASE_EDITORIAL }
                    : { duration: 0.28, delay: 0.12, ease: EASE_EDITORIAL }
              }
              className={`p-8 lg:p-10 flex flex-col justify-center ${
                isRegister ? 'pointer-events-none select-none' : 'pointer-events-auto'
              }`}
            >
              {loginFormContent}
            </motion.div>

            {/* Kanan: Form Daftar (memudar cepat sebelum panel gelap melintas) */}
            <motion.div
              aria-hidden={!isRegister}
              inert={!isRegister ? true : undefined}
              initial={false}
              animate={!isRegister ? { opacity: 0, x: 10 } : { opacity: 1, x: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.01 }
                  : !isRegister
                    ? { duration: 0.14, ease: EASE_EDITORIAL }
                    : { duration: 0.28, delay: 0.12, ease: EASE_EDITORIAL }
              }
              className={`p-8 lg:p-10 flex flex-col justify-center ${
                !isRegister ? 'pointer-events-none select-none' : 'pointer-events-auto'
              }`}
            >
              {registerFormContent}
            </motion.div>
          </div>

          {/* Overlay Geser Spring Halus dengan Studio Product Video */}
          <motion.div
            initial={false}
            animate={{ x: isRegister ? '0%' : '100%' }}
            transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_SLIDER}
            className="absolute inset-y-0 left-0 w-1/2 z-20 overflow-hidden bg-[#112250] text-[#F5F0E9] shadow-[0_24px_60px_-24px_rgba(17,34,80,0.5)]"
          >
            <div className="relative h-full w-full overflow-hidden">
              {/* Pencahayaan ambient top-edge sangat halus */}
              <div
                className="pointer-events-none absolute inset-0 z-0"
                style={{
                  background:
                    'radial-gradient(ellipse 65% 40% at 50% 0%, rgba(224,197,143,0.12), transparent 70%)',
                }}
                aria-hidden="true"
              />
              {/* Hairline struktural tepi pertemuan */}
              <div
                className={`pointer-events-none absolute inset-y-0 w-px z-20 bg-gradient-to-b from-[#3C5070]/40 via-[#E0C58F]/55 to-[#3C5070]/40 ${
                  isRegister ? 'right-0' : 'left-0'
                }`}
                aria-hidden="true"
              />
              <div className="relative z-20 h-full p-7 lg:p-8 flex flex-col justify-between gap-4 text-left">
                {/* Atas: Wordmark + Judul Ringkas 1-2 Baris */}
                <div className="flex flex-col gap-3">
                  <div className="w-full flex items-center justify-between gap-2">
                    <LuminaGateWordmark variant="dark" size="md" />
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.08em] px-2.5 py-1 rounded-full bg-[#182C61] border border-[#3C5070]/75 text-[#E0C58F]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#E0C58F]" aria-hidden="true" />
                      {summary?.runtimeMode === 'cloudflare-d1' || runtimeMode === 'cloudflare-d1'
                        ? 'D1 EDGE'
                        : 'LOKAL EDGE'}
                    </span>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.h2
                      key={mode}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
                      className="font-display text-[21px] lg:text-[23px] font-semibold text-[#F5F0E9] leading-[1.22] tracking-[-0.02em] text-balance"
                    >
                      {isRegister
                        ? 'Kembali ke ruang kendali gerbang Anda.'
                        : 'Cara Lumina Gate menjaga setiap aksi agen AI.'}
                    </motion.h2>
                  </AnimatePresence>
                </div>

                {/* Tengah: Studio Product Explainer Video dalam bingkai Royal Deep */}
                <div className="relative w-full my-auto flex items-center justify-center">
                  <div
                    className="relative w-full overflow-hidden rounded-xl bg-[#0C193B] border border-[#3C5070]/60"
                    style={{
                      WebkitMaskImage:
                        'radial-gradient(ellipse 96% 94% at 50% 50%, #000 80%, transparent 100%)',
                      maskImage:
                        'radial-gradient(ellipse 96% 94% at 50% 50%, #000 80%, transparent 100%)',
                    }}
                  >
                    {prefersReducedMotion && !reducedMotionPlaying ? (
                      <img
                        src="/media/lumina-gate-reel-poster.webp"
                        alt="Alur 3 gerbang Lumina Gate: Masking Privasi 0 PII, Pre-Action Gate 14 ms, dan Scope Ledger SHA-256 utuh"
                        width={1200}
                        height={900}
                        className="w-full aspect-[4/3] object-cover block select-none"
                      />
                    ) : (
                      <video
                        ref={videoRef}
                        src="/media/lumina-gate-reel.mp4"
                        poster="/media/lumina-gate-reel-poster.webp"
                        autoPlay
                        loop
                        muted
                        playsInline
                        preload="metadata"
                        controlsList="nodownload noplaybackrate"
                        disablePictureInPicture
                        aria-label="Video alur 3 gerbang Lumina Gate: Masking Privasi 0 PII, Pre-Action Gate 14 ms, dan Scope Ledger SHA-256 utuh"
                        className="w-full aspect-[4/3] object-cover block select-none"
                      />
                    )}
                  </div>
                </div>

                {/* Bawah: 1 Strip Info Singkat + Tombol Putar (Reduced Motion) + Tombol CTA Utama */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] font-mono text-[11px]">
                    <span className="text-secondary-container tabular-nums">
                      {summary?.gateLatencyP50 ?? 14} ms p50 · 0 PII
                    </span>
                    <div className="flex items-center gap-2 min-w-0">
                      {prefersReducedMotion ? (
                        <button
                          type="button"
                          onClick={() => setReducedMotionPlaying((v) => !v)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-white/20 bg-white/[0.06] text-white hover:bg-white/15 transition-colors font-label text-[10px]"
                        >
                          {reducedMotionPlaying ? (
                            <>
                              <Pause className="w-3 h-3" aria-hidden="true" />
                              <span>Jeda</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" aria-hidden="true" />
                              <span>Putar</span>
                            </>
                          )}
                        </button>
                      ) : null}
                      <span className="text-slate-200 truncate">
                        {summary?.chainHeadShort ? shortHash(summary.chainHeadShort) : 'SHA-256'}
                      </span>
                    </div>
                  </div>

                  <motion.button
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                    type="button"
                    onClick={() => switchMode(isRegister ? 'login' : 'register')}
                    className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full border border-[#E0C58F]/65 bg-[#182C61]/80 hover:bg-[#E0C58F] hover:text-[#112250] backdrop-blur-sm text-[#F5F0E9] font-label text-label-md transition-[transform,border-color,background-color,color] duration-200 ease-out"
                  >
                    {isRegister ? (
                      <>
                        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                        <span>Masuk ke Workspace</span>
                      </>
                    ) : (
                      <>
                        <span>Daftar Akun Toko</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </motion.button>
                </div>
              </div>
            </div>
          </motion.div>
          </div>
        ) : (
          /* === MOBILE / TABLET SINGLE AUTH CARD (< lg) - Form & Demo Autofill Above The Fold === */
          <div className="w-full max-w-md rounded-2xl border border-slate-200/90 bg-white shadow-xl overflow-hidden flex flex-col">
            {/* Slim Dark Telemetry Strip */}
            <div className="px-4 py-2.5 bg-[#112250] text-[#F5F0E9] flex items-center justify-between gap-2">
              <LuminaGateWordmark variant="dark" compact size="sm" />
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-secondary-container tabular-nums">
                {summary?.gateLatencyP50 ?? 14} ms · 0 PII
              </span>
            </div>

            {/* Segmented Switch Masuk / Daftar + Demo Autofill 2 Kolom */}
            <div className="px-4 pt-4 flex flex-col gap-2.5">
              <div
                className="grid grid-cols-2 p-1 rounded-full bg-slate-100 border border-slate-200"
                role="tablist"
                aria-label="Pilih mode autentikasi"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isRegister}
                  onClick={() => switchMode('login')}
                  className={`min-h-[40px] rounded-full font-label text-label-md transition-colors ${
                    !isRegister ? 'bg-obsidian text-white' : 'text-slate-600'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isRegister}
                  onClick={() => switchMode('register')}
                  className={`min-h-[40px] rounded-full font-label text-label-md transition-colors ${
                    isRegister ? 'bg-obsidian text-white' : 'text-slate-600'
                  }`}
                >
                  Daftar
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2" aria-label="Isi Kredensial Akun Demo">
                <button
                  type="button"
                  disabled={loginBusy}
                  onClick={() => applyDemoPreset('owner')}
                  className="min-h-[40px] inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-obsidian text-on-obsidian hover:bg-primary font-label text-label-sm transition-colors"
                >
                  Isi Demo Owner
                </button>
                <button
                  type="button"
                  disabled={loginBusy}
                  onClick={() => applyDemoPreset('staf')}
                  className="min-h-[40px] inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 hover:bg-slate-200 font-label text-label-sm transition-colors"
                >
                  Isi Demo Staf
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={mode}
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: isRegister ? 10 : -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: isRegister ? -10 : 10 }}
                  transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                >
                  {isRegister ? registerFormContent : loginFormContent}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}
      </main>

      <SiteFooter />

      {/* Modal Lupa Kata Sandi */}
      <ConfirmModal
        open={forgotOpen}
        title="Pemulihan Kata Sandi"
        body="Untuk keamanan akun toko, tautan pemulihan kata sandi dikirim melalui Owner ruang kerja atau gunakan tombol Isi Akun Demo di pojok kanan atas untuk menguji autentikasi via Cloudflare D1."
        inputLabel="Email Akun (opsional)"
        inputPlaceholder="owner@toko.id"
        confirmText="Kirim Instruksi Pemulihan"
        onCancel={() => setForgotOpen(false)}
        onConfirm={(emailVal) => {
          setForgotOpen(false);
          const target = emailVal || loginEmail || 'akun terdaftar';
          showToast(`Instruksi pemulihan kata sandi dicatat untuk ${target}.`, 'info');
        }}
      />
      <span className="sr-only"><KeyRound aria-hidden="true" /></span>
    </div>
  );
}
