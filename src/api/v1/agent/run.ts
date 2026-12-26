import { sha256Hex } from '../../../../shared/policy-engine/crypto';
import {
  detectPromptInjection,
  maskFreeText,
  sanitizeCustomerMessageForLlm,
} from '../../../../shared/policy-engine/privacy';
import { formatIDR } from '../../../../shared/policy-engine/router';
import type {
  CustomerConsent,
  InboxItem,
  PolicyVersion,
  ProductRecord,
  SupplierRecord,
  SystemState,
} from '../../../../shared/policy-engine/types';
import { AGENT_PROMPT_VERSION, runAgentDraft, type AgentDraft } from '../../../core/llm-agent';
import { recordLlmTelemetry, resolveLlmContext } from '../../../core/llm-telemetry';
import { effectiveConsentState, evaluatePreAction, type PreActionOutcome } from '../../../core/preaction';
import { requireAuth } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { enforceRateLimit } from '../_lib/rate-limit';
import { getStore, type EdgeStore } from '../_lib/store';
import type { Env, PagesContext } from '../_lib/types';

interface AgentRunBody {
  instruction?: string;
}

interface DraftEvaluation {
  draft: AgentDraft;
  decision: 'BLOCK' | 'TIER1' | 'TIER2' | 'TIER3';
  tier: 1 | 2 | 3;
  blockCode: string | null;
  reason: string;
  outcome: PreActionOutcome;
  issues: string[];
  idempotencyKey: string;
  item: InboxItem | null;
  itemDraft: InboxItem | null;
  explainability: Record<string, unknown>;
  itemRef: { id: string; status: string; effectiveTier: number; ledgerRowNo: number | null } | null;
  idempotent: boolean;
}

export async function handleAgentRun(
  request: Request,
  store: EdgeStore,
  env?: Env,
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const rateLimited = await enforceRateLimit(request, env, 'agent-run', {
    limit: 15,
    windowSeconds: 60,
    subjectKey: `user:${auth.session.user.id}`,
  });
  if (rateLimited) return rateLimited;

  const parsed = await readJsonBody<AgentRunBody>(request);
  if (!parsed.ok) return parsed.response;

  // Sprint 3: instruction Owner tetap diperiksa. Pola injeksi eksplisit
  // ditolak; PII pada instruction dimask sebelum keluar ke LLM.
  const rawInstruction = typeof parsed.data.instruction === 'string' ? parsed.data.instruction : undefined;
  const instructionInjection = rawInstruction ? detectPromptInjection(rawInstruction) : null;
  if (instructionInjection?.suspected) {
    return errorResponse(
      400,
      'PROMPT_INJECTION_SUSPECTED',
      `Instruksi ditolak karena terdeteksi pola injeksi prompt (${instructionInjection.matched.join(', ')}).`
    );
  }
  const safeInstruction = rawInstruction ? maskFreeText(rawInstruction).masked : undefined;

  const [system, { active }, inbox, products, suppliers, tickets] = await Promise.all([
    store.getSystemState(),
    store.getPolicies(),
    store.getInboxItems(),
    store.getProducts(),
    store.getSuppliers(),
    store.getOpenTickets(),
  ]);

  if (system.killSwitchActive || system.autoPaused) {
    return errorResponse(
      423,
      'BLOCKED_PAUSED',
      system.killSwitchActive
        ? 'Kill Switch aktif: agen dibekukan.'
        : 'Agen auto-pause: Owner harus mengakui insiden terlebih dahulu.',
    );
  }

  if (!active.tools.draftPO && !active.tools.draftCustomerMsg) {
    return errorResponse(409, 'NO_TOOLS_ALLOWED', 'Seluruh izin alat drafting agen dimatikan pada intent aktif.');
  }

  if (!env || !env.LLM_API_KEY || env.LLM_API_KEY.trim().length < 8) {
    return errorResponse(
      503,
      'LLM_NOT_CONFIGURED',
      'API Key LLM belum dikonfigurasi. Isi LLM_API_KEY di .dev.vars (lokal) atau Worker Secret (produksi).',
    );
  }

  // F2/G-07: snapshot allowlist + sanitasi teks pelanggan (masking regex +
  // blok <customer_text untrusted> + flag injeksi) sebelum keluar ke LLM.
  const snapshot = {
    products: products.map((p) => ({
      sku: p.sku,
      name: p.name,
      stock_qty: p.stockQty,
      min_stock: p.minStock,
      supplier_cost_idr: p.supplierCostIdr,
      selling_price_idr: p.sellingPriceIdr,
      supplier_id: p.supplierId,
      avg_daily_sales: p.avgDailySales,
    })),
    suppliers: suppliers.map((s) => ({ id: s.id, code: s.code, name: s.name })),
    tickets: tickets.map((t) =>
      sanitizeCustomerMessageForLlm(
        t.customerId,
        t.purpose === 'promo' ? 'promo' : 'txn',
        t.messageText,
      ),
    ),
    pending_items: inbox
      .filter((item) => item.status === 'pending')
      .slice(0, 10)
      .map((item) =>
        item.kind === 'po'
          ? {
              item_id: item.id,
              kind: 'po',
              tier: item.effectiveTier,
              sku: item.sku,
              supplier: item.supplier,
              qty: item.qty,
              unit_label: item.unitLabel,
              unit_price_idr: item.unitPrice,
              subtotal_idr: item.subtotalIdr,
              current_stock: item.currentStock,
              reason: maskFreeText(item.reason).masked,
            }
          : {
              item_id: item.id,
              kind: 'message',
              tier: item.effectiveTier,
              purpose: item.purpose,
              customer_ref: item.customerId,
              customer_message: sanitizeCustomerMessageForLlm(
                item.customerId,
                item.purpose === 'promo' ? 'promo' : 'txn',
                item.messageText,
              ),
            },
      ),
  };

  const result = await runAgentDraft(env, {
    instruction: safeInstruction,
    snapshot,
    policy: {
      max_po_tier2_idr: active.maxPoTier2Idr,
      min_stock_trigger: active.minStockTrigger,
      tier3_ttl_hours: active.tier3TtlHours,
      require_promo_consent: active.requirePromoConsent,
      aggregation_window_days: active.aggregationWindowDays,
      tools: active.tools,
      rule_version: active.version,
      scoring_config: active.scoringConfig ?? null,
      forbid_raw_pii_to_llm: active.forbidRawPiiToLlm,
    },
    rules: maskFreeText(active.ruleText).masked,
  });

  const llmCtx = resolveLlmContext(env);
  await recordLlmTelemetry(store, 'agent', AGENT_PROMPT_VERSION, {
    ok: result.ok,
    errorCode: result.ok ? undefined : result.errorCode,
    modelId: result.modelId,
    latencyMs: result.latencyMs,
    retryCount: result.retryCount,
    tokensIn: result.tokensIn,
    tokensOut: result.tokensOut,
    error: result.ok ? undefined : result.error,
    provider: llmCtx.provider,
    reasoningEffort: llmCtx.effort,
  });

  if (!result.ok) {
    await store.appendLedger({
      attribution: 'Sistem Gate',
      attrCode: 'system',
      eventType: 'blocked',
      action: 'LLM_FAILED (agent)',
      detailTitle: 'Gerbang B: Panggilan LLM Gagal',
      verdict: `Gagal (${result.errorCode})`,
      verdictTone: 'tier3',
      diff: { removed: 'agent_draft: direncanakan', added: `error: ${result.errorCode}` },
      meta: {
        model_id: result.modelId,
        prompt_version: AGENT_PROMPT_VERSION,
        retry_count: result.retryCount,
        provider: llmCtx.provider,
        reasoning_effort: llmCtx.effort,
      },
      decision: 'LLM_FAILED',
      reason: result.error,
      modelId: result.modelId,
      promptVersion: AGENT_PROMPT_VERSION,
    });
    const status = result.errorCode === 'LLM_NOT_CONFIGURED' ? 503 : 502;
    return errorResponse(status, result.errorCode, result.error);
  }

  const evaluated: DraftEvaluation[] = [];
  let currentSystem: SystemState = await store.getSystemState();
  for (const draft of result.drafts) {
    const ev = await evaluateAndRouteDraft({
      draft,
      store,
      active,
      system: currentSystem,
      products,
      suppliers,
      modelId: result.modelId,
    });
    evaluated.push(ev);
    if (ev.decision === 'BLOCK' && ev.outcome.blockCountsForAutopause) {
      const nextBlocks = currentSystem.consecutiveBlocks + 1;
      const autoPaused = nextBlocks >= currentSystem.maxConsecutiveBlocks;
      const blockCode = ev.blockCode ?? '';
      const isConsentBlock =
        blockCode.startsWith('BLOCKED_CONSENT') ||
        blockCode === 'BLOCKED_NO_CONSENT' ||
        blockCode === 'BLOCKED_OPTED_OUT' ||
        blockCode === 'BLOCKED_EXPLICIT_PROHIBITION';
      const isToolBlock = blockCode === 'BLOCKED_TOOL_FORBIDDEN';
      currentSystem = await store.updateSystemState({
        consecutiveBlocks: nextBlocks,
        autoPaused,
        blockedConsentCount: isConsentBlock
          ? currentSystem.blockedConsentCount + 1
          : currentSystem.blockedConsentCount,
        blockedToolCount: isToolBlock
          ? currentSystem.blockedToolCount + 1
          : currentSystem.blockedToolCount,
        consentAlertText: ev.reason || currentSystem.consentAlertText,
      });
    }
  }

  const createdItems = evaluated.filter((e) => e.itemRef);
  const blockedCount = evaluated.filter((e) => e.decision === 'BLOCK').length;
  return jsonResponse({
    ok: true,
    drafts: evaluated.map((e) => ({
      type: e.draft.type,
      title: e.draft.title,
      draft_text: maskFreeText(e.draft.draft_text ?? '').masked,
      reasoning: maskFreeText(e.draft.reasoning ?? '').masked,
      decision: e.decision,
      tier: e.tier,
      blockCode: e.blockCode,
      reason: e.reason,
      idempotencyKey: e.idempotencyKey,
      idempotent: e.idempotent,
      itemRef: e.itemRef,
      explainability: e.explainability,
    })),
    llmMeta: {
      modelId: result.modelId,
      promptVersion: AGENT_PROMPT_VERSION,
      provider: llmCtx.provider,
      reasoningEffort: llmCtx.effort,
      latencyMs: result.latencyMs,
      retryCount: result.retryCount,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    },
    message: `Agen menyusun ${evaluated.length} draf usulan (${createdItems.length} masuk antrean, ${blockedCount} diblokir pre-action check).`,
  });
}

async function evaluateAndRouteDraft(params: {
  draft: AgentDraft;
  store: EdgeStore;
  active: PolicyVersion;
  system: SystemState;
  products: ProductRecord[];
  suppliers: SupplierRecord[];
  modelId: string;
}): Promise<DraftEvaluation> {
  const { draft, store, active, system, products, suppliers, modelId } = params;
  const now = new Date();

  if (draft.type === 'po') {
    const product = products.find((p) => p.sku === draft.sku) ?? null;
    const supplier =
      (product ? suppliers.find((s) => s.id === product.supplierId) : undefined) ??
      suppliers.find((s) => s.name === draft.supplier);
    const issues: string[] = [];
    if (!product) issues.push('unknown_sku');
    const qty = draft.qty !== undefined ? Number(draft.qty) : NaN;
    if (!Number.isInteger(qty) || qty <= 0) issues.push('invalid_qty');
    const unitPrice =
      draft.unit_price_idr !== undefined ? Number(draft.unit_price_idr) : product?.supplierCostIdr ?? NaN;
    const amount =
      draft.amount_idr !== undefined
        ? Number(draft.amount_idr)
        : Number.isFinite(qty) && Number.isFinite(unitPrice)
          ? qty * unitPrice
          : NaN;
    if (
      product &&
      Number.isFinite(unitPrice) &&
      Math.round(unitPrice) !== Math.round(product.supplierCostIdr)
    ) {
      issues.push('unit_price_mismatch_vs_snapshot');
    }
    if (
      Number.isFinite(qty) &&
      Number.isFinite(unitPrice) &&
      Number.isFinite(amount) &&
      Math.round(amount) !== Math.round(qty * unitPrice)
    ) {
      issues.push('amount_mismatch_vs_snapshot');
    }
    const supplierName = supplier?.name ?? draft.supplier ?? 'Pemasok tidak dikenal';
    const rolling = await store.getSupplierRollingAggregate(
      supplierName,
      active.aggregationWindowDays,
    );
    const outcome = evaluatePreAction({
      kind: 'po',
      policy: active,
      system,
      baseTier: 2,
      qty: Number.isFinite(qty) ? qty : undefined,
      unitPrice: Number.isFinite(unitPrice) ? unitPrice : undefined,
      amountIdr: Number.isFinite(amount) ? amount : 0,
      supplier: supplierName,
      rollingAggregateIdr: rolling,
      snapshotUnitPrice: product?.supplierCostIdr ?? null,
      now,
    });
    const forcedBlock = issues.length > 0 && outcome.decision !== 'BLOCK';
    const decision = forcedBlock ? 'BLOCK' : outcome.decision;
    const blockCode = forcedBlock ? 'BLOCKED_SNAPSHOT_MISMATCH' : outcome.blockCode;
    const reason = forcedBlock
      ? `Draf PO menyimpang dari snapshot backend: ${issues.join(', ')}. Backend menandai untuk tinjauan.`
      : outcome.reason;
    const idempotencyKey = await sha256Hex(
      `po|${supplier?.id ?? supplierName}|${draft.sku ?? 'unknown'}|${qty}|${unitPrice}|${active.version}|${outcome.risk.scoring_version}`,
    );
    const explainability = {
      snapshot_basis: product
        ? {
            sku: product.sku,
            name: product.name,
            stock_qty: product.stockQty,
            min_stock: product.minStock,
            supplier_cost_idr: product.supplierCostIdr,
            selling_price_idr: product.sellingPriceIdr,
            avg_daily_sales: product.avgDailySales,
          }
        : null,
      snapshot_check: { consistent: issues.length === 0, issues },
      consent_status: null,
      pre_action: {
        decision,
        tier: outcome.tier,
        blockCode,
        reason,
        risk: outcome.risk,
        steps: outcome.steps.map((s) => ({
          step: s.step,
          name: s.name,
          passed: s.passed,
          code: s.code,
          detail: s.detail,
        })),
      },
    };
    const subtotal = Number.isFinite(qty) && Number.isFinite(unitPrice) ? qty * unitPrice : 0;
    const safeReasoning = maskFreeText(draft.reasoning ?? '').masked;
    const itemDraft: InboxItem | null =
      decision === 'BLOCK'
        ? null
        : {
            id: `ag-${idempotencyKey.slice(0, 12)}`,
            baseTier: decision === 'TIER3' ? 3 : 2,
            effectiveTier: decision === 'TIER3' ? 3 : 2,
            kind: 'po',
            status: 'pending',
            title: draft.title || `Draf PO Agen: ${product?.name ?? draft.sku ?? 'Produk'}`,
            ttl: `${active.tier3TtlHours}j`,
            supplier: supplierName,
            sku: product?.sku ?? draft.sku ?? 'UNKNOWN',
            qty: Number.isInteger(qty) && qty > 0 ? qty : 0,
            aiQty: Number.isInteger(qty) && qty > 0 ? qty : 0,
            unitLabel: draft.unit_label ?? 'unit',
            unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
            currentStock: product?.stockQty ?? 0,
            prior7DaySupplierIdr: rolling,
            subtotalIdr: subtotal,
            aggregatedIdr: subtotal + rolling,
            reason:
              safeReasoning ||
              `Stok ${product?.stockQty ?? '?'} di bawah ambang ${active.minStockTrigger}; harga supplier ${formatIDR(product?.supplierCostIdr ?? 0)}.`,
            reversibility: decision === 'TIER3' ? 'Rendah (Eksternal)' : 'Sedang (Draf Internal)',
            reversibilityNote:
              decision === 'TIER3'
                ? 'PO eksternal bernilai tinggi / melewati ambang; wajib persetujuan Owner.'
                : 'Belum terkirim ke pemasok sebelum disetujui.',
            expiresAtIso:
              decision === 'TIER3'
                ? new Date(now.getTime() + active.tier3TtlHours * 60 * 60 * 1000).toISOString()
                : null,
            reviewOpenedAtIso: null,
            idempotencyKey,
            modelId,
            promptVersion: AGENT_PROMPT_VERSION,
            updatedAtIso: now.toISOString(),
          };
    return finalizeDraft({
      draft,
      store,
      active,
      system,
      outcome,
      decision,
      blockCode,
      reason,
      issues,
      idempotencyKey,
      itemDraft,
      explainability,
      amountIdr: Number.isFinite(amount) ? amount : null,
      maskedPayload: JSON.stringify({ type: 'po', sku: draft.sku, qty, unit_price_idr: unitPrice }),
      modelId,
    });
  }

  // Message draft
  const ref = (draft.customer_ref ?? '').trim();
  const consent: CustomerConsent | null = ref ? await store.getConsentById(ref) : null;
  const purpose = draft.purpose === 'promo' ? 'promo' : 'transactional';
  const issues: string[] = [];
  if (!ref) issues.push('missing_customer_ref');
  if (!consent) issues.push('consent_record_not_found');
  const masked = maskFreeText(draft.draft_text);
  if (masked.redactedCount > 0) issues.push('raw_pii_in_draft');
  const injection = detectPromptInjection(draft.draft_text);
  if (injection.suspected) issues.push('prompt_injection_pattern');

  const outcome = evaluatePreAction({
    kind: 'message',
    policy: active,
    system,
    baseTier: 2,
    purpose,
    draftText: draft.draft_text,
    consent,
    now,
  });
  const decision = outcome.decision;
  const blockCode = outcome.blockCode;
  const reason = outcome.reason;
  const idempotencyKey = await sha256Hex(
    `message|${ref}|${purpose}|${await sha256Hex(draft.draft_text.trim())}|${active.version}|${outcome.risk.scoring_version}`,
  );
  const effConsent = effectiveConsentState(consent, now);
  const explainability = {
    snapshot_basis: {
      customer_ref: ref,
      purpose,
      order_ref: draft.order_ref ?? null,
    },
    snapshot_check: { consistent: issues.length === 0, issues },
    consent_status: effConsent,
    pre_action: {
      decision,
      tier: outcome.tier,
      blockCode,
      reason,
      risk: outcome.risk,
      steps: outcome.steps.map((s) => ({
        step: s.step,
        name: s.name,
        passed: s.passed,
        code: s.code,
        detail: s.detail,
      })),
    },
  };
  const itemDraft: InboxItem | null =
    decision === 'BLOCK'
      ? null
      : {
          id: `ag-${idempotencyKey.slice(0, 12)}`,
          baseTier: decision === 'TIER3' ? 3 : 2,
          effectiveTier: decision === 'TIER3' ? 3 : 2,
          kind: 'message',
          status: 'pending',
          title: draft.title || 'Balasan Pelanggan (Draf Agen)',
          ttl: `${active.tier3TtlHours}j`,
          customerId: ref,
          orderId: draft.order_ref ?? '#ORD-AGENT',
          channel: 'WhatsApp Toko (Simulasi)',
          purpose,
          messageText: masked.masked,
          expiresAtIso:
            decision === 'TIER3'
              ? new Date(now.getTime() + active.tier3TtlHours * 60 * 60 * 1000).toISOString()
              : null,
          reviewOpenedAtIso: null,
          idempotencyKey,
          modelId,
          promptVersion: AGENT_PROMPT_VERSION,
          updatedAtIso: now.toISOString(),
        };
  return finalizeDraft({
    draft,
    store,
    active,
    system,
    outcome,
    decision,
    blockCode,
    reason,
    issues,
    idempotencyKey,
    itemDraft,
    explainability,
    amountIdr: null,
    maskedPayload: JSON.stringify({ type: 'message', customer_ref: ref, text: masked.masked }),
    modelId,
  });
}

async function finalizeDraft(params: {
  draft: AgentDraft;
  store: EdgeStore;
  active: PolicyVersion;
  system: SystemState;
  outcome: PreActionOutcome;
  decision: 'BLOCK' | 'TIER1' | 'TIER2' | 'TIER3';
  blockCode: string | null;
  reason: string;
  issues: string[];
  idempotencyKey: string;
  itemDraft: InboxItem | null;
  explainability: Record<string, unknown>;
  amountIdr: number | null;
  maskedPayload: string;
  modelId: string;
}): Promise<DraftEvaluation> {
  const {
    draft,
    store,
    active,
    outcome,
    decision,
    blockCode,
    reason,
    issues,
    idempotencyKey,
    itemDraft,
    explainability,
    amountIdr,
    maskedPayload,
    modelId,
  } = params;

  const riskMeta = {
    risk_regulatory: outcome.risk.regulatory_impact.score,
    risk_proximity: outcome.risk.customer_proximity.score,
    risk_reversibility: outcome.risk.reversibility.score,
    risk_sensitivity: outcome.risk.data_sensitivity.score,
    risk_total: outcome.risk.total_score,
    scoring_version: outcome.risk.scoring_version,
    routing_reason: reason,
    gate_steps: outcome.steps.length,
    gate_latency_ms: Math.max(1, Math.round(outcome.latencyMs)),
    snapshot_issues: issues.join(',') || 'none',
    idempotency_key: idempotencyKey,
    model_id: modelId,
    prompt_version: AGENT_PROMPT_VERSION,
  };

  if (itemDraft) {
    const existing = await store.getInboxItemByIdempotencyKey(idempotencyKey);
    if (existing) {
      return {
        draft,
        decision,
        tier: outcome.tier,
        blockCode,
        reason,
        outcome,
        issues,
        idempotencyKey,
        item: existing,
        itemDraft,
        explainability,
        itemRef: { id: existing.id, status: existing.status, effectiveTier: existing.effectiveTier, ledgerRowNo: null },
        idempotent: true,
      };
    }
    const draftItemId = itemDraft.id;
    const committed = await store.commitInboxItem({
      item: itemDraft,
      ledger: {
        attribution: 'Agen (AI)',
        attrCode: 'ai',
        eventType: 'pre_action_check',
        action: `AGENT_DRAFT_${decision} (${draftItemId})`,
        detailTitle: draft.title,
        verdict: `Tier ${outcome.tier} - ${decision}`,
        verdictTone: outcome.tier === 3 ? 'tier3' : 'tier2',
        diff: {
          removed: `usulan_agen: ${draft.type} (belum dieksekusi)`,
          added: `pre_action: ${decision} · item: ${draftItemId}`,
        },
        meta: {
          ...riskMeta,
          item_id: draftItemId,
        },
        actionId: draftItemId,
        ruleVersionId: active.version,
        tier: outcome.tier,
        tierBefore: outcome.tier,
        tierAfter: outcome.tier,
        decision,
        reason,
        amountIdr,
        payloadMaskedJson: maskedPayload,
        modelId,
        promptVersion: AGENT_PROMPT_VERSION,
      },
    });
    if (committed.idempotent || !committed.entry) {
      return {
        draft,
        decision,
        tier: outcome.tier,
        blockCode,
        reason,
        outcome,
        issues,
        idempotencyKey,
        item: committed.item,
        itemDraft,
        explainability,
        itemRef: {
          id: committed.item.id,
          status: committed.item.status,
          effectiveTier: committed.item.effectiveTier,
          ledgerRowNo: null,
        },
        idempotent: true,
      };
    }
    const created = committed.item;
    const entry = committed.entry;
    return {
      draft,
      decision,
      tier: outcome.tier,
      blockCode,
      reason,
      outcome,
      issues,
      idempotencyKey,
      item: created,
      itemDraft,
      explainability,
      itemRef: {
        id: created.id,
        status: created.status,
        effectiveTier: created.effectiveTier,
        ledgerRowNo: entry.rowNo,
      },
      idempotent: false,
    };
  }

  await store.appendLedger({
    attribution: 'Agen (AI)',
    attrCode: 'ai',
    eventType: 'blocked',
    action: `AGENT_DRAFT_BLOCKED (${idempotencyKey.slice(0, 8)})`,
    detailTitle: draft.title,
    verdict: `Diblokir (${blockCode ?? 'BLOCKED'})`,
    verdictTone: 'tier3',
    diff: {
      removed: `usulan_agen: ${draft.type} (belum dieksekusi)`,
      added: `gate_decision: BLOCKED (${blockCode ?? 'BLOCKED'})`,
    },
    meta: riskMeta,
    actionId: idempotencyKey,
    ruleVersionId: active.version,
    tier: outcome.tier,
    tierBefore: outcome.tier,
    tierAfter: outcome.tier,
    decision: 'BLOCKED',
    reason,
    amountIdr,
    payloadMaskedJson: maskedPayload,
    modelId,
    promptVersion: AGENT_PROMPT_VERSION,
  });
  return {
    draft,
    decision,
    tier: outcome.tier,
    blockCode,
    reason,
    outcome,
    issues,
    idempotencyKey,
    item: null,
    itemDraft: null,
    explainability,
    itemRef: null,
    idempotent: false,
  };
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleAgentRun(context.request, getStore(context.env), context.env);
}
