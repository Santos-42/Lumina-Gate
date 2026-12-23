import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  UserCog,
} from 'lucide-react';
import type { UserRole } from '@shared/policy-engine/types';
import { GuardRailMark } from '@/components/brand/GuardRailMark';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export default function LoginPage() {
  const { loginWithCredentials, loginDemo, runtimeMode } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('owner@sumberpangan.id');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busyMode, setBusyMode] = useState<'none' | 'form' | 'Owner' | 'Staf'>('none');

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Masukkan alamat email pengelola yang valid.');
      return;
    }
    if (!password) {
      setError('Masukkan kata sandi akun Anda, atau gunakan tombol Masuk Demo di bawah.');
      return;
    }
    setError('');
    setBusyMode('form');
    try {
      const user = await loginWithCredentials(trimmed, password);
      showToast(`Berhasil masuk sebagai ${user.role}.`, 'ok');
      navigate(user.role === 'Staf' ? '/inbox' : '/intent-studio');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setBusyMode('none');
    }
  }

  async function handleDemoLogin(role: UserRole) {
    setError('');
    setBusyMode(role);
    try {
      const user = await loginDemo(role);
      showToast(`Sesi demo aktif sebagai ${user.role} (HttpOnly Cookie).`, 'ok');
      navigate(role === 'Staf' ? '/inbox' : '/intent-studio');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulai sesi demo.');
    } finally {
      setBusyMode('none');
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-page-margin h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 text-on-surface hover:text-primary transition-colors">
          <GuardRailMark size={30} />
          <span className="font-title text-title-lg">GuardRail SME</span>
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Beranda</span>
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-page-margin py-10">
        <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-md p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-on-surface">
              Masuk ke Ruang Kerja
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Studi kasus: <strong>Toko Sumber Pangan Jaya</strong>
            </p>
            <p className="font-mono text-mono-sm text-secondary mt-1">
              Auth: HttpOnly Session Cookie ·{' '}
              {runtimeMode === 'cloudflare-d1' ? 'Cloudflare D1' : 'Simulasi Edge Lokal'}
            </p>
          </div>

          <form onSubmit={(e) => void handleFormSubmit(e)} className="flex flex-col gap-4" noValidate>
            <label className="flex flex-col gap-1.5 w-full">
              <span className="font-label text-label-md text-on-surface">Email Pengelola</span>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 absolute left-3 text-on-surface-variant pointer-events-none" aria-hidden="true" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@toko.id"
                  inputMode="email"
                  autoComplete="email"
                  className="w-full pl-10 pr-3 py-2.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1.5 w-full">
              <span className="font-label text-label-md text-on-surface">Kata Sandi</span>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 absolute left-3 text-on-surface-variant pointer-events-none" aria-hidden="true" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-11 py-2.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-2.5 p-1 text-on-surface-variant hover:text-on-surface rounded"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </label>

            {error ? (
              <p role="alert" className="font-body text-body-sm text-tier-3 bg-tier-3-container/70 border border-tier-3/30 rounded px-3 py-2">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busyMode !== 'none'}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary transition-colors font-label text-label-lg"
            >
              {busyMode === 'form' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Masuk ke Aplikasi</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <div className="border-t border-outline-variant pt-5 flex flex-col gap-3">
            <p className="font-label text-label-md text-on-surface-variant">
              Masuk Demo Cepat (tetap memanggil POST /api/v1/auth/login)
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={busyMode !== 'none'}
                onClick={() => void handleDemoLogin('Owner')}
                className="text-left p-3.5 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserCog className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-on-surface">Masuk Demo Owner</p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Intent Studio, Tier 3, Kill Switch, Ekspor Audit
                    </p>
                  </div>
                </div>
                {busyMode === 'Owner' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" aria-hidden="true" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                disabled={busyMode !== 'none'}
                onClick={() => void handleDemoLogin('Staf')}
                className="text-left p-3.5 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <BadgeCheck className="w-5 h-5 text-secondary shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-on-surface">Masuk Demo Staf</p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Tinjau &amp; edit Tier 2, catat opt-out pelanggan
                    </p>
                  </div>
                </div>
                {busyMode === 'Staf' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-secondary shrink-0" aria-hidden="true" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Seluruh izin Tier 3, aktivasi aturan, ekspor audit, dan Kill Switch diverifikasi ulang oleh server Cloudflare Functions.
            </p>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
