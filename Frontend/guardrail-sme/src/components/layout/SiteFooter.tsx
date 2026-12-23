import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, RotateCcw, ShieldCheck } from 'lucide-react';
import { shortHash } from '@shared/policy-engine/router';
import { GuardRailMark } from '@/components/brand/GuardRailMark';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';

export function SiteFooter() {
  const { user, runtimeMode, summary, refreshSummary } = useAuth();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isOwner = user?.role === 'Owner';
  const chainHead = summary?.chainHead ?? '';
  const isFrozen = Boolean(summary?.killSwitchActive || summary?.autoPaused);

  async function handleCopyHead() {
    if (!chainHead) return;
    try {
      await navigator.clipboard.writeText(chainHead);
      setCopied(true);
      showToast('Hash Chain Head disalin ke papan klip.', 'info');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Tidak dapat menyalin hash di konteks browser ini.', 'warn');
    }
  }

  async function handleFooterReset() {
    if (!isOwner) {
      showToast('Masuk sebagai Owner untuk mereset data simulasi demo.', 'warn');
      return;
    }
    setResetting(true);
    try {
      const res = await api.resetDemo();
      await refreshSummary();
      showToast(res.message, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mereset demo.', 'error');
    } finally {
      setResetting(false);
    }
  }

  return (
    <footer className="bg-obsidian text-on-obsidian border-t border-obsidian-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-page-margin py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        {/* Kolom 1: Brand + Status Edge Real-Time */}
        <div className="flex flex-col gap-3">
          <Link to="/" className="flex items-center gap-2.5 w-fit">
            <GuardRailMark size={30} />
            <span className="font-title text-title-md text-on-obsidian">GuardRail SME</span>
          </Link>
          <p className="font-body text-body-sm text-on-obsidian-muted leading-relaxed">
            Platform tata kelola agen AI untuk UMKM. Studi kasus operasional: Toko Sumber Pangan Jaya.
          </p>
          <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded bg-obsidian-card border border-obsidian-border w-fit">
            <span
              className={`w-2 h-2 rounded-full ${isFrozen ? 'bg-tier-3' : 'bg-secondary-container'}`}
              aria-hidden="true"
            />
            <span className="font-mono text-mono-sm text-on-obsidian">
              {runtimeMode === 'cloudflare-d1' ? 'Cloudflare D1 Edge' : 'Simulasi Edge Lokal'}
            </span>
          </div>
          <p className="font-mono text-mono-sm text-on-obsidian-muted">
            Model: {summary?.modelName ?? 'Muse Ember 1.1'} · {summary?.modelStatus ?? 'OK'}
          </p>
        </div>

        {/* Kolom 2: Navigasi Platform */}
        <div className="flex flex-col gap-3">
          <h2 className="font-mono text-mono-sm text-on-obsidian-muted">[ NAVIGASI PLATFORM ]</h2>
          <ul className="flex flex-col gap-2 font-body text-body-sm">
            <li>
              <Link to="/intent-studio" className="text-on-obsidian hover:text-secondary-container transition-colors">
                Intent Studio
              </Link>
            </li>
            <li>
              <Link to="/inbox" className="text-on-obsidian hover:text-secondary-container transition-colors">
                Inbox Tinjauan
              </Link>
            </li>
            <li>
              <Link to="/observabilitas" className="text-on-obsidian hover:text-secondary-container transition-colors">
                Dasbor Observabilitas
              </Link>
            </li>
            <li>
              <Link to="/ledger" className="text-on-obsidian hover:text-secondary-container transition-colors">
                Scope Ledger
              </Link>
            </li>
            <li>
              <Link to="/consent" className="text-on-obsidian hover:text-secondary-container transition-colors">
                Consent Pelanggan
              </Link>
            </li>
          </ul>
        </div>

        {/* Kolom 3: Kepatuhan UU PDP & ISO/IEC 42001 */}
        <div className="flex flex-col gap-3">
          <h2 className="font-mono text-mono-sm text-on-obsidian-muted">[ KEPATUHAN &amp; KONTROL ]</h2>
          <ul className="flex flex-col gap-2 font-body text-body-sm text-on-obsidian-muted">
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-secondary-container shrink-0 mt-0.5" aria-hidden="true" />
              <span>Selaras prinsip UU PDP: persetujuan eksplisit per tujuan dan opt-out instan.</span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-secondary-container shrink-0 mt-0.5" aria-hidden="true" />
              <span>Mendukung kontrol teknis ISO/IEC 42001: pengawasan manusia, batas alat, dan jejak audit.</span>
            </li>
            <li className="text-body-sm opacity-90">
              Catatan: produk ini adalah alat bantu teknis, bukan sertifikasi hukum otomatis.
            </li>
          </ul>
        </div>

        {/* Kolom 4: Kontrol Demo & Chain Head */}
        <div className="flex flex-col gap-3">
          <h2 className="font-mono text-mono-sm text-on-obsidian-muted">[ CHAIN HEAD &amp; DEMO ]</h2>
          <div className="p-3 rounded bg-obsidian-card border border-obsidian-border flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-on-obsidian-muted">SHA-256 HEAD</span>
              <span className={`font-mono text-mono-sm ${summary?.chainValid === false ? 'text-error-container' : 'text-secondary-container'}`}>
                {summary?.chainValid === false ? 'CEK ULANG' : 'TERVERIFIKASI'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono text-mono-sm text-on-obsidian break-all">
                {chainHead ? shortHash(chainHead) : 'Memuat...'}
              </code>
              {chainHead ? (
                <button
                  type="button"
                  onClick={() => void handleCopyHead()}
                  aria-label="Salin hash chain head"
                  className="p-1.5 rounded border border-obsidian-border text-on-obsidian-muted hover:text-on-obsidian hover:border-secondary-container/50 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-secondary-container" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/ledger"
              className="min-h-[38px] inline-flex items-center justify-center px-3.5 py-1.5 rounded-full bg-obsidian-card border border-obsidian-border font-label text-label-sm text-on-obsidian hover:border-cobalt-bright transition-colors"
            >
              Verifikasi Ledger
            </Link>
            {isOwner ? (
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleFooterReset()}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary font-label text-label-sm transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{resetting ? 'Mereset...' : 'Reset Demo'}</span>
              </button>
            ) : (
              <Link
                to="/login"
                className="min-h-[38px] inline-flex items-center justify-center px-3.5 py-1.5 rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary font-label text-label-sm transition-colors"
              >
                Masuk Owner
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-obsidian-border py-4 px-4 sm:px-page-margin">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 font-body text-body-sm text-on-obsidian-muted">
          <span>GuardRail SME · Toko Sumber Pangan Jaya (Simulasi Data Sintetis)</span>
          <span className="font-mono text-mono-sm">
            Waktu server: {summary?.serverTimeWib ?? '-'}
          </span>
        </div>
      </div>
    </footer>
  );
}
