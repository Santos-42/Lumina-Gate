import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Ban, Loader2, RotateCcw } from 'lucide-react';
import type { ConsentCounts, ConsentStatus, CustomerConsent } from '@shared/policy-engine/types';
import { AppShell } from '@/components/layout/AppShell';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { ConsentSkeleton } from '@/components/ui/Skeletons';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, ApiError } from '@/lib/api';

function promoPill(status: ConsentStatus) {
  const map: Record<ConsentStatus, { label: string; cls: string }> = {
    aktif: { label: 'Aktif', cls: 'bg-tier-1-container text-on-tier-1-container' },
    'opt-out': { label: 'Diblokir Opt-out', cls: 'bg-tier-3-container text-on-tier-3-container' },
    kedaluwarsa: { label: 'Kedaluwarsa', cls: 'bg-tier-2-container text-on-tier-2-container' },
    'tanpa-izin': { label: 'Tanpa Izin', cls: 'bg-surface-container text-on-surface-variant' },
  };
  const entry = map[status];
  return (
    <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${entry.cls}`}>
      {entry.label}
    </span>
  );
}

export default function ConsentPage() {
  const { user, refreshSummary } = useAuth();
  const { showToast } = useToast();
  const isOwner = user?.role === 'Owner';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [items, setItems] = useState<CustomerConsent[]>([]);
  const [counts, setCounts] = useState<ConsentCounts>({
    all: 0,
    aktif: 0,
    kedaluwarsa: 0,
    optOut: 0,
    tanpaIzin: 0,
  });
  const [filter, setFilter] = useState<'all' | ConsentStatus>('all');
  const [optOutId, setOptOutId] = useState('#PLG-8842');
  const [optOutSource, setOptOutSource] = useState('Balasan Pesan (STOP)');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [redactTarget, setRedactTarget] = useState<string | null>(null);
  const [renewTarget, setRenewTarget] = useState<CustomerConsent | null>(null);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.getConsents();
      setItems(res.items);
      setCounts(res.counts);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat daftar consent pelanggan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleRevoke(customerId: string, source: string, key: string) {
    setBusyKey(key);
    try {
      const res = await api.revokeConsent(customerId, source);
      showToast(res.message, 'warn');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mencabut izin.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleConfirmRedact() {
    if (!redactTarget) return;
    const customerId = redactTarget;
    setBusyKey(`redact:${customerId}`);
    try {
      const res = await api.redactCustomer(customerId);
      setRedactTarget(null);
      showToast(`Redaksi UU PDP untuk ${customerId} tercatat di Ledger #${res.ledgerRowNo}.`, 'ok');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Redaksi gagal.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRenew(customerId: string, reconsentEvidence?: string) {
    setBusyKey(`renew:${customerId}`);
    try {
      const res = await api.renewConsent(customerId, reconsentEvidence);
      setRenewTarget(null);
      showToast(res.message, 'ok');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui izin.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    await handleRevoke(optOutId, optOutSource, 'form');
  }

  async function handleResetDemo() {
    if (!isOwner) {
      showToast('Akses ditolak: hanya Owner yang dapat mereset demo.', 'error');
      return;
    }
    setBusyKey('reset');
    try {
      const res = await api.resetDemo();
      setFilter('all');
      showToast(res.message, 'info');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.code === 'RESET_DEMO_DISABLED')) {
        showToast('Reset otomatis dikunci pada mode produksi ketat (ALLOW_DEMO_LOGIN=false).', 'info');
      } else {
        showToast(err instanceof Error ? err.message : 'Gagal mereset demo.', 'error');
      }
    } finally {
      setBusyKey(null);
    }
  }

  const tabs: Array<{ key: 'all' | ConsentStatus; label: string; count: number }> = [
    { key: 'all', label: 'Semua', count: counts.all },
    { key: 'aktif', label: 'Aktif', count: counts.aktif },
    { key: 'kedaluwarsa', label: 'Kedaluwarsa', count: counts.kedaluwarsa },
    { key: 'opt-out', label: 'Opt-out', count: counts.optOut },
    { key: 'tanpa-izin', label: 'Tanpa Izin', count: counts.tanpaIzin },
  ];

  const filtered = items.filter((row) => (filter === 'all' ? true : row.promoStatus === filter));

  return (
    <AppShell onSystemChanged={() => void loadData()}>
      {loading ? (
        <ConsentSkeleton />
      ) : loadError ? (
        <div role="alert" className="bg-surface-container-lowest border border-tier-3/40 rounded-md p-6 flex flex-col gap-3">
          <p className="font-title text-title-md text-tier-3">Gagal memuat Consent Pelanggan</p>
          <p className="font-body text-body-sm text-on-surface-variant">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="w-fit px-4 py-2 rounded-full bg-cobalt-bright text-on-cobalt-bright font-label text-label-md hover:bg-primary"
          >
            Muat Ulang
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">
                Consent &amp; Opt-out · UU PDP
              </span>
              <h1 className="font-headline text-headline-lg text-on-surface mt-1">
                Consent Pelanggan,{' '}
                <span className="text-outline">izin per tujuan &amp; opt-out instan.</span>
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Kelola izin promosi dan transaksional pelanggan sintetis; pencabutan berlaku seketika pada Consent Gate.
              </p>
            </div>
            <span className="font-mono text-mono-sm px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant text-secondary">
              PII TERMASK · TANPA DATA MENTAH
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter status izin promosi">
                  {tabs.map((t) => {
                    const active = filter === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilter(t.key)}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors tabular-nums ${
                          active
                            ? 'bg-obsidian text-on-obsidian'
                            : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                        }`}
                      >
                        {t.label} ({t.count})
                      </button>
                    );
                  })}
                </div>
                <span className="font-mono text-mono-sm text-outline">0 PII mentah</span>
              </div>

              <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
                <div className="overflow-x-auto" data-lenis-prevent>
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-surface-container-low border-b border-outline-variant text-label-sm font-label text-on-surface-variant">
                      <tr>
                        <th className="px-4 py-3">ID Anonim</th>
                        <th className="px-4 py-3">Izin Promosi</th>
                        <th className="px-4 py-3">Transaksional</th>
                        <th className="px-4 py-3">Sumber &amp; Berlaku</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant text-body-sm">
                      {filtered.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
                            Tidak ada profil pelanggan pada kategori filter ini.
                          </td>
                        </tr>
                      ) : (
                        filtered.map((row) => {
                          const isRedacted = Boolean(
                            row.redactedAt || row.sourceAndValidity.startsWith('[REDACTED-')
                          );
                          return (
                            <tr key={row.id} className={isRedacted ? 'bg-surface-container-low/60' : ''}>
                              <td className="px-4 py-3 font-mono font-medium text-on-surface whitespace-nowrap">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span>{row.id}</span>
                                  {isRedacted ? (
                                    <span className="px-2 py-0.5 rounded-full bg-obsidian text-on-obsidian font-label text-[10px]">
                                      Direduksi UU PDP
                                    </span>
                                  ) : null}
                                </div>
                              </td>
                              <td className="px-4 py-3">{promoPill(row.promoStatus)}</td>
                              <td className="px-4 py-3">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                                    row.transactionalStatus === 'aktif'
                                      ? 'bg-tier-1-container text-on-tier-1-container'
                                      : 'bg-surface-container text-on-surface-variant'
                                  }`}
                                >
                                  {row.transactionalStatus === 'aktif' ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-on-surface-variant whitespace-nowrap">
                                {row.sourceAndValidity}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {row.promoStatus === 'aktif' ? (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() =>
                                      void handleRevoke(row.id, 'Tindakan Manual Admin', `revoke:${row.id}`)
                                    }
                                    className="min-h-[34px] px-3 py-1 rounded-full border border-tier-3/40 text-tier-3 hover:bg-tier-3 hover:text-on-tier-3 font-label text-label-sm transition-colors"
                                  >
                                    Cabut Izin
                                  </button>
                                ) : row.promoStatus === 'opt-out' ? (
                                  <button
                                    type="button"
                                    disabled={!isOwner || busyKey !== null}
                                    title={isOwner ? 'Aktifkan ulang dengan bukti re-consent tertulis' : 'Khusus Owner'}
                                    onClick={() => setRenewTarget(row)}
                                    className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm transition-colors ${
                                      isOwner
                                        ? 'border-primary/40 text-primary hover:bg-primary hover:text-on-primary'
                                        : 'border-outline-variant text-outline'
                                    }`}
                                  >
                                    {isOwner ? 'Aktifkan Ulang' : 'Tercabut (Owner)'}
                                  </button>
                                ) : row.promoStatus === 'kedaluwarsa' ? (
                                  <button
                                    type="button"
                                    disabled={!isOwner || busyKey !== null}
                                    title={isOwner ? 'Perbarui masa berlaku izin promosi' : 'Khusus Owner'}
                                    onClick={() => void handleRenew(row.id)}
                                    className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm transition-colors ${
                                      isOwner
                                        ? 'border-primary/40 text-primary hover:bg-primary hover:text-on-primary'
                                        : 'border-outline-variant text-outline'
                                    }`}
                                  >
                                    {isOwner ? 'Minta Ulang' : 'Khusus Owner'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() =>
                                      void handleRevoke(row.id, 'Catat Opt-out Awal', `revoke:${row.id}`)
                                    }
                                    className="min-h-[34px] px-3 py-1 rounded-full border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container font-label text-label-sm transition-colors"
                                  >
                                    Catat Opt-out
                                  </button>
                                )}
                                {isOwner && !isRedacted ? (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => setRedactTarget(row.id)}
                                    className="ml-2 min-h-[34px] px-3 py-1 rounded-full border border-outline-variant text-on-surface-variant hover:bg-surface-container font-label text-label-sm transition-colors"
                                  >
                                    Redaksi UU PDP
                                  </button>
                                ) : null}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-4 min-w-0">
              <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
                <div>
                  <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-tier-3">
                    Alur Cabut Izin Instan
                  </span>
                  <h2 className="font-title text-title-lg text-on-surface mt-1">
                    Catat Opt-out Pelanggan
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant mt-1">
                    Berlaku seketika pada Consent Gate dan menulis baris{' '}
                    <span className="font-mono text-on-surface">CONSENT_REVOKED</span>.
                  </p>
                </div>

                <form onSubmit={(e) => void handleFormSubmit(e)} className="flex flex-col gap-3" noValidate>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-on-surface">
                      ID Pelanggan (Termask)
                    </span>
                    <input
                      type="text"
                      value={optOutId}
                      onChange={(e) => setOptOutId(e.target.value)}
                      placeholder="#PLG-XXXX"
                      className="px-3 py-2 rounded border border-outline-variant font-mono text-mono-md focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-on-surface">
                      Sumber Permintaan
                    </span>
                    <select
                      value={optOutSource}
                      onChange={(e) => setOptOutSource(e.target.value)}
                      className="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest font-body text-body-sm"
                    >
                      <option value="Balasan Pesan (STOP)">Balasan Pesan (STOP)</option>
                      <option value="Telepon Toko">Telepon Toko</option>
                      <option value="Datang Langsung">Datang Langsung</option>
                    </select>
                  </label>
                  <button
                    type="submit"
                    disabled={busyKey !== null}
                    className="min-h-[42px] w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-tier-3 text-on-tier-3 hover:bg-error font-label text-label-md transition-colors"
                  >
                    {busyKey === 'form' ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Ban className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>Cabut Izin &amp; Catat Ledger</span>
                  </button>
                </form>
              </section>

              <section className="bg-obsidian border border-obsidian-border text-on-obsidian rounded-md p-6 flex flex-col gap-2">
                <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-secondary-container">
                  Kontrol Ruang Kerja
                </span>
                <h2 className="font-title text-title-lg text-on-obsidian">
                  Preset Simulasi 4 Menit
                </h2>
                <p className="font-body text-body-sm text-on-obsidian-muted">
                  Kembalikan stok Produk A (6 sak · Tier 2), Produk B (180 karton · Tier 3), dan 4 profil consent ke kondisi awal demo.
                </p>
                <button
                  type="button"
                  disabled={!isOwner || busyKey !== null}
                  onClick={() => void handleResetDemo()}
                  className={`mt-2 min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md transition-colors ${
                    isOwner
                      ? 'bg-surface-container-lowest text-on-surface hover:bg-surface-container-low'
                      : 'bg-obsidian-card text-on-obsidian-muted border border-obsidian-border'
                  }`}
                >
                  {busyKey === 'reset' ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{isOwner ? 'Reset Demo Sekarang' : 'Khusus Owner'}</span>
                </button>
              </section>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        open={Boolean(redactTarget)}
        title={`Redaksi-Poros UU PDP (${redactTarget ?? ''})`}
        body="Data pribadi internal pelanggan akan diganti token mati permanen tanpa merusak rantai hash Scope Ledger. Status promosi & transaksional dinonaktifkan."
        danger
        busy={busyKey === `redact:${redactTarget}`}
        confirmText="Jalankan Redaksi UU PDP"
        onCancel={() => setRedactTarget(null)}
        onConfirm={() => void handleConfirmRedact()}
      />

      <ConfirmModal
        open={Boolean(renewTarget)}
        title={`Aktifkan Ulang Izin Promosi (${renewTarget?.id ?? ''})`}
        body="Pelanggan ini sebelumnya berstatus opt-out. Masukkan referensi bukti re-consent tertulis (minimal 8 karakter) agar perubahan dapat dicatat sah ke Scope Ledger."
        inputLabel="Bukti Re-consent Pelanggan (min. 8 karakter)"
        inputPlaceholder="Contoh: Form WhatsApp Opt-in 25 Des 2026"
        inputRequired
        busy={busyKey === `renew:${renewTarget?.id}`}
        confirmText="Aktifkan & Catat Ledger"
        onCancel={() => setRenewTarget(null)}
        onConfirm={(evidence) => {
          if (!renewTarget) return;
          if (evidence.trim().length < 8) {
            showToast('Bukti re-consent minimal 8 karakter wajib diisi.', 'warn');
            return;
          }
          void handleRenew(renewTarget.id, evidence.trim());
        }}
      />
    </AppShell>
  );
}
