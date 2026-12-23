import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, Check, Loader2, X } from 'lucide-react';
import type { UserRole } from '@shared/policy-engine/types';

export type OAuthProviderId = 'google' | 'microsoft' | 'github';

interface PresetAccount {
  label: string;
  email: string;
  name: string;
  role: UserRole;
  storeName: string;
}

const PROVIDER_META: Record<
  OAuthProviderId,
  {
    name: string;
    domain: string;
    accentClass: string;
    presets: PresetAccount[];
  }
> = {
  google: {
    name: 'Google',
    domain: 'accounts.google.com',
    accentClass: 'bg-white border-slate-200 text-slate-900',
    presets: [
      {
        label: 'Owner · Toko Sumber Pangan Jaya',
        email: 'owner@sumberpangan.id',
        name: 'Hendra Wijaya (Owner)',
        role: 'Owner',
        storeName: 'Toko Sumber Pangan Jaya',
      },
      {
        label: 'Akun Baru · Mitra UMKM',
        email: 'hendra.wijaya@gmail.com',
        name: 'Hendra Wijaya',
        role: 'Owner',
        storeName: 'Toko Sumber Pangan Cabang 2',
      },
    ],
  },
  microsoft: {
    name: 'Microsoft',
    domain: 'login.microsoftonline.com',
    accentClass: 'bg-white border-slate-200 text-slate-900',
    presets: [
      {
        label: 'Staf · Operasional Harian',
        email: 'staf@sumberpangan.id',
        name: 'Rina Kusuma (Staf)',
        role: 'Staf',
        storeName: 'Toko Sumber Pangan Jaya',
      },
      {
        label: 'Akun Baru · Outlook Bisnis',
        email: 'operasional@sumberpangan.outlook.id',
        name: 'Dimas Pratama',
        role: 'Owner',
        storeName: 'Sumber Pangan Distribusi',
      },
    ],
  },
  github: {
    name: 'GitHub',
    domain: 'github.com/login/oauth',
    accentClass: 'bg-obsidian border-obsidian-border text-on-obsidian',
    presets: [
      {
        label: 'Maintainer · Owner',
        email: 'maintainer@lumina-gate.dev',
        name: 'Nadia Putri',
        role: 'Owner',
        storeName: 'Toko Sumber Pangan Jaya',
      },
      {
        label: 'Reviewer · Staf',
        email: 'reviewer@lumina-gate.dev',
        name: 'Arif Nugroho',
        role: 'Staf',
        storeName: 'Toko Sumber Pangan Jaya',
      },
    ],
  },
};

export function GoogleLogoSvg() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function MicrosoftLogoSvg() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="10" height="10" fill="#F25022" />
      <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
      <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
      <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
    </svg>
  );
}

export function GitHubLogoSvg() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-1.18-.02-2.14-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.02 1.75 2.69 1.25 3.34.95.1-.74.4-1.25.72-1.53-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a10.98 10.98 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.24 2.75.12 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

interface OAuthModalProps {
  provider: OAuthProviderId | null;
  busy: boolean;
  onClose: () => void;
  onSelect: (payload: {
    provider: OAuthProviderId;
    email: string;
    name: string;
    storeName: string;
    role: UserRole;
  }) => Promise<void>;
}

export function OAuthModal({ provider, busy, onClose, onSelect }: OAuthModalProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | 'custom'>(0);
  const [customEmail, setCustomEmail] = useState('');
  const [customName, setCustomName] = useState('');
  const [customStore, setCustomStore] = useState('Toko Sumber Pangan Jaya');
  const [customRole, setCustomRole] = useState<UserRole>('Owner');
  const [error, setError] = useState('');

  useEffect(() => {
    if (provider) {
      setSelectedIdx(0);
      setCustomEmail('');
      setCustomName('');
      setCustomStore('Toko Sumber Pangan Jaya');
      setCustomRole('Owner');
      setError('');
    }
  }, [provider]);

  useEffect(() => {
    if (!provider) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [provider, busy, onClose]);

  const meta = provider ? PROVIDER_META[provider] : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!provider || !meta) return;

    if (selectedIdx === 'custom') {
      const email = customEmail.trim().toLowerCase();
      const name = customName.trim();
      const storeName = customStore.trim() || 'Toko Sumber Pangan Jaya';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError('Masukkan alamat email yang valid.');
        return;
      }
      if (name.length < 2) {
        setError('Nama pengelola minimal 2 karakter.');
        return;
      }
      setError('');
      await onSelect({ provider, email, name, storeName, role: customRole });
      return;
    }

    const preset = meta.presets[selectedIdx];
    if (!preset) return;
    setError('');
    await onSelect({
      provider,
      email: preset.email,
      name: preset.name,
      storeName: preset.storeName,
      role: preset.role,
    });
  }

  return (
    <AnimatePresence>
      {provider && meta ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="oauth-modal-title"
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian/70 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
            className="w-full max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between gap-3 bg-surface-container-low/60">
              <div className="flex items-center gap-2.5">
                {provider === 'google' ? <GoogleLogoSvg /> : provider === 'microsoft' ? <MicrosoftLogoSvg /> : <GitHubLogoSvg />}
                <div>
                  <h2 id="oauth-modal-title" className="font-title text-title-md text-on-surface">
                    Lanjutkan dengan {meta.name}
                  </h2>
                  <p className="font-mono text-[11px] text-outline">{meta.domain}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label="Tutup dialog OAuth"
                className="p-1.5 rounded-full text-on-surface-variant hover:bg-surface-container"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="p-6 flex flex-col gap-3">
              <p className="font-body text-body-sm text-on-surface-variant">
                Pilih akun {meta.name} untuk masuk atau membuat ruang kerja baru. Sesi diamankan dengan cookie HttpOnly dan dicatat tanpa data pribadi mentah di Scope Ledger.
              </p>

              <div className="flex flex-col gap-2">
                {meta.presets.map((p, idx) => {
                  const active = selectedIdx === idx;
                  return (
                    <button
                      key={p.email}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSelectedIdx(idx);
                        setError('');
                      }}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                        active
                          ? 'border-cobalt-bright bg-cobalt-bright/5'
                          : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-md text-on-surface truncate">{p.name}</p>
                        <p className="font-body text-body-sm text-on-surface-variant truncate">{p.email}</p>
                        <p className="font-mono text-[11px] text-outline mt-0.5">{p.label}</p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-cobalt-bright border-cobalt-bright text-white'
                            : 'border-outline-variant'
                        }`}
                      >
                        {active ? <Check className="w-3 h-3" aria-hidden="true" /> : null}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSelectedIdx('custom');
                    setError('');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                    selectedIdx === 'custom'
                      ? 'border-cobalt-bright bg-cobalt-bright/5'
                      : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
                  }`}
                >
                  <span className="font-label text-label-sm text-on-surface">
                    Gunakan akun {meta.name} lainnya
                  </span>
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      selectedIdx === 'custom'
                        ? 'bg-cobalt-bright border-cobalt-bright text-white'
                        : 'border-outline-variant'
                    }`}
                  >
                    {selectedIdx === 'custom' ? <Check className="w-3 h-3" aria-hidden="true" /> : null}
                  </span>
                </button>
              </div>

              {selectedIdx === 'custom' ? (
                <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant flex flex-col gap-2.5">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Nama lengkap pengelola"
                    className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-white font-body text-body-sm"
                  />
                  <input
                    type="email"
                    value={customEmail}
                    onChange={(e) => setCustomEmail(e.target.value)}
                    placeholder={`Email akun ${meta.name}`}
                    className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-white font-body text-body-sm"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 relative flex items-center">
                      <Building2 className="w-3.5 h-3.5 absolute left-2.5 text-outline pointer-events-none" aria-hidden="true" />
                      <input
                        type="text"
                        value={customStore}
                        onChange={(e) => setCustomStore(e.target.value)}
                        placeholder="Nama toko"
                        className="w-full pl-8 pr-2.5 py-2 rounded-lg border border-outline-variant bg-white font-body text-body-sm"
                      />
                    </div>
                    <select
                      value={customRole}
                      onChange={(e) => setCustomRole(e.target.value as UserRole)}
                      className="w-full px-2.5 py-2 rounded-lg border border-outline-variant bg-white font-body text-body-sm"
                    >
                      <option value="Owner">Owner</option>
                      <option value="Staf">Staf</option>
                    </select>
                  </div>
                </div>
              ) : null}

              {error ? (
                <p role="alert" className="font-body text-body-sm text-tier-3 bg-tier-3-container/70 border border-tier-3/30 rounded-lg px-3 py-2">
                  {error}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="min-h-[40px] px-4 py-2 rounded-full border border-outline-variant bg-surface-container-low font-label text-label-sm text-on-surface hover:bg-surface-container"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-obsidian text-on-obsidian hover:bg-primary font-label text-label-sm transition-colors"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
                  <span>Lanjutkan</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
