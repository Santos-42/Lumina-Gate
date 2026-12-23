import { formatIDR, resolveEditAttribution } from '../../../../../shared/policy-engine/router';
import { requireAuth } from '../../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../../_lib/http';
import { getStore, type EdgeStore } from '../../_lib/store';
import type { PagesContext } from '../../_lib/types';

interface ApproveBody {
  editedText?: string;
}

export async function handleInboxApprove(
  request: Request,
  store: EdgeStore,
  itemId: string
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<ApproveBody>(request);
  if (!parsed.ok) return parsed.response;

  const [item, system, { active }] = await Promise.all([
    store.getInboxItemById(itemId),
    store.getSystemState(),
    store.getPolicies(),
  ]);

  if (system.killSwitchActive) {
    return errorResponse(
      423,
      'SYSTEM_FROZEN',
      'Sistem sedang dibekukan oleh Kill Switch. Nonaktifkan Kill Switch terlebih dahulu (khusus Owner).'
    );
  }
  if (system.autoPaused) {
    return errorResponse(
      423,
      'SYSTEM_AUTO_PAUSED',
      'Eksekusi dibekukan otomatis (Auto-Pause 3/3 blokir beruntun). Owner harus mengakui insiden terlebih dahulu.'
    );
  }
  // G-12: TTL Tier 3 — kedaluwarsa berarti gugur aman, tidak pernah dieksekusi.
  if (item && item.status === 'pending' && item.effectiveTier === 3 && item.expiresAtIso) {
    if (new Date(item.expiresAtIso).getTime() <= Date.now()) {
      await store.expireStaleTier3(new Date());
      await store.appendLedger({
        attribution: 'Sistem',
        attrCode: 'system',
        eventType: 'blocked',
        action: `TIER3_EXPIRED (${item.id})`,
        detailTitle: 'TTL Tier 3 Berakhir (Safe Default)',
        verdict: 'Gugur Aman',
        verdictTone: 'tier3',
        diff: { removed: `expires_at: ${item.expiresAtIso}`, added: 'status: EXPIRED_SAFE (tidak dieksekusi)' },
      });
      return errorResponse(409, 'EXPIRED_SAFE', 'Batas waktu persetujuan Tier 3 telah berakhir. Tugas gugur aman dan tidak dieksekusi.');
    }
  }
  // G-11: kartu alasan Tier 3 wajib dibuka Owner sebelum setuju.
  if (item && item.effectiveTier === 3 && auth.session.user.role === 'Owner' && item.expiresAtIso && !item.reviewOpenedAtIso) {
    return errorResponse(409, 'CARD_NOT_OPENED', 'Kartu alasan Tier 3 wajib dibuka terlebih dahulu sebelum menyetujui.');
  }
  if (!item || item.status !== 'pending') {
    return errorResponse(404, 'ITEM_NOT_PENDING', 'Item tidak tersedia untuk disetujui.');
  }

  // SEC-01: Otorisasi RBAC Tier 3 ditegakkan di server
  if (item.effectiveTier === 3 && auth.session.user.role !== 'Owner') {
    const nominalText = item.kind === 'po' ? ` (${formatIDR(item.subtotalIdr)})` : '';
    return errorResponse(
      403,
      'FORBIDDEN_TIER3_OWNER_ONLY',
      `Akses ditolak: transaksi Tier 3${nominalText} hanya boleh disetujui oleh Owner.`
    );
  }

  if (item.kind === 'po' && !active.tools.draftPO) {
    return errorResponse(
      409,
      'TOOL_DISABLED',
      'Izin alat "Susun draf PO ke pemasok" sedang nonaktif di Intent Studio.'
    );
  }

  let messageEdited = false;
  if (item.kind === 'message') {
    if (!active.tools.draftCustomerMsg) {
      return errorResponse(
        409,
        'TOOL_DISABLED',
        'Izin alat "Susun draf pesan pelanggan" sedang nonaktif di Intent Studio.'
      );
    }
    const cust = await store.getConsentById(item.customerId);
    if (cust && cust.transactionalStatus !== 'aktif') {
      return errorResponse(
        409,
        'CONSENT_BLOCKED',
        'Diblokir Consent Gate: izin transaksional pelanggan tidak aktif.'
      );
    }
    if (
      typeof parsed.data.editedText === 'string' &&
      parsed.data.editedText.trim() &&
      parsed.data.editedText.trim() !== item.messageText.trim()
    ) {
      messageEdited = true;
    }
  }

  const updated = await store.updateInboxResolution(itemId, 'approved', {
    messageText: item.kind === 'message' ? parsed.data.editedText : undefined,
  });

  await store.updateSystemState({
    consecutiveBlocks: 0,
    tier3Count: item.effectiveTier === 3 ? system.tier3Count + 1 : system.tier3Count,
    tier2Count: item.effectiveTier === 2 ? system.tier2Count + 1 : system.tier2Count,
  });

  // BUG-03 fix: atribusi edit Tier 2 mengikuti role aktual ('AI + Edit Owner' vs 'AI + Edit Staf')
  const isEdited = item.kind === 'po' ? item.qty !== item.aiQty : messageEdited;
  const attribution = resolveEditAttribution(auth.session.user.role, item.effectiveTier, isEdited);

  const diff =
    item.kind === 'po'
      ? {
          removed: `qty_${item.unitLabel}: ${item.aiQty} (${formatIDR(item.aiQty * item.unitPrice)})`,
          added: `qty_${item.unitLabel}: ${item.qty} (${formatIDR(item.subtotalIdr)})`,
        }
      : {
          removed: `draft_status: MENUNGGU_TINJAUAN (${item.orderId})`,
          added: `sent_to: ${item.customerId} (PII Termask · Transaksional Aktif)`,
        };

  const entry = await store.appendLedger({
    attribution: attribution.label,
    attrCode: attribution.attrCode,
    eventType: 'pre_action_check',
    action: item.title,
    detailTitle: item.kind === 'po' ? `${item.title} (${item.supplier})` : item.title,
    verdict: `Tier ${item.effectiveTier} Disetujui`,
    verdictTone: item.effectiveTier === 3 ? 'primary' : 'tier2',
    diff,
  });

  return jsonResponse({
    ok: true,
    item: updated,
    ledgerRowNo: entry.rowNo,
    attribution: attribution.label,
    message: `${item.title} disetujui (Tier ${item.effectiveTier}) dan dicatat ke Ledger #${entry.rowNo}.`,
  });
}

export async function onRequestPost(context: PagesContext<{ id: string }>): Promise<Response> {
  const id = context.params.id ?? '';
  return handleInboxApprove(context.request, getStore(context.env), id);
}
