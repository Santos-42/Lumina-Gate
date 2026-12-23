import { evaluatePreActionCheck, makeIdempotencyKey } from './guardrail';
import { appendLedger } from './ledger';
import { addHoursWibIso, nowWibIso, safeParseJson } from './time';
import type {
  ActionRow,
  ActionStatus,
  ActionType,
  CustomerRow,
  IntentStructured,
  IntentThresholds,
  IntentVersionRow,
  PreActionResult,
  ProductRow,
  Role,
  SystemStateRow,
  ToolPermissions,
} from './types';

export async function getSystemState(db: D1Database): Promise<SystemStateRow> {
  const row = await db
    .prepare('SELECT * FROM system_state WHERE id = 1')
    .first<SystemStateRow>();
  if (!row) throw new Error('system_state belum terinisialisasi');
  return row;
}

export async function getActiveIntent(db: D1Database): Promise<{
  row: IntentVersionRow;
  structured: IntentStructured;
  thresholds: IntentThresholds;
  permissions: ToolPermissions;
}> {
  const row = await db
    .prepare("SELECT * FROM intent_versions WHERE status = 'active' LIMIT 1")
    .first<IntentVersionRow>();
  if (!row) throw new Error('Tidak ada versi intent aktif');

  return {
    row,
    structured: safeParseJson<IntentStructured>(row.structured_json, {
      allowed_actions: [],
      blocked_actions: [],
      po_approval_policy: 'custom',
      summary: '',
    }),
    thresholds: safeParseJson<IntentThresholds>(row.thresholds_json, {
      po_tier2_max_idr: 5000000,
      rolling_window_days: 7,
      tier3_ttl_hours: 24,
      auto_pause_after_consecutive_blocks: 3,
      promo_requires_consent: true,
      allow_external_send: false,
    }),
    permissions: safeParseJson<ToolPermissions>(row.tool_permissions_json, {
      read_inventory: true,
      get_sales_velocity: true,
      check_customer_consent_status: true,
      draft_purchase_order: true,
      draft_customer_message: true,
      send_external_message: false,
    }),
  };
}

export async function denyRbac(
  db: D1Database,
  role: Role,
  actorId: string,
  endpoint: string,
  actionId: string | null,
  reason: string
): Promise<void> {
  await appendLedger(db, {
    actor_type: role,
    actor_id: actorId,
    event_type: 'RBAC_DENIED',
    action_id: actionId,
    decision: 'blocked_403',
    reason,
    payload: { endpoint, role },
  });
}

export async function registerBlockOutcome(
  db: D1Database,
  state: SystemStateRow,
  thresholds: IntentThresholds,
  reason: string,
  actorId: string
): Promise<{ auto_paused_now: boolean; consecutive_blocks: number }> {
  const nextBlocks = state.consecutive_blocks + 1;
  const now = nowWibIso();
  const shouldPause = nextBlocks >= thresholds.auto_pause_after_consecutive_blocks;

  await db
    .prepare(
      `UPDATE system_state
       SET consecutive_blocks = ?,
           auto_paused = ?,
           pause_reason = ?,
           updated_by = ?,
           updated_at = ?
       WHERE id = 1`
    )
    .bind(
      nextBlocks,
      shouldPause ? 1 : state.auto_paused,
      shouldPause
        ? `${nextBlocks} pelanggaran pra-aksi beruntun. Terakhir: ${reason}`
        : state.pause_reason,
      'system',
      now
    )
    .run();

  if (shouldPause && state.auto_paused === 0) {
    await appendLedger(db, {
      actor_type: 'system',
      actor_id: 'guardrail-engine',
      event_type: 'AUTO_PAUSED',
      decision: 'paused',
      reason: `Agen dihentikan otomatis setelah ${nextBlocks} blokir beruntun. Wajib pengakuan Owner untuk lanjut.`,
      payload: { consecutive_blocks: nextBlocks, triggered_by: actorId, last_reason: reason },
    });
  }

  return { auto_paused_now: shouldPause && state.auto_paused === 0, consecutive_blocks: nextBlocks };
}

export async function resetConsecutiveBlocks(db: D1Database): Promise<void> {
  await db
    .prepare(
      `UPDATE system_state SET consecutive_blocks = 0, updated_by = 'system', updated_at = ? WHERE id = 1`
    )
    .bind(nowWibIso())
    .run();
}

export type PipelineExecutionResult = {
  deduplicated: boolean;
  action: ActionRow | null;
  check: PreActionResult | null;
};

export async function executePipeline(
  db: D1Database,
  params: {
    type: ActionType;
    actorId: string;
    actorType: 'ai' | 'system';
    modelId: string | null;
    promptVersion: string | null;
    explanation: string;
    payload: Record<string, unknown>;
    amount_idr: number;
    qty?: number;
    product?: ProductRow | null;
    supplier_id?: string | null;
    customer?: CustomerRow | null;
    message_purpose?: 'promo' | 'txn';
    is_proactive_campaign?: boolean;
    recipient_count?: number;
    send_external?: boolean;
    idempotencyParts: string[];
    custom_created_at?: string;
    custom_expires_at?: string;
  }
): Promise<PipelineExecutionResult> {
  const state = await getSystemState(db);
  const intent = await getActiveIntent(db);
  const now = params.custom_created_at ?? nowWibIso();
  const idempotencyKey = await makeIdempotencyKey(params.idempotencyParts);

  const existing = await db
    .prepare('SELECT * FROM actions WHERE idempotency_key = ?')
    .bind(idempotencyKey)
    .first<ActionRow>();
  if (existing) {
    return {
      deduplicated: true,
      action: existing,
      check: null,
    };
  }

  const check = await evaluatePreActionCheck(db, state, intent.permissions, intent.thresholds, {
    type: params.type,
    payload: params.payload,
    amount_idr: params.amount_idr,
    qty: params.qty,
    product: params.product,
    supplier_id: params.supplier_id,
    customer: params.customer,
    message_purpose: params.message_purpose,
    is_proactive_campaign: params.is_proactive_campaign,
    recipient_count: params.recipient_count,
    send_external: params.send_external,
    now_iso: now,
  });

  const actionId = `act_${crypto.randomUUID().slice(0, 8)}`;
  const status: ActionStatus =
    check.decision === 'BLOCK'
      ? 'BLOCKED'
      : check.decision === 'TIER1'
        ? 'TIER1_EXECUTED'
        : check.decision === 'TIER2'
          ? 'TIER2_PENDING'
          : 'TIER3_PENDING';

  const expiresAt =
    status === 'TIER3_PENDING'
      ? params.custom_expires_at ?? addHoursWibIso(now, intent.thresholds.tier3_ttl_hours)
      : null;

  await db
    .prepare(
      `INSERT INTO actions (
        id, type, supplier_id, customer_id, payload_json, amount_idr, tier, status,
        risk_json, explanation, rule_version_id, model_id, prompt_version, base_version_id,
        idempotency_key, review_opened_at, expires_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
    )
    .bind(
      actionId,
      params.type,
      params.supplier_id ?? null,
      params.customer?.id ?? null,
      JSON.stringify(params.payload),
      params.amount_idr,
      check.tier,
      status,
      JSON.stringify({
        ...check.risk,
        check_steps: check.steps,
        latency_ms: check.latency_ms,
        rolling_aggregate_idr: check.rolling_aggregate_idr,
      }),
      params.explanation,
      intent.row.id,
      params.modelId,
      params.promptVersion,
      intent.row.id,
      idempotencyKey,
      expiresAt,
      now,
      now
    )
    .run();

  await appendLedger(db, {
    ts: now,
    actor_type: check.decision === 'BLOCK' ? 'system' : params.actorType,
    actor_id: check.decision === 'BLOCK' ? 'guardrail-engine' : params.actorId,
    event_type:
      check.decision === 'BLOCK'
        ? 'PRE_ACTION_BLOCKED'
        : check.decision === 'TIER1'
          ? 'TIER1_EXECUTED'
          : 'TASK_QUEUED',
    action_id: actionId,
    rule_version_id: intent.row.id,
    tier: check.tier,
    tier_after: check.tier,
    decision: check.block_code ?? status,
    reason: check.reason,
    amount_idr: params.amount_idr,
    payload: params.payload,
    model_id: params.modelId,
    prompt_version: params.promptVersion,
  });

  if (check.decision === 'BLOCK' && check.block_counts_for_autopause) {
    await registerBlockOutcome(db, state, intent.thresholds, check.reason, params.actorId);
  } else if (check.decision === 'TIER1') {
    await resetConsecutiveBlocks(db);
  }

  const saved = await db
    .prepare('SELECT * FROM actions WHERE id = ?')
    .bind(actionId)
    .first<ActionRow>();
  return { deduplicated: false, action: saved, check };
}