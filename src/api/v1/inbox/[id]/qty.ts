import { formatIDR, validateTier2QtyUpdate } from '../../../../../shared/policy-engine/router';
import { evaluatePreAction } from '../../../../core/preaction';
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

  const [item, system, { active }] = await Promise.all([
    store.getInboxItemById(itemId),
    store.getSystemState(),
    store.getPolicies(),
  ]);
  if (!item) {
    return errorResponse(404, 'ITEM_NOT_FOUND', 'Item Inbox tidak ditemukan.');
  }

  // P0 Hardening: larang non-Owner mengubah qty item Tier 3
  if ((item.baseTier === 3 || item.effectiveTier === 3) && auth.session.user.role !== 'Owner') {
    return errorResponse(
      403,
      'TIER3_OWNER_ONLY',
      'Akses ditolak: perubahan jumlah unit pada draf Tier 3 hanya boleh dilakukan oleh Owner.'
    );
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
  if (item.kind !== 'po') {
    return errorResponse(400, 'INVALID_QTY_UPDATE', 'Item ini bukan draf Purchase Order.');
  }

  const nextQty = validation.qty;
  const nextAmount = nextQty * item.unitPrice;
  const rollingAggregateIdr = await store.getSupplierRollingAggregate(
    item.supplier,
    active.aggregationWindowDays,
    item.id
  );
  const product = (await store.getProducts()).find((prod) => prod.sku === item.sku) ?? null;

  const outcome = evaluatePreAction({
    kind: 'po',
    policy: active,
    system,
    item,
    baseTier: item.baseTier,
    qty: nextQty,
    unitPrice: item.unitPrice,
    amountIdr: nextAmount,
    supplier: item.supplier,
    rollingAggregateIdr,
    snapshotUnitPrice: product?.supplierCostIdr ?? null,
  });
  const riskMeta = {
    risk_regulatory: outcome.risk.regulatory_impact.score,
    risk_proximity: outcome.risk.customer_proximity.score,
    risk_reversibility: outcome.risk.reversibility.score,
    risk_sensitivity: outcome.risk.data_sensitivity.score,
    risk_total: outcome.risk.total_score,
    scoring_version: outcome.risk.scoring_version,
    routing_reason: outcome.reason,
    gate_steps: outcome.steps.length,
    gate_latency_ms: Math.max(1, Math.round(outcome.latencyMs)),
    item_id: item.id,
    rule_version: active.version,
    model_id: item.modelId ?? 'mistralai/mistral-5-nano',
    prompt_version: item.promptVersion ?? 'seed-draft/v3',
  };

  if (outcome.decision === 'BLOCK') {
    const blockCode = outcome.blockCode ?? 'BLOCKED';
    await store.appendLedger({
      attribution: auth.session.user.name,
      attrCode: auth.session.user.role === 'Owner' ? 'owner' : 'staff',
      eventType: 'blocked',
      action: `EDIT_QTY_BLOCKED (${item.id})`,
      detailTitle: `Edit Qty Diblokir: ${item.sku}`,
      verdict: `Diblokir (${blockCode})`,
      verdictTone: 'tier3',
      diff: {
        removed: `qty_${item.unitLabel}: ${item.qty}`,
        added: `qty_${item.unitLabel}: ${nextQty} (gate BLOCKED ${blockCode})`,
      },
      meta: riskMeta,
      actionId: item.id,
      ruleVersionId: active.version,
      tier: outcome.tier,
      tierBefore: previousTier,
      tierAfter: outcome.tier,
      decision: 'BLOCKED',
      reason: outcome.reason,
      amountIdr: nextAmount,
      modelId: item.modelId ?? 'mistralai/mistral-5-nano',
      promptVersion: item.promptVersion ?? 'seed-draft/v3',
    });
    const status = blockCode === 'BLOCKED_PAUSED' ? 423 : 400;
    return errorResponse(status, blockCode, outcome.reason);
  }

  const computedTier: 2 | 3 = outcome.tier === 3 ? 3 : 2;
  const nextTier: 2 | 3 = Math.max(item.baseTier, computedTier) as 2 | 3;
  const expiresAtIso =
    nextTier === 3
      ? new Date(Date.now() + active.tier3TtlHours * 60 * 60 * 1000).toISOString()
      : null;

  const escalatedToTier3 = previousTier === 2 && nextTier === 3;
  const committed = await store.commitInboxQty({
    id: itemId,
    qty: nextQty,
    expiresAtIso,
    expectedStatus: 'pending',
    ledger: {
      attribution: auth.session.user.role,
      attrCode: auth.session.user.role === 'Owner' ? 'owner' : 'staff',
      eventType: 'pre_action_check',
      action: `EDIT_QTY (${item.id}) - ${item.title}`,
      detailTitle: `Edit Jumlah Unit ${item.sku ?? item.id}`,
      verdict: escalatedToTier3 ? 'Tier 3 (Eskalasi)' : `Tier ${nextTier} Diperbarui`,
      verdictTone: escalatedToTier3 ? 'tier3' : 'tier2',
      diff: {
        removed: `qty_${item.unitLabel}: ${item.qty} (${formatIDR(item.subtotalIdr)})`,
        added: `qty_${item.unitLabel}: ${nextQty} (${formatIDR(nextAmount)})`,
      },
      meta: riskMeta,
      actionId: item.id,
      ruleVersionId: active.version,
      tier: nextTier,
      tierBefore: previousTier,
      tierAfter: nextTier,
      decision: 'EDITED',
      reason: outcome.reason,
      amountIdr: nextAmount,
      modelId: item.modelId ?? 'mistralai/mistral-5-nano',
      promptVersion: item.promptVersion ?? 'seed-draft/v3',
    },
  });
  if (!committed || committed.item.kind !== 'po') {
    return errorResponse(404, 'ITEM_NOT_FOUND', 'Item PO tidak ditemukan.');
  }
  const updated = committed.item;

  return jsonResponse({
    ok: true,
    item: updated,
    previousTier,
    escalatedToTier3,
    message: escalatedToTier3
      ? `Nominal ${formatIDR(updated.subtotalIdr)} melewati ambang Tier 3! Draf otomatis diekskalasi ke antrean Owner (TTL ${active.tier3TtlHours} jam).`
      : `Jumlah unit diperbarui menjadi ${updated.qty} ${updated.unitLabel} (${formatIDR(updated.subtotalIdr)}).`,
  });
}

export async function onRequestPatch(context: PagesContext<{ id: string }>): Promise<Response> {
  const id = context.params.id ?? '';
  return handleInboxQty(context.request, getStore(context.env), id);
}
