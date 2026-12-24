import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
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
  User,
} from 'lucide-react';
import { shortHash } from '@shared/policy-engine/router';
import type { UserRole } from '@shared/policy-engine/types';
import { LuminaGateWordmark } from '@/components/brand/LuminaGateWordmark';
import { LuminaGateMotionCanvas } from '@/components/auth/LuminaGateMotionCanvas';
import {
  GitHubLogoSvg,
  GoogleLogoSvg,
  MicrosoftLogoSvg,
  OAuthModal,
  type OAuthProviderId,
} from '@/components/auth/OAuthModal';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

const REMEMBER_EMAIL_KEY = 'lumina_gate_remember_email';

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
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { loginWithCredentials, registerAccount, loginWithOAuth, loginDemo, runtimeMode, summary } =
    useAuth();
  const { showToast } = useToast();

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
  const [loginBusy, setLoginBusy] = useState<'none' | 'form' | 'Owner' | 'Staf'>('none');
  const [forgotOpen, setForgotOpen] = useState(false);

  // Form Daftar
  const [regName, setRegName] = useState('');
  const [regStore, setRegStore] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('Owner');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [regError, setRegError] = useState('');
  const [regBusy, setRegBusy] = useState(false);

  // OAuth Modal
  const [oauthProvider, setOauthProvider] = useState<OAuthProviderId | null>(null);
  const [oauthBusy, setOauthBusy] = useState(false);

  useEffect(() => {
    setMode(pathname === '/register' ? 'register' : 'login');
  }, [pathname]);

  function switchMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    setLoginError('');
    setRegError('');
    const targetPath = nextMode === 'register' ? '/register' : '/login';
    if (pathname !== targetPath) {
      navigate(targetPath, { replace: true });
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    const email = loginEmail.trim();
    if (!email || !email.includes('@')) {
      setLoginError('Masukkan alamat email pengelola yang valid.');
      return;
    }
    if (!loginPassword) {
      setLoginError('Kata sandi wajib diisi, atau gunakan tombol Demo Cepat di kanan atas.');
      return;
    }
    setLoginError('');
    setLoginBusy('form');
    try {
      const user = await loginWithCredentials(email, loginPassword);
      try {
        if (rememberMe) window.localStorage.setItem(REMEMBER_EMAIL_KEY, email);
        else window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
      } catch {
        // abaikan error penyimpanan lokal
      }
      showToast(`Berhasil masuk sebagai ${user.role}.`, 'ok');
      navigate(user.role === 'Staf' ? '/inbox' : '/intent-studio');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoginBusy('none');
    }
  }

  async function handleDemoLogin(role: UserRole) {
    setLoginError('');
    setLoginBusy(role);
    try {
      const user = await loginDemo(role);
      showToast(`Sesi demo aktif sebagai ${user.role}.`, 'ok');
      navigate(role === 'Staf' ? '/inbox' : '/intent-studio');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memulai sesi demo.';
      setLoginError(msg);
      showToast(msg, 'error');
    } finally {
      setLoginBusy('none');
    }
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    const name = regName.trim();
    const storeName = regStore.trim();
    const email = regEmail.trim().toLowerCase();

    if (name.length < 2) {
      setRegError('Nama lengkap pengelola minimal 2 karakter.');
      return;
    }
    if (storeName.length < 2) {
      setRegError('Nama usaha atau toko UMKM minimal 2 karakter.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setRegError('Format alamat email tidak valid.');
      return;
    }
    if (regPassword.length < 8) {
      setRegError('Kata sandi wajib minimal 8 karakter.');
      return;
    }
    if (regPassword !== regConfirm) {
      setRegError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setRegError('');
    setRegBusy(true);
    try {
      const user = await registerAccount({
        name,
        storeName,
        email,
        role: regRole,
        password: regPassword,
      });
      showToast(`Akun ${user.role} untuk ${user.storeName} berhasil dibuat.`, 'ok');
      navigate(user.role === 'Staf' ? '/inbox' : '/intent-studio');
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Pendaftaran akun gagal.');
    } finally {
      setRegBusy(false);
    }
  }

  async function handleOAuthSelect(payload: {
    provider: OAuthProviderId;
    email: string;
    name: string;
    storeName: string;
    role: UserRole;
  }) {
    setOauthBusy(true);
    try {
      const res = await loginWithOAuth(payload);
      setOauthProvider(null);
      showToast(res.message, 'ok');
      navigate(res.user.role === 'Staf' ? '/inbox' : '/intent-studio');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Autentikasi OAuth gagal.', 'error');
    } finally {
      setOauthBusy(false);
    }
  }

  const strength = computePasswordStrength(regPassword);
  const isRegister = mode === 'register';

  function renderOAuthButtons() {
    return (
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-3 text-slate-500 text-xs font-medium">
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          <span>atau lanjutkan dengan</span>
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={oauthBusy || loginBusy !== 'none' || regBusy}
            onClick={() => setOauthProvider('google')}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-800 font-label text-label-sm transition-colors"
          >
            <GoogleLogoSvg />
            <span>Google</span>
          </button>
          <button
            type="button"
            disabled={oauthBusy || loginBusy !== 'none' || regBusy}
            onClick={() => setOauthProvider('microsoft')}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-800 font-label text-label-sm transition-colors"
          >
            <MicrosoftLogoSvg />
            <span>Microsoft</span>
          </button>
          <button
            type="button"
            disabled={oauthBusy || loginBusy !== 'none' || regBusy}
            onClick={() => setOauthProvider('github')}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-800 font-label text-label-sm transition-colors"
          >
            <GitHubLogoSvg />
            <span>GitHub</span>
          </button>
        </div>
      </div>
    );
  }

  const loginFormContent = (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
          Akses Ruang Kerja
        </span>
        <h1 className="font-headline text-headline-lg text-on-surface">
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

        {loginError ? (
          <p role="alert" className="font-body text-body-sm text-tier-3 bg-tier-3-container/70 border border-tier-3/30 rounded-lg px-3 py-2">
            {loginError}
          </p>
        ) : null}

        <motion.button
          whileTap={{ scale: 0.985 }}
          type="submit"
          disabled={loginBusy !== 'none'}
          className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary transition-colors font-label text-label-lg"
        >
          {loginBusy === 'form' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
          <span>Masuk ke Ruang Kerja</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </motion.button>
      </form>

      {renderOAuthButtons()}
    </div>
  );

  const registerFormContent = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
          Pendaftaran UMKM
        </span>
        <h2 className="font-headline text-headline-lg text-on-surface">
          Buat Akun Toko
        </h2>
        <p className="font-body text-body-sm text-on-surface-variant">
          Nama toko langsung terpasang pada dashboard workspace Anda.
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

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface">Peran Awal</span>
            <select
              value={regRole}
              onChange={(e) => setRegRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body text-body-sm focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="Owner">Owner</option>
              <option value="Staf">Staf</option>
            </select>
          </label>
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

        {regError ? (
          <p role="alert" className="font-body text-body-sm text-tier-3 bg-tier-3-container/70 border border-tier-3/30 rounded-lg px-3 py-2">
            {regError}
          </p>
        ) : null}

        <motion.button
          whileTap={{ scale: 0.985 }}
          type="submit"
          disabled={regBusy}
          className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-obsidian text-on-obsidian hover:bg-primary transition-colors font-label text-label-md mt-0.5"
        >
          {regBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
          <span>Buat Akun &amp; Masuk</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </motion.button>
      </form>

      {renderOAuthButtons()}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Header Auth dengan Sandbox Switcher Demo Cepat di Pojok Kanan Atas */}
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Link to="/" className="inline-flex items-center hover:opacity-85 transition-opacity">
            <LuminaGateWordmark variant="light" size="md" />
          </Link>
          <Link
            to="/"
            className="hidden sm:inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Beranda</span>
          </Link>
        </div>

        {/* Pil Sandbox Switcher Demo Cepat */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-slate-200/90 shadow-xs"
          aria-label="Masuk Demo Cepat"
        >
          <span className="pl-2.5 pr-1 font-label text-label-sm text-slate-600 whitespace-nowrap">
            Demo Cepat:
          </span>
          <button
            type="button"
            disabled={loginBusy !== 'none'}
            onClick={() => void handleDemoLogin('Owner')}
            className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-obsidian text-on-obsidian hover:bg-primary font-label text-label-sm transition-colors whitespace-nowrap"
          >
            {loginBusy === 'Owner' ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : null}
            <span>Owner</span>
          </button>
          <button
            type="button"
            disabled={loginBusy !== 'none'}
            onClick={() => void handleDemoLogin('Staf')}
            className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-800 hover:bg-slate-200 font-label text-label-sm transition-colors whitespace-nowrap"
          >
            {loginBusy === 'Staf' ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : null}
            <span>Staf</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-page-margin py-6 sm:py-8">
        {/* === DESKTOP DOUBLE SLIDER (>= md) === */}
        <div className="hidden md:block relative w-full max-w-5xl min-h-[630px] rounded-2xl border border-slate-200/90 bg-white shadow-2xl overflow-hidden">
          <div className="grid grid-cols-2 min-h-[630px]">
            {/* Kiri: Form Masuk (aktif saat !isRegister) */}
            <div
              aria-hidden={isRegister}
              inert={isRegister ? true : undefined}
              className={`p-8 lg:p-10 flex flex-col justify-center transition-opacity duration-200 ${
                isRegister ? 'opacity-20 pointer-events-none' : 'opacity-100'
              }`}
            >
              {loginFormContent}
            </div>

            {/* Kanan: Form Daftar (aktif saat isRegister) */}
            <div
              aria-hidden={!isRegister}
              inert={!isRegister ? true : undefined}
              className={`p-8 lg:p-10 flex flex-col justify-center transition-opacity duration-200 ${
                !isRegister ? 'opacity-20 pointer-events-none' : 'opacity-100'
              }`}
            >
              {registerFormContent}
            </div>
          </div>

          {/* Overlay Geser Spring Halus dengan Feathered Gradient Mask & Limpahan Cahaya */}
          <motion.div
            initial={false}
            animate={{ x: isRegister ? '0%' : '100%' }}
            transition={{ type: 'spring', stiffness: 240, damping: 30, mass: 0.95 }}
            className="absolute inset-y-0 left-0 w-1/2 z-20 overflow-visible bg-obsidian text-white shadow-[0_24px_60px_-20px_rgba(15,17,21,0.55)]"
          >
            {/* Feathered gradient mask selebar ~96px agar tepi gelap & terang menyatu lembut */}
            <div
              className={`pointer-events-none absolute inset-y-0 w-24 z-30 transition-opacity duration-300 ${
                isRegister ? '-right-24' : '-left-24'
              }`}
              style={{
                background: isRegister
                  ? 'linear-gradient(90deg, rgba(15,17,21,0.92) 0%, rgba(29,78,216,0.14) 38%, rgba(134,242,228,0.06) 65%, rgba(255,255,255,0) 100%)'
                  : 'linear-gradient(270deg, rgba(15,17,21,0.92) 0%, rgba(29,78,216,0.14) 38%, rgba(134,242,228,0.06) 65%, rgba(255,255,255,0) 100%)',
              }}
              aria-hidden="true"
            />
            <div className="relative h-full w-full overflow-hidden">
              <LuminaGateMotionCanvas className="absolute inset-0 z-0 w-full h-full" />
              <div
                className="absolute inset-0 z-10 pointer-events-none bg-gradient-to-b from-obsidian/72 via-obsidian/48 to-obsidian/88"
                aria-hidden="true"
              />
              {/* Aksen horizon kobalt-teal lembut */}
              <div
                className={`pointer-events-none absolute inset-y-0 w-px z-20 bg-gradient-to-b from-transparent via-[#86F2E4]/45 to-transparent ${
                  isRegister ? 'right-0' : 'left-0'
                }`}
                aria-hidden="true"
              />
              <div className="relative z-20 h-full p-8 lg:p-10 flex flex-col items-center justify-between text-center">
                <div className="w-full flex items-center justify-between gap-2">
                  <LuminaGateWordmark variant="dark" size="md" />
                  <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-secondary-container">
                    {runtimeMode === 'cloudflare-d1' ? 'D1 EDGE' : 'LOKAL EDGE'}
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={mode}
                    initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -12, filter: 'blur(4px)' }}
                    transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}
                    className="flex flex-col items-center gap-4 max-w-sm"
                  >
                    <span className="uppercase tracking-[0.14em] text-[11px] font-semibold text-secondary-container">
                      {isRegister ? 'Sudah Terdaftar?' : 'Baru di Lumina Gate?'}
                    </span>
                    <h2 className="font-headline text-headline-lg text-white leading-tight text-balance">
                      {isRegister
                        ? 'Selamat datang kembali di gerbang keputusan Anda.'
                        : 'Kejelasan penuh di setiap langkah agen AI Anda.'}
                    </h2>
                    <p className="font-body text-body-md text-slate-200 leading-relaxed">
                      {isRegister
                        ? 'Masuk untuk meninjau antrean Tier 2 & Tier 3, memverifikasi rantai Scope Ledger, atau mengendalikan Kill Switch.'
                        : 'Daftarkan akun pengelola UMKM baru dengan kontrol aturan deterministik, 0 PII ke model, dan audit SHA-256.'}
                    </p>

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <span className="px-3 py-1 rounded-full bg-white/10 border border-white/20 font-mono text-mono-sm text-secondary-container tabular-nums">
                        {summary?.gateLatencyP50 ?? 14} ms p50 · 0 PII
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/10 border border-white/20 font-mono text-mono-sm text-white">
                        {summary ? shortHash(summary.chainHead) : 'SHA-256'}
                      </span>
                    </div>

                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => switchMode(isRegister ? 'login' : 'register')}
                      className="mt-2 min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full border border-white/75 bg-white/10 hover:bg-white hover:text-obsidian backdrop-blur-sm text-white font-label text-label-md transition-colors"
                    >
                      {isRegister ? (
                        <>
                          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                          <span>Masuk ke Ruang Kerja</span>
                        </>
                      ) : (
                        <>
                          <span>Daftar Akun Toko</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </>
                      )}
                    </motion.button>
                  </motion.div>
                </AnimatePresence>

                <p className="font-body text-body-sm text-slate-300">
                  Gerbang deterministik 3-Tier · Selaras UU PDP No. 27/2022
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* === MOBILE (< md) === */}
        <div className="md:hidden w-full max-w-md rounded-2xl border border-outline-variant bg-white shadow-xl overflow-hidden flex flex-col">
          <div className="relative h-40 bg-obsidian text-white overflow-hidden">
            <LuminaGateMotionCanvas className="absolute inset-0 z-0 w-full h-full" />
            <div className="absolute inset-0 z-10 pointer-events-none bg-gradient-to-t from-obsidian/85 via-obsidian/45 to-obsidian/55" />
            <div className="relative z-20 h-full p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <LuminaGateWordmark variant="dark" compact size="sm" />
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 border border-white/20 text-secondary-container tabular-nums">
                  {summary?.gateLatencyP50 ?? 14} ms · 0 PII
                </span>
              </div>
              <div>
                <p className="font-title text-title-md text-white">
                  {isRegister ? 'Mulai dengan akun toko Anda.' : 'Terang alasannya, tegas batasnya.'}
                </p>
                <p className="font-body text-body-sm text-slate-200 mt-0.5">
                  Gerbang validasi deterministik 3-Tier untuk UMKM.
                </p>
              </div>
            </div>
          </div>

          <div className="px-5 pt-5">
            <div className="grid grid-cols-2 p-1 rounded-full bg-slate-100 border border-slate-200" role="tablist" aria-label="Pilih mode autentikasi">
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
          </div>

          <div className="p-5 overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mode}
                initial={{ opacity: 0, x: isRegister ? 18 : -18, filter: 'blur(3px)' }}
                animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, x: isRegister ? -18 : 18, filter: 'blur(3px)' }}
                transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}
              >
                {isRegister ? registerFormContent : loginFormContent}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>

      <SiteFooter />

      {/* Modal Pemilih Akun OAuth Pihak Ketiga */}
      <OAuthModal
        provider={oauthProvider}
        busy={oauthBusy}
        onClose={() => setOauthProvider(null)}
        onSelect={handleOAuthSelect}
      />

      {/* Modal Lupa Kata Sandi */}
      <ConfirmModal
        open={forgotOpen}
        title="Pemulihan Kata Sandi"
        body="Untuk keamanan akun toko, tautan pemulihan kata sandi dikirim melalui Owner ruang kerja atau gunakan tombol Demo Cepat di pojok kanan atas untuk eksplorasi langsung. Anda juga dapat masuk memakai Google, Microsoft, atau GitHub."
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
