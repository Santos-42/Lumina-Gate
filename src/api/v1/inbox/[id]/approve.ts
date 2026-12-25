import { formatIDR, resolveEditAttribution } from '../../../../../shared/policy-engine/router';
import { evaluatePreAction } from '../../../../core/preaction';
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
  if (!item) {
    return errorResponse(404, 'ITEM_NOT_FOUND', 'Item tidak tersedia untuk disetujui.');
  }

  // G-09: idempotensi retry — persetujuan berulang mengembalikan hasil yang sama, bukan eksekusi ganda.
  if (item.status === 'approved') {
    const { entries } = await store.getLedgerEntries();
    const actionRef =
      entries.find((e) => e.actionId === item.id && e.decision === 'APPROVED') ??
      entries.find((e) => e.meta?.item_id === item.id);
    return jsonResponse({
      ok: true,
      idempotent: true,
      item,
      actionRef: { itemId: item.id, status: item.status, ledgerRowNo: actionRef?.rowNo ?? null },
      message: `${item.title} sudah disetujui sebelumnya (idempoten, tidak dieksekusi ulang).`,
    });
  }
  if (item.status !== 'pending') {
    return errorResponse(404, 'ITEM_NOT_PENDING', 'Item tidak tersedia untuk disetujui.');
  }

  // SEC-01: Otorisasi RBAC Tier 3 ditegakkan di server (sebelum gerbang kartu terbuka).
  if (item.effectiveTier === 3 && auth.session.user.role !== 'Owner') {
    const nominalText = item.kind === 'po' ? ` (${formatIDR(item.subtotalIdr)})` : '';
    // G-10: percobaan RBAC terlarang dicatat sebagai telemetri keamanan di ledger.
    await store.appendLedger({
      attribution: auth.session.user.name,
      attrCode: 'staff',
      eventType: 'blocked',
      action: `FORBIDDEN_RBAC (${item.id})`,
      detailTitle: `Percobaan Persetujuan Tier 3 Terlarang oleh ${auth.session.user.role}`,
      verdict: 'Akses Ditolak (403)',
      verdictTone: 'tier3',
      diff: {
        removed: `actor_role: ${auth.session.user.role}`,
        added: 'required_role: Owner (Tier 3 terkunci)',
      },
      meta: {
        security_event: 'forbidden_tier3',
        actor_role: auth.session.user.role,
        item_id: item.id,
        tier: item.effectiveTier,
        rule_version: active.version,
      },
      actionId: item.id,
      ruleVersionId: active.version,
      tier: item.effectiveTier,
      tierBefore: item.effectiveTier,
      tierAfter: item.effectiveTier,
      decision: 'BLOCKED_FORBIDDEN_RBAC',
      reason: 'Tier 3 hanya boleh disetujui oleh Owner.',
      amountIdr: item.kind === 'po' ? item.subtotalIdr : null,
      modelId: item.modelId ?? 'meta/muse-ember-1.1',
      promptVersion: item.promptVersion ?? 'seed-draft/v3',
    });
    return errorResponse(
      403,
      'FORBIDDEN_TIER3_OWNER_ONLY',
      `Akses ditolak: transaksi Tier 3${nominalText} hanya boleh disetujui oleh Owner.`
    );
  }

  // G-12: TTL Tier 3 — kedaluwarsa berarti gugur aman, tidak pernah dieksekusi.
  if (
    item.effectiveTier === 3 &&
    item.expiresAtIso &&
    Date.parse(item.expiresAtIso) <= Date.now()
  ) {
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
    return errorResponse(
      409,
      'EXPIRED_SAFE',
      'Batas waktu persetujuan Tier 3 telah berakhir. Tugas gugur aman dan tidak dieksekusi.'
    );
  }

  // G-11: kartu alasan Tier 3 wajib dibuka Owner sebelum tombol setuju berlaku.
  if (item.effectiveTier === 3 && !item.reviewOpenedAtIso) {
    return errorResponse(
      409,
      'CARD_NOT_OPENED',
      'Kartu alasan Tier 3 wajib dibuka terlebih dahulu sebelum menyetujui.'
    );
  }

  const consent = item.kind === 'message' ? await store.getConsentById(item.customerId) : null;
  const editedText =
    item.kind === 'message' &&
    typeof parsed.data.editedText === 'string' &&
    parsed.data.editedText.trim()
      ? parsed.data.editedText.trim()
      : undefined;
  const draftText = item.kind === 'message' ? editedText ?? item.messageText : undefined;
  const rollingAggregateIdr =
    item.kind === 'po'
      ? await store.getSupplierRollingAggregate(
          item.supplier,
          active.aggregationWindowDays,
          item.id
        )
      : 0;
  const product =
    item.kind === 'po'
      ? (await store.getProducts()).find((prod) => prod.sku === item.sku) ?? null
      : null;

  // Gerbang pre-action deterministik 9 langkah (MD §9) + skor GAIE.
  const outcome = evaluatePreAction({
    kind: item.kind === 'po' ? 'po' : 'message',
    policy: active,
    system,
    item,
    baseTier: item.baseTier,
    qty: item.kind === 'po' ? item.qty : undefined,
    unitPrice: item.kind === 'po' ? item.unitPrice : undefined,
    amountIdr: item.kind === 'po' ? item.subtotalIdr : 0,
    purpose: item.kind === 'message' ? item.purpose : undefined,
    draftText,
    supplier: item.kind === 'po' ? item.supplier : undefined,
    consent,
    rollingAggregateIdr,
    snapshotUnitPrice: product?.supplierCostIdr ?? null,
  });
  const ledgerModelId = item.modelId ?? 'meta/muse-ember-1.1';
  const ledgerPromptVersion = item.promptVersion ?? 'seed-draft/v3';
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
    model_id: ledgerModelId,
    prompt_version: ledgerPromptVersion,
    ...(item.idempotencyKey ? { idempotency_key: item.idempotencyKey } : {}),
  };

  if (outcome.decision === 'BLOCK') {
    const blockCode = outcome.blockCode ?? 'BLOCKED';
    const blockDiff = {
      removed: `status: PENDING (Tier ${item.effectiveTier})`,
      added: `gate_decision: BLOCKED (${blockCode})`,
    };
    await store.appendLedger({
      attribution: 'Sistem Gate',
      attrCode: 'system',
      eventType: 'blocked',
      action: `PRE_ACTION_BLOCKED (${item.id})`,
      detailTitle: `Blokir Pre-Action: ${item.title}`,
      verdict: `Diblokir (${blockCode})`,
      verdictTone: 'tier3',
      diff: blockDiff,
      meta: riskMeta,
      actionId: item.id,
      ruleVersionId: active.version,
      tier: item.effectiveTier,
      tierBefore: item.effectiveTier,
      tierAfter: item.effectiveTier,
      decision: 'BLOCKED',
      reason: outcome.reason,
      amountIdr: item.kind === 'po' ? item.subtotalIdr : null,
      payloadMaskedJson: JSON.stringify(blockDiff),
      modelId: ledgerModelId,
      promptVersion: ledgerPromptVersion,
    });
    if (outcome.blockCountsForAutopause) {
      const nextBlocks = system.consecutiveBlocks + 1;
      const autoPaused = nextBlocks >= system.maxConsecutiveBlocks;
      await store.updateSystemState({
        consecutiveBlocks: nextBlocks,
        autoPaused,
        blockedConsentCount: blockCode.startsWith('BLOCKED_CONSENT') || blockCode === 'BLOCKED_NO_CONSENT' || blockCode === 'BLOCKED_OPTED_OUT'
          ? system.blockedConsentCount + 1
          : system.blockedConsentCount,
        blockedToolCount: blockCode === 'BLOCKED_TOOL_FORBIDDEN' ? system.blockedToolCount + 1 : system.blockedToolCount,
        consentAlertText: blockCode.startsWith('BLOCKED_') ? outcome.reason : system.consentAlertText,
      });
    }
    const status = blockCode === 'BLOCKED_PAUSED' ? 423 : 409;
    return errorResponse(status, blockCode, outcome.reason);
  }

  // Draf Tier 2 dapat naik kelas saat gerbang menilai risiko Tier 3.
  if (outcome.tier === 3 && item.effectiveTier < 3) {
    await store.appendLedger({
      attribution: 'Sistem Gate',
      attrCode: 'system',
      eventType: 'blocked',
      action: `TASK_ESCALATED_TIER3 (${item.id})`,
      detailTitle: `Eskalasi Tier 3: ${item.title}`,
      verdict: 'Naik Tier 3',
      verdictTone: 'tier3',
      diff: { removed: `tier: ${item.effectiveTier}`, added: 'tier: 3 (menunggu Owner)' },
      meta: riskMeta,
      actionId: item.id,
      ruleVersionId: active.version,
      tier: 3,
      tierBefore: item.effectiveTier,
      tierAfter: 3,
      decision: 'ESCALATED_TIER3',
      reason: outcome.reason,
      amountIdr: item.kind === 'po' ? item.subtotalIdr : null,
      modelId: ledgerModelId,
      promptVersion: ledgerPromptVersion,
    });
    return errorResponse(
      409,
      'ESCALATED_TIER3',
      'Gerbang pra-aksi menilai aksi ini Tier 3. Owner harus meninjau ulang; Staf tidak dapat menyetujui.'
    );
  }

  const updated = await store.updateInboxResolution(itemId, 'approved', {
    messageText: item.kind === 'message' ? editedText : undefined,
  });
  if (!updated) {
    return errorResponse(
      409,
      'ALREADY_PROCESSED',
      'Item ini sudah diproses oleh permintaan paralel lain.'
    );
  }

  await store.updateSystemState({
    consecutiveBlocks: 0,
    tier3Count: item.effectiveTier === 3 ? system.tier3Count + 1 : system.tier3Count,
    tier2Count: item.effectiveTier === 2 ? system.tier2Count + 1 : system.tier2Count,
  });

  // BUG-03 fix: atribusi edit Tier 2 mengikuti role aktual ('AI + Edit Owner' vs 'AI + Edit Staf')
  const messageEdited =
    item.kind === 'message' &&
    editedText !== undefined &&
    editedText !== item.messageText.trim();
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
    meta: riskMeta,
    actionId: item.id,
    ruleVersionId: active.version,
    tier: item.effectiveTier,
    tierBefore: item.effectiveTier,
    tierAfter: item.effectiveTier,
    decision: 'APPROVED',
    reason: outcome.reason,
    amountIdr: item.kind === 'po' ? item.subtotalIdr : null,
    payloadMaskedJson: JSON.stringify(diff),
    modelId: ledgerModelId,
    promptVersion: ledgerPromptVersion,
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
