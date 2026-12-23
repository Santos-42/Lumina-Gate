import { formatIDR, validateTier2QtyUpdate } from '../../../../../shared/policy-engine/router';
import { requireAuth } from '../../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../../_lib/http';
import { getStore, type EdgeStore } from '../../_lib/store';
import type { PagesContext } from '../../_lib/types';

interface QtyBody {
  qty?: number | string;
}

export async function handleInboxQty(
  request: Request,
  store: EdgeStore,
  itemId: string
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<QtyBody>(request);
  if (!parsed.ok) return parsed.response;

  const [item, system] = await Promise.all([
    store.getInboxItemById(itemId),
    store.getSystemState(),
  ]);
  if (!item) {
    return errorResponse(404, 'ITEM_NOT_FOUND', 'Item Inbox tidak ditemukan.');
  }

  const previousTier = item.effectiveTier;
  // G-12: item kedaluwarsa tidak boleh diedit/dinaikkan tier-nya.
  if (item.expiresAtIso && new Date(item.expiresAtIso).getTime() <= Date.now()) {
    await store.expireStaleTier3(new Date());
    return errorResponse(409, 'EXPIRED_SAFE', 'Tugas telah kedaluwarsa (TTL Tier 3) dan tidak dapat diubah.');
  }
  const validation = validateTier2QtyUpdate(
    item,
    parsed.data.qty,
    system.killSwitchActive || system.autoPaused,
    500
  );
  if (!validation.ok || validation.qty === undefined) {
    const status = system.killSwitchActive || system.autoPaused ? 423 : 400;
    return errorResponse(status, 'INVALID_QTY_UPDATE', validation.error ?? 'Perubahan qty tidak valid.');
  }

  const updated = await store.updateInboxQty(itemId, validation.qty);
  if (!updated || updated.kind !== 'po') {
    return errorResponse(404, 'ITEM_NOT_FOUND', 'Item PO tidak ditemukan.');
  }

  const escalatedToTier3 = previousTier === 2 && updated.effectiveTier === 3;
  return jsonResponse({
    ok: true,
    item: updated,
    previousTier,
    escalatedToTier3,
    message: escalatedToTier3
      ? `Nominal ${formatIDR(updated.subtotalIdr)} melewati ambang Tier 3! Draf otomatis diekskalasi ke antrean Owner.`
      : `Jumlah unit diperbarui menjadi ${updated.qty} ${updated.unitLabel} (${formatIDR(updated.subtotalIdr)}).`,
  });
}

export async function onRequestPatch(context: PagesContext<{ id: string }>): Promise<Response> {
  const id = context.params.id ?? '';
  return handleInboxQty(context.request, getStore(context.env), id);
}
