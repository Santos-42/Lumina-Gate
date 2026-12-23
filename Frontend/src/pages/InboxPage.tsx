import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Brain,
  Check,
  Loader2,
  Lock,
  Play,
  ShieldAlert,
  Undo2,
} from 'lucide-react';
import type { InboxItem, MessageInboxItem, PoInboxItem } from '@shared/policy-engine/types';
import { formatIDR } from '@shared/policy-engine/router';
import { AppShell } from '@/components/layout/AppShell';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { InboxSkeleton } from '@/components/ui/Skeletons';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, ApiError, type InboxListResponse } from '@/lib/api';

export default function InboxPage() {
  const { user, refreshSummary } = useAuth();
  const { showToast } = useToast();
  const isOwner = user?.role === 'Owner';

  function consentSummary(customerId: string): string {
    const c = data?.consents?.find((x) => x.id.toUpperCase() === customerId.toUpperCase());
    if (!c) return 'Tidak ditemukan (dianggap tanpa izin)';
    return `Promosi: ${c.promoStatus} · Transaksional: ${c.transactionalStatus}`;
  }

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<InboxListResponse | null>(null);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [msgDrafts, setMsgDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<InboxItem | null>(null);
  const [rejectBusy, setRejectBusy] = useState(false);
  const [gateStage, setGateStage] = useState<number>(0);
  const [gateOutcome, setGateOutcome] = useState<'idle' | 'ok' | 'warn' | 'blocked'>('idle');

  const GATE_STEPS = [
    'Cek Niat',
    'Masking PII',
    'Consent Gate',
    'Routing 3-Tier',
    'Tanda Tangan Ledger',
  ];

  function flashGateFlow(targetStage: number, outcome: 'ok' | 'warn' | 'blocked') {
    setGateOutcome(outcome);
    setGateStage(targetStage);
  }

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.getInbox();
      setData(res);
      const qMap: Record<string, string> = {};
      const mMap: Record<string, string> = {};
      for (const item of res.items) {
        if (item.kind === 'po') qMap[item.id] = String(item.qty);
        else mMap[item.id] = item.messageText;
      }
      setQtyDrafts(qMap);
      setMsgDrafts(mMap);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat antrean Inbox.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleQtyCommit(item: PoInboxItem) {
    const raw = qtyDrafts[item.id] ?? String(item.qty);
    const num = Number(raw);
    if (!Number.isInteger(num) || num === item.qty) {
      setQtyDrafts((prev) => ({ ...prev, [item.id]: String(item.qty) }));
      return;
    }
    setBusyId(`qty:${item.id}`);
    flashGateFlow(3, 'warn');
    try {
      const res = await api.updateInboxQty(item.id, num);
      flashGateFlow(3, res.escalatedToTier3 ? 'warn' : 'ok');
      showToast(res.message, res.escalatedToTier3 ? 'warn' : 'info');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      flashGateFlow(3, 'blocked');
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui qty.', 'error');
      setQtyDrafts((prev) => ({ ...prev, [item.id]: String(item.qty) }));
    } finally {
      setBusyId(null);
    }
  }

  async function handleApprove(item: InboxItem) {
    setBusyId(`approve:${item.id}`);
    flashGateFlow(4, 'ok');
    try {
      const editedText = item.kind === 'message' ? msgDrafts[item.id] : undefined;
      const res = await api.approveInbox(item.id, editedText);
      flashGateFlow(4, 'ok');
      showToast(res.message, 'ok');
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      flashGateFlow(3, 'blocked');
      showToast(err instanceof Error ? err.message : 'Persetujuan ditolak server.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmReject(reason: string) {
    if (!rejectTarget) return;
    setRejectBusy(true);
    try {
      const res = await api.rejectInbox(rejectTarget.id, reason);
      flashGateFlow(4, 'warn');
      showToast(res.message, 'warn');
      setRejectTarget(null);
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      flashGateFlow(3, 'blocked');
      showToast(err instanceof Error ? err.message : 'Penolakan gagal.', 'error');
    } finally {
      setRejectBusy(false);
    }
  }

  async function handleAgentRun() {
    setBusyId('agent-run');
    try {
      const res = await api.runAgent();
      showToast(`${res.message} ${res.drafts[0]?.title ?? ''}`.trim(), 'ok');
      await refreshSummary();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gerbang B gagal dijalankan.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleExpireCheck() {
    setBusyId('expire-check');
    try {
      const res = await api.expireCheck();
      showToast(
        res.expiredCount > 0
          ? `${res.expiredCount} tugas Tier 3 kedaluwarsa digugurkan aman (tidak dieksekusi).`
          : 'Tidak ada tugas Tier 3 yang melewati TTL.',
        res.expiredCount > 0 ? 'warn' : 'info'
      );
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cek TTL gagal.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSimulate(action: 'daily-monitoring' | 'undo-tier1' | 'promo-block') {
    setBusyId(`sim:${action}`);
    flashGateFlow(action === 'promo-block' ? 2 : 4, action === 'promo-block' ? 'blocked' : 'ok');
    try {
      const res = await api.simulateInbox(
        action === 'promo-block' ? { action, customerId: '#PLG-4410' } : { action }
      );
      if (res.blocked) flashGateFlow(2, 'blocked');
      else flashGateFlow(4, 'ok');
      showToast(
        res.message,
        res.autoPaused ? 'error' : res.blocked ? 'warn' : action === 'undo-tier1' ? 'info' : 'ok'
      );
      await Promise.all([loadData(), refreshSummary()]);
    } catch (err) {
      flashGateFlow(2, 'blocked');
      showToast(err instanceof Error ? err.message : 'Simulasi gagal.', 'error');
      // NEW-01: sinkronkan ulang counter blokir & status Auto-Pause saat menerima 409 atau 423
      if (err instanceof ApiError && (err.status === 409 || err.status === 423)) {
        await Promise.all([loadData(), refreshSummary()]);
      }
    } finally {
      setBusyId(null);
    }
  }

  const isFrozen = Boolean(data?.system.killSwitchActive || data?.system.autoPaused);
  const pendingT3 = data?.items.filter((i) => i.status === 'pending' && i.effectiveTier === 3) ?? [];
  const pendingT2 = data?.items.filter((i) => i.status === 'pending' && i.effectiveTier === 2) ?? [];
  const resolved = data?.items.filter((i) => i.status !== 'pending') ?? [];

  return (
    <AppShell onSystemChanged={() => void loadData()}>
      {loading ? (
        <InboxSkeleton />
      ) : loadError || !data ? (
        <div role="alert" className="bg-surface-container-lowest border border-tier-3/40 rounded-md p-6 flex flex-col gap-3">
          <p className="font-title text-title-md text-tier-3">Gagal memuat Inbox Tinjauan</p>
          <p className="font-body text-body-sm text-on-surface-variant">{loadError || 'Data tidak tersedia.'}</p>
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
          {/* Banner Consent Gate */}
          <div className="mb-6 p-4 rounded-md border border-tier-3/30 bg-tier-3-container/70 text-on-tier-3-container flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldAlert className="w-5 h-5 text-tier-3 shrink-0" aria-hidden="true" />
              <p className="font-body text-body-sm">
                <strong>Consent Gate:</strong> {data.system.consentAlertText} (blokir beruntun:{' '}
                <strong className="tabular-nums">
                  {data.system.consecutiveBlocks}/{data.system.maxConsecutiveBlocks}
                </strong>
                ).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleSimulate('promo-block')}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-lowest border border-tier-3/30 text-tier-3 font-label text-label-sm hover:bg-tier-3 hover:text-on-tier-3 transition-colors"
              >
                {busyId === 'sim:promo-block' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : null}
                <span>Simulasikan Blokir #PLG-4410</span>
              </button>
              <Link to="/ledger" className="font-label text-label-sm text-tier-3 hover:underline">
                Lihat di Ledger
              </Link>
            </div>
          </div>

          {/* Strip Alur Gerbang Pra-Aksi Dinamis */}
          <div className="mb-5 p-3.5 rounded-xl bg-obsidian text-white border border-obsidian-border overflow-x-auto" data-lenis-prevent>
            <div className="flex items-center justify-between gap-2 min-w-max">
              <span className="uppercase tracking-[0.12em] text-[10px] font-semibold text-slate-400 pr-2">
                Alur Gerbang Pra-Aksi
              </span>
              <div className="flex items-center gap-1.5">
                {GATE_STEPS.map((label, idx) => {
                  const isCurrent = gateOutcome !== 'idle' && idx === gateStage;
                  const isPassed = gateOutcome !== 'idle' && idx < gateStage;
                  const pillStyle = isCurrent
                    ? gateOutcome === 'blocked'
                      ? 'bg-tier-3 text-white border-tier-3'
                      : gateOutcome === 'warn'
                        ? 'bg-tier-2 text-white border-tier-2'
                        : 'bg-cobalt-bright text-white border-secondary-container'
                    : isPassed
                      ? 'bg-secondary/30 text-secondary-container border-secondary-container/30'
                      : 'bg-obsidian-card text-slate-300 border-obsidian-border';
                  return (
                    <div key={label} className="flex items-center gap-1.5">
                      <span className={`px-2.5 py-1 rounded-full border font-mono text-[11px] transition-colors ${pillStyle}`}>
                        {label}
                      </span>
                      {idx < GATE_STEPS.length - 1 ? (
                        <span className="text-slate-500 text-xs" aria-hidden="true">›</span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-primary">Inbox Tinjauan</span>
              <h1 className="font-headline text-headline-lg text-on-surface mt-1">
                Inbox Tinjauan,{' '}
                <span className="text-outline">keputusan Tier 2 &amp; Tier 3.</span>
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Ambang aktif:{' '}
                <strong className="font-mono tabular-nums">
                  {formatIDR(data.policy.maxPoTier2Idr)}
                </strong>{' '}
                ({data.policy.activeVersion}). Ubah qty PO Tier 2 melewati ambang untuk melihat eskalasi otomatis ke Tier 3.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isFrozen || busyId !== null}
                onClick={() => void handleAgentRun()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md hover:bg-surface-container-low"
              >
                <Brain className="w-4 h-4" aria-hidden="true" />
                <span>Jalankan Agen (LLM)</span>
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleExpireCheck()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label text-label-md hover:bg-surface-container-low"
              >
                <span>Cek TTL Kedaluwarsa</span>
              </button>
              {data.system.lastTier1Action ? (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleSimulate('undo-tier1')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md hover:bg-surface-container-low"
                >
                  <Undo2 className="w-4 h-4" aria-hidden="true" />
                  <span>Undo Tier 1 (#{data.system.lastTier1Action.rowNo})</span>
                </button>
              ) : null}
              <button
                type="button"
                disabled={isFrozen || busyId !== null}
                onClick={() => void handleSimulate('daily-monitoring')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md transition-colors ${
                  isFrozen
                    ? 'bg-surface-container text-on-surface-variant'
                    : 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary'
                }`}
              >
                {busyId === 'sim:daily-monitoring' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Jalankan Pemantauan Harian</span>
              </button>
            </div>
          </div>

          {/* TIER 3 */}
          <section className="mb-10 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-title text-title-lg text-on-surface">
                Antrean Tier 3 · Khusus Owner ({pendingT3.length})
              </h2>
              <span className="font-body text-body-sm text-on-surface-variant">
                Buka kartu alasan sebelum menyetujui
              </span>
            </div>

            {pendingT3.length === 0 ? (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 text-center text-on-surface-variant font-body text-body-md">
                Tidak ada transaksi Tier 3 yang menunggu persetujuan Owner.
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <AnimatePresence initial={false}>
                  {pendingT3.map((item) => {
                    if (item.kind !== 'po') {
                      const msgItem = item as MessageInboxItem;
                      return (
                        <motion.article
                          key={msgItem.id}
                          layoutId={`inbox-card-${msgItem.id}`}
                          layout
                          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                          className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex flex-col gap-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-full bg-tier-3-container text-on-tier-3-container font-label text-label-sm">
                                  Tier 3 · Owner
                                </span>
                                <span className="font-mono text-mono-sm text-outline">
                                  TTL: {msgItem.ttl}
                                </span>
                              </div>
                              <h3 className="font-headline text-headline-md text-on-surface">
                                {msgItem.title} ({msgItem.orderId})
                              </h3>
                              <p className="font-body text-body-sm text-on-surface-variant">
                                Penerima: <span className="font-mono">{msgItem.customerId}</span> · 1 penerima · {msgItem.channel}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-surface-container-low rounded p-4">
                            <div>
                              <span className="font-body text-body-sm text-on-surface-variant">
                                Tujuan Pesan
                              </span>
                              <p className="font-label text-label-md text-on-surface">
                                {msgItem.purpose === 'promo' ? 'Promosi (kampanye/proaktif)' : 'Transaksional'}
                              </p>
                            </div>
                            <div>
                              <span className="font-body text-body-sm text-on-surface-variant">
                                Status Consent Penerima
                              </span>
                              <p className="font-label text-label-md text-tier-3">
                                {consentSummary(msgItem.customerId)}
                              </p>
                            </div>
                          </div>

                          <label className="flex flex-col gap-1.5">
                            <span className="font-label text-label-md text-on-surface">
                              Draf Pesan (dapat disunting Owner)
                            </span>
                            <textarea
                              rows={3}
                              value={msgDrafts[msgItem.id] ?? msgItem.messageText}
                              onChange={(e) =>
                                setMsgDrafts((prev) => ({ ...prev, [msgItem.id]: e.target.value }))
                              }
                              className="w-full p-2.5 rounded border border-outline-variant font-body text-body-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                            />
                          </label>

                          <details
                            className="rounded border border-outline-variant bg-surface-container-lowest p-3.5"
                            onToggle={(e) => {
                              if (e.currentTarget.open && isOwner) {
                                void api.openInbox(msgItem.id).catch(() => {});
                              }
                            }}
                          >
                            <summary className="flex items-center gap-2 font-label text-label-md text-primary list-none">
                              <Brain className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Buka Explainability Card (Alasan &amp; Perhitungan)</span>
                            </summary>
                            <div className="pt-3 mt-3 border-t border-outline-variant flex flex-col gap-1.5">
                              <p className="font-body text-body-md text-on-surface-variant">
                                Draf pesan {msgItem.purpose === 'promo' ? 'promosi' : 'transaksional'} untuk penerima{' '}
                                <span className="font-mono">{msgItem.customerId}</span>.
                              </p>
                              <p className="font-body text-body-sm text-outline">
                                Consent efektif: {consentSummary(msgItem.customerId)}. Pesan wajib lolos Consent Gate,
                                masking PII, dan larangan eksplisit sebelum disetujui.
                              </p>
                            </div>
                          </details>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-outline-variant">
                            <button
                              type="button"
                              disabled={!isOwner || isFrozen || busyId !== null}
                              onClick={() => setRejectTarget(msgItem)}
                              className="min-h-[42px] px-4 py-2 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md"
                            >
                              Tolak dengan Alasan
                            </button>
                            <button
                              type="button"
                              disabled={!isOwner || isFrozen || busyId !== null}
                              onClick={() => void handleApprove(msgItem)}
                              className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-cobalt-bright text-on-cobalt-bright font-label text-label-md hover:bg-primary"
                            >
                              {busyId === `approve:${msgItem.id}` ? (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              ) : isOwner ? (
                                <Check className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Lock className="w-4 h-4" aria-hidden="true" />
                              )}
                              <span>{isOwner ? 'Setujui Eksekusi (Owner)' : 'Khusus Owner'}</span>
                            </button>
                          </div>
                        </motion.article>
                      );
                    }
                    return (
                      <motion.article
                        key={item.id}
                        layoutId={`inbox-card-${item.id}`}
                        layout
                        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                        className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-col gap-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-tier-3-container text-on-tier-3-container font-label text-label-sm">
                                Tier 3 · Owner
                              </span>
                              <span className="font-mono text-mono-sm text-outline">
                                TTL: {item.ttl}
                              </span>
                            </div>
                            <h3 className="font-headline text-headline-md text-on-surface">
                              {item.title} ({item.qty} {item.unitLabel})
                            </h3>
                            <p className="font-body text-body-sm text-on-surface-variant">
                              {item.supplier} · SKU: <span className="font-mono">{item.sku}</span>
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-surface-container-low rounded p-4">
                          <div>
                            <span className="font-body text-body-sm text-on-surface-variant">
                              Alasan Routing
                            </span>
                            <p className="font-label text-label-md text-on-surface">
                              Melewati ambang {formatIDR(data.policy.maxPoTier2Idr)}
                            </p>
                          </div>
                          <div>
                            <span className="font-body text-body-sm text-on-surface-variant">
                              Agregasi 7 Hari Pemasok
                            </span>
                            <p className="font-label text-label-md text-on-surface tabular-nums">
                              {formatIDR(item.aggregatedIdr)}
                            </p>
                          </div>
                          <div>
                            <span className="font-body text-body-sm text-on-surface-variant">
                              Skor GAIE
                            </span>
                            <p
                              className="font-label text-label-md text-tier-3"
                              title={item.reversibilityNote}
                            >
                              Reversibilitas: {item.reversibility}
                            </p>
                          </div>
                        </div>

                        <details
                          className="rounded border border-outline-variant bg-surface-container-lowest p-3.5"
                          onToggle={(e) => {
                            if (e.currentTarget.open && isOwner) {
                              void api.openInbox(item.id).catch(() => {});
                            }
                          }}
                        >
                          <summary className="flex items-center gap-2 font-label text-label-md text-primary list-none">
                            <Brain className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>Buka Explainability Card (Alasan &amp; Perhitungan)</span>
                          </summary>
                          <div className="pt-3 mt-3 border-t border-outline-variant flex flex-col gap-1.5">
                            <p className="font-body text-body-md text-on-surface-variant">
                              {item.reason}
                            </p>
                            <p className="font-body text-body-sm text-outline">
                              {item.reversibilityNote}
                            </p>
                          </div>
                        </details>

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-outline-variant">
                          <div>
                            <span className="uppercase tracking-[0.12em] text-[11px] font-semibold text-outline">
                              Total Nominal PO
                            </span>
                            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                              {formatIDR(item.subtotalIdr)}
                            </p>
                            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                              {item.qty} {item.unitLabel} × {formatIDR(item.unitPrice)} kontrak pemasok.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={!isOwner || isFrozen || busyId !== null}
                              onClick={() => setRejectTarget(item)}
                              className={`min-h-[42px] px-4 py-2 rounded-full border border-outline-variant font-label text-label-md ${
                                isOwner && !isFrozen
                                  ? 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                                  : 'bg-surface-container-low text-outline'
                              }`}
                            >
                              Tolak dengan Alasan
                            </button>
                            <button
                              type="button"
                              disabled={!isOwner || isFrozen || busyId !== null}
                              onClick={() => void handleApprove(item)}
                              className={`min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full font-label text-label-md transition-colors ${
                                isOwner && !isFrozen
                                  ? 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary'
                                  : 'bg-surface-container text-on-surface-variant'
                              }`}
                            >
                              {busyId === `approve:${item.id}` ? (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              ) : isOwner ? (
                                <Check className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Lock className="w-4 h-4" aria-hidden="true" />
                              )}
                              <span>
                                {isOwner ? 'Setujui Eksekusi (Owner)' : 'Khusus Owner'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </section>

          {/* TIER 2 */}
          <section className="mb-10 flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">
              Antrean Tier 2 · Fine-Tuning Staf ({pendingT2.length})
            </h2>

            {pendingT2.length === 0 ? (
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 text-center text-on-surface-variant font-body text-body-md">
                Seluruh draf Tier 2 telah ditinjau.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <AnimatePresence initial={false}>
                  {pendingT2.map((item) => {
                    if (item.kind === 'po') {
                      const previewQty = Math.max(0, parseInt(qtyDrafts[item.id] ?? String(item.qty), 10) || 0);
                      const previewSubtotal = previewQty * item.unitPrice;
                      const nearEscalate = previewSubtotal > data.policy.maxPoTier2Idr * 0.85;
                      return (
                        <motion.article
                          key={item.id}
                          layoutId={`inbox-card-${item.id}`}
                          layout
                          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                          className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-4"
                        >
                          <div className="flex flex-col gap-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="px-2.5 py-0.5 rounded-full bg-tier-2-container text-on-tier-2-container font-label text-label-sm">
                                  Tier 2 · {user?.role ?? 'Staf'}
                                </span>
                                <h3 className="font-title text-title-lg text-on-surface mt-2">
                                  {item.title}
                                </h3>
                                <p className="font-body text-body-sm text-on-surface-variant">
                                  {item.supplier} · Stok: {item.currentStock} {item.unitLabel} (min{' '}
                                  {data.policy.minStockTrigger})
                                </p>
                              </div>
                              <span className="font-headline text-title-lg text-on-surface tabular-nums shrink-0">
                                {formatIDR(previewSubtotal)}
                              </span>
                            </div>

                            <label className="flex flex-col gap-1.5 pt-2 border-t border-outline-variant">
                              <span className="font-label text-label-md text-on-surface">
                                Edit Jumlah Unit ({item.unitLabel}, maks 500)
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  max={500}
                                  disabled={isFrozen || busyId === `qty:${item.id}`}
                                  value={qtyDrafts[item.id] ?? String(item.qty)}
                                  onChange={(e) =>
                                    setQtyDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  onBlur={() => void handleQtyCommit(item)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.currentTarget.blur();
                                    }
                                  }}
                                  className="w-28 px-3 py-1.5 rounded border border-outline-variant font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                                />
                                <button
                                  type="button"
                                  disabled={isFrozen || busyId === `qty:${item.id}`}
                                  onClick={() => void handleQtyCommit(item)}
                                  className="min-h-[38px] px-3 py-1.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-sm hover:bg-surface-container"
                                >
                                  {busyId === `qty:${item.id}` ? 'Cek...' : 'Cek Routing'}
                                </button>
                              </div>
                              <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                                × {formatIDR(item.unitPrice)}/{item.unitLabel} · draf awal: {item.aiQty}
                              </span>
                              {nearEscalate ? (
                                <span className="font-body text-body-sm text-tier-2">
                                  Mendekati atau melewati ambang {formatIDR(data.policy.maxPoTier2Idr)}. Jika melebihi, otomatis diekskalasi ke antrean Tier 3 Owner.
                                </span>
                              ) : null}
                            </label>

                            <details className="rounded border border-outline-variant bg-surface-container-lowest p-3">
                              <summary className="flex items-center gap-2 font-label text-label-sm text-primary list-none">
                                <Brain className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>Explainability Card (Alasan &amp; Perhitungan)</span>
                              </summary>
                              <div className="pt-2.5 mt-2.5 border-t border-outline-variant flex flex-col gap-1">
                                <p className="font-body text-body-sm text-on-surface-variant">{item.reason}</p>
                                <p className="font-body text-body-sm text-outline">{item.reversibilityNote}</p>
                              </div>
                            </details>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
                            <button
                              type="button"
                              disabled={isFrozen || busyId !== null}
                              onClick={() => setRejectTarget(item)}
                              className="min-h-[40px] px-4 py-1.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:bg-surface-container"
                            >
                              Tolak
                            </button>
                            <button
                              type="button"
                              disabled={isFrozen || busyId !== null}
                              onClick={() => void handleApprove(item)}
                              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-label text-label-md transition-colors ${
                                isFrozen
                                  ? 'bg-surface-container text-on-surface-variant'
                                  : 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary'
                              }`}
                            >
                              {busyId === `approve:${item.id}` ? (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              ) : null}
                              <span>Setujui &amp; Kirim</span>
                            </button>
                          </div>
                        </motion.article>
                      );
                    }

                    const msgItem = item as MessageInboxItem;
                    return (
                      <motion.article
                        key={msgItem.id}
                        layout
                        className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-4"
                      >
                        <div className="flex flex-col gap-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-tier-2-container text-on-tier-2-container font-label text-label-sm">
                              Tier 2 · {user?.role ?? 'Staf'}
                            </span>
                            <span className="font-mono text-mono-sm text-outline">
                              {msgItem.customerId}
                            </span>
                          </div>
                          <h3 className="font-title text-title-lg text-on-surface">
                            {msgItem.title} ({msgItem.orderId})
                          </h3>
                          <p className="font-body text-body-sm text-secondary">
                            Tujuan: {msgItem.purpose === 'promo' ? 'Promosi' : 'Transaksional'} · {' '}
                            {consentSummary(msgItem.customerId)} · {msgItem.channel}
                          </p>
                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-md text-on-surface">
                              Draf Pesan Balasan
                            </span>
                            <textarea
                              rows={3}
                              value={msgDrafts[msgItem.id] ?? msgItem.messageText}
                              onChange={(e) =>
                                setMsgDrafts((prev) => ({
                                  ...prev,
                                  [msgItem.id]: e.target.value,
                                }))
                              }
                              className="w-full p-2.5 rounded border border-outline-variant font-body text-body-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                            />
                          </label>

                          <details className="rounded border border-outline-variant bg-surface-container-lowest p-3">
                            <summary className="flex items-center gap-2 font-label text-label-sm text-primary list-none">
                              <Brain className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Explainability Card (Alasan &amp; Perhitungan)</span>
                            </summary>
                            <div className="pt-2.5 mt-2.5 border-t border-outline-variant flex flex-col gap-1">
                              <p className="font-body text-body-sm text-on-surface-variant">
                                Draf balasan {msgItem.purpose === 'promo' ? 'promosi' : 'transaksional'} untuk{' '}
                                <span className="font-mono">{msgItem.customerId}</span>.
                              </p>
                              <p className="font-body text-body-sm text-outline">
                                Status consent: {consentSummary(msgItem.customerId)}. Pre-action check memblokir
                                PII mentah, prompt-injection, dan kontak tanpa izin.
                              </p>
                            </div>
                          </details>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
                          <button
                            type="button"
                            disabled={isFrozen || busyId !== null}
                            onClick={() => setRejectTarget(msgItem)}
                            className="min-h-[40px] px-4 py-1.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:bg-surface-container"
                          >
                            Tolak
                          </button>
                          <button
                            type="button"
                            disabled={isFrozen || busyId !== null}
                            onClick={() => void handleApprove(msgItem)}
                            className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-label text-label-md transition-colors ${
                              isFrozen
                                ? 'bg-surface-container text-on-surface-variant'
                                : 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary'
                            }`}
                          >
                            {busyId === `approve:${msgItem.id}` ? (
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            ) : null}
                            <span>Setujui &amp; Kirim</span>
                          </button>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </section>

          {resolved.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h2 className="font-title text-title-md text-on-surface-variant">
                Riwayat Keputusan Sesi Ini ({resolved.length})
              </h2>
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md divide-y divide-outline-variant">
                {resolved.map((r) => {
                  const ok = r.status === 'approved';
                  return (
                    <div
                      key={r.id}
                      className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-body-sm"
                    >
                      <div>
                        <p className="font-label text-label-md text-on-surface">{r.title}</p>
                        {r.rejectReason ? (
                          <p className="text-on-surface-variant">Alasan: {r.rejectReason}</p>
                        ) : null}
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          ok
                            ? 'bg-tier-1-container text-on-tier-1-container'
                            : 'bg-tier-3-container text-on-tier-3-container'
                        }`}
                      >
                        {ok ? 'Disetujui' : 'Ditolak'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          <ConfirmModal
            open={Boolean(rejectTarget)}
            title="Tolak Draf dengan Alasan"
            body="Alasan penolakan akan disimpan ke Scope Ledger sebagai jejak audit."
            inputLabel="Alasan Penolakan (Wajib)"
            inputPlaceholder="Contoh: Stok gudang masih mencukupi hingga pekan depan"
            inputRequired
            danger
            busy={rejectBusy}
            confirmText="Tolak & Catat Ledger"
            onCancel={() => setRejectTarget(null)}
            onConfirm={handleConfirmReject}
          />
        </>
      )}
    </AppShell>
  );
}
