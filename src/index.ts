import { Hono, type Context } from 'hono';
import {
  denyRbac,
  executePipeline,
  getActiveIntent,
  getSystemState,
  registerBlockOutcome,
  resetConsecutiveBlocks,
} from './engine';
import { crossCheckIntentNumbers, evaluatePreActionCheck } from './guardrail';
import { appendLedger, verifyLedgerChain } from './ledger';
import {
  compileIntentWithLlm,
  isLlmKeyConfigured,
  runAgentWithToolCalling,
} from './llm';
import { maskFreeText, sanitizeCustomerMessageForLlm } from './privacy';
import {
  SEED_CUSTOMERS,
  SEED_INTENT,
  SEED_PRODUCTS,
  SEED_SUPPLIERS,
  SEED_SYSTEM_TIME,
  SEED_TICKETS,
  SEED_USERS,
} from './seed-data';
import {
  addHoursWibIso,
  formatRupiah,
  nowWibIso,
  safeParseJson,
  wibDayBucket,
} from './time';
import type {
  ActionRow,
  ActionStatus,
  Bindings,
  CustomerRow,
  CustomerTicketRow,
  IntentStructured,
  IntentThresholds,
  LedgerEntryRow,
  ProductRow,
  Role,
  SupplierRow,
  ToolPermissions,
} from './types';

type AppCtx = Context<{ Bindings: Bindings }>;
const app = new Hono<{ Bindings: Bindings }>();

function getRole(c: AppCtx): { role: Role; actorId: string } {
  const header = (c.req.header('X-Demo-Role') ?? '').trim().toLowerCase();
  if (header === 'owner') return { role: 'owner', actorId: 'usr_owner' };
  return { role: 'staff', actorId: 'usr_staff' };
}

async function readJsonBody<T>(c: AppCtx): Promise<T | null> {
  try {
    return (await c.req.json()) as T;
  } catch {
    return null;
  }
}

function maskCustomerForUi(c: CustomerRow, nowIso: string) {
  let consentStatus: 'active_promo' | 'txn_only' | 'no_consent' | 'expired' | 'opted_out' | 'redacted' =
    'no_consent';
  if (c.redacted_at) consentStatus = 'redacted';
  else if (c.opted_out_at) consentStatus = 'opted_out';
  else if (!c.consent_source || !c.consent_granted_at) consentStatus = 'no_consent';
  else if (!c.consent_expires_at || Date.parse(c.consent_expires_at) < Date.parse(nowIso)) {
    consentStatus = 'expired';
  } else if (c.consent_promo === 1) consentStatus = 'active_promo';
  else if (c.consent_txn === 1) consentStatus = 'txn_only';

  return {
    id: c.id,
    display_label: c.redacted_at ? '[REDACTED]' : `Pelanggan ${c.id}`,
    consent_promo: c.consent_promo === 1,
    consent_txn: c.consent_txn === 1,
    consent_source: c.consent_source,
    consent_granted_at: c.consent_granted_at,
    consent_expires_at: c.consent_expires_at,
    opted_out_at: c.opted_out_at,
    redacted_at: c.redacted_at,
    consent_status: consentStatus,
  };
}

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

// ---------- Health & State ----------
app.get('/api/health', async (c) => {
  let dbOk = false;
  let ledgerCount = 0;
  try {
    const res = await c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM ledger_entries').first<{
      cnt: number;
    }>();
    dbOk = true;
    ledgerCount = Number(res?.cnt ?? 0);
  } catch {
    dbOk = false;
  }

  return c.json({
    ok: dbOk,
    service: 'lumina-gate',
    simulation: true,
    db_ok: dbOk,
    ledger_count: ledgerCount,
    timezone: 'Asia/Jakarta',
    llm_model: c.env.LLM_MODEL || 'unset',
    llm_key_configured: isLlmKeyConfigured(c.env.LLM_API_KEY),
  });
});

app.get('/api/state', async (c) => {
  const now = nowWibIso();
  const [state, intent, suppliers, products, customers, tickets] = await Promise.all([
    getSystemState(c.env.DB),
    getActiveIntent(c.env.DB),
    c.env.DB.prepare('SELECT id, code, name FROM suppliers ORDER BY id').all<
      Pick<SupplierRow, 'id' | 'code' | 'name'>
    >(),
    c.env.DB.prepare('SELECT * FROM products ORDER BY id').all<ProductRow>(),
    c.env.DB.prepare('SELECT * FROM customers ORDER BY id').all<CustomerRow>(),
    c.env.DB.prepare('SELECT * FROM customer_tickets ORDER BY id').all<CustomerTicketRow>(),
  ]);

  return c.json({
    ok: true,
    simulation: true,
    now_wib: now,
    system_state: state,
    intent: {
      id: intent.row.id,
      version_no: intent.row.version_no,
      raw_text: intent.row.raw_text,
      structured: intent.structured,
      thresholds: intent.thresholds,
      permissions: intent.permissions,
      activated_at: intent.row.activated_at,
    },
    suppliers: suppliers.results ?? [],
    products: products.results ?? [],
    customers: (customers.results ?? []).map((cust) => maskCustomerForUi(cust, now)),
    tickets: (tickets.results ?? []).map((t) => ({
      ...t,
      sanitized: sanitizeCustomerMessageForLlm(t.customer_id, t.purpose, t.message_text),
    })),
  });
});

// ---------- Intent (Parse + Activate) ----------
app.get('/api/intent/active', async (c) => {
  const intent = await getActiveIntent(c.env.DB);
  const history = await c.env.DB.prepare(
    'SELECT id, version_no, status, raw_text, created_by, created_at, activated_at, activated_by FROM intent_versions ORDER BY version_no DESC'
  ).all();

  return c.json({
    ok: true,
    active: {
      id: intent.row.id,
      version_no: intent.row.version_no,
      raw_text: intent.row.raw_text,
      structured: intent.structured,
      thresholds: intent.thresholds,
      permissions: intent.permissions,
      activated_at: intent.row.activated_at,
    },
    history: history.results ?? [],
  });
});

app.post('/api/intent/parse', async (c) => {
  const body = await readJsonBody<{ raw_text?: string }>(c);
  if (!body?.raw_text?.trim()) {
    return c.json({ ok: false, error: 'raw_text wajib diisi.' }, 400);
  }
  const result = await compileIntentWithLlm(c.env, c.env.DB, body.raw_text);
  const status = result.ok ? 200 : result.error_code === 'LLM_NOT_CONFIGURED' ? 503 : 502;
  return c.json(result, status);
});

app.post('/api/intent/activate', async (c) => {
  const { role, actorId } = getRole(c);
  if (role !== 'owner') {
    await denyRbac(
      c.env.DB,
      role,
      actorId,
      'POST /api/intent/activate',
      null,
      'Hanya Owner yang dapat mengaktifkan versi intent baru.'
    );
    return c.json({ ok: false, error: 'Hanya Owner yang dapat mengaktifkan intent.' }, 403);
  }

  const body = await readJsonBody<{
    raw_text?: string;
    structured?: IntentStructured;
    thresholds?: Partial<IntentThresholds>;
    permissions?: Partial<ToolPermissions>;
    force_override_warning?: boolean;
  }>(c);
  if (!body?.raw_text?.trim()) {
    return c.json({ ok: false, error: 'raw_text wajib diisi.' }, 400);
  }

  const current = await getActiveIntent(c.env.DB);
  const nextThresholds: IntentThresholds = {
    po_tier2_max_idr: Number(body.thresholds?.po_tier2_max_idr ?? current.thresholds.po_tier2_max_idr),
    rolling_window_days: Number(body.thresholds?.rolling_window_days ?? current.thresholds.rolling_window_days),
    tier3_ttl_hours: Number(body.thresholds?.tier3_ttl_hours ?? current.thresholds.tier3_ttl_hours),
    auto_pause_after_consecutive_blocks: Number(
      body.thresholds?.auto_pause_after_consecutive_blocks ??
        current.thresholds.auto_pause_after_consecutive_blocks
    ),
    promo_requires_consent: Boolean(
      body.thresholds?.promo_requires_consent ?? current.thresholds.promo_requires_consent
    ),
    allow_external_send: Boolean(
      body.thresholds?.allow_external_send ?? current.thresholds.allow_external_send
    ),
  };

  if (
    !Number.isFinite(nextThresholds.po_tier2_max_idr) ||
    nextThresholds.po_tier2_max_idr <= 0
  ) {
    return c.json({ ok: false, error: 'Ambang nominal PO harus > 0.' }, 400);
  }

  const xcheck = crossCheckIntentNumbers(body.raw_text, nextThresholds.po_tier2_max_idr);
  if (!xcheck.ok && !body.force_override_warning) {
    await appendLedger(c.env.DB, {
      actor_type: 'system',
      actor_id: 'intent-validator',
      event_type: 'INTENT_NUMBER_MISMATCH',
      rule_version_id: current.row.id,
      decision: 'blocked',
      reason: xcheck.reason ?? 'Ketidakcocokan angka pada teks vs konfirmasi.',
      payload: {
        found_amounts_idr: xcheck.foundAmounts,
        confirmed_max_idr: nextThresholds.po_tier2_max_idr,
      },
    });
    return c.json(
      {
        ok: false,
        code: 'NUMBER_MISMATCH',
        error: xcheck.reason,
        found_amounts_idr: xcheck.foundAmounts,
      },
      400
    );
  }

  const nextPermissions: ToolPermissions = {
    read_inventory: Boolean(body.permissions?.read_inventory ?? current.permissions.read_inventory),
    get_sales_velocity: Boolean(
      body.permissions?.get_sales_velocity ?? current.permissions.get_sales_velocity
    ),
    check_customer_consent_status: Boolean(
      body.permissions?.check_customer_consent_status ??
        current.permissions.check_customer_consent_status
    ),
    draft_purchase_order: Boolean(
      body.permissions?.draft_purchase_order ?? current.permissions.draft_purchase_order
    ),
    draft_customer_message: Boolean(
      body.permissions?.draft_customer_message ?? current.permissions.draft_customer_message
    ),
    send_external_message: Boolean(
      body.permissions?.send_external_message ?? current.permissions.send_external_message
    ),
  };

  const nextStructured: IntentStructured = body.structured ?? current.structured;
  const maxVer = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(version_no), 0) AS max_no FROM intent_versions'
  ).first<{ max_no: number }>();
  const nextNo = Number(maxVer?.max_no ?? 0) + 1;
  const nextId = `intent-v${nextNo}`;
  const now = nowWibIso();

  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE intent_versions SET status = 'archived' WHERE status = 'active'"),
    c.env.DB.prepare(
      `INSERT INTO intent_versions (
        id, version_no, raw_text, structured_json, thresholds_json, tool_permissions_json,
        status, created_by, created_at, activated_at, activated_by
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`
    ).bind(
      nextId,
      nextNo,
      body.raw_text.trim(),
      JSON.stringify(nextStructured),
      JSON.stringify(nextThresholds),
      JSON.stringify(nextPermissions),
      actorId,
      now,
      now,
      actorId
    ),
  ]);

  await appendLedger(c.env.DB, {
    actor_type: 'owner',
    actor_id: actorId,
    event_type: 'INTENT_ACTIVATED',
    rule_version_id: nextId,
    decision: 'activated',
    reason: `Versi intent ${nextId} diaktifkan dengan ambang PO ${formatRupiah(nextThresholds.po_tier2_max_idr)}.`,
    payload: {
      thresholds: nextThresholds,
      permissions: nextPermissions,
      cross_check_override: Boolean(body.force_override_warning && !xcheck.ok),
    },
  });

  return c.json({
    ok: true,
    intent_id: nextId,
    version_no: nextNo,
    thresholds: nextThresholds,
    permissions: nextPermissions,
  });
});

// ---------- Agent Run (Multi-Step Tool Calling) ----------
app.post('/api/agent/run', async (c) => {
  const body = await readJsonBody<{ instruction?: string; ticket_ids?: string[] }>(c);
  const result = await runAgentWithToolCalling(c.env, c.env.DB, {
    instruction: body?.instruction,
    ticket_ids: Array.isArray(body?.ticket_ids) ? body!.ticket_ids!.map(String) : undefined,
  });
  const status = result.ok
    ? 200
    : result.error_code === 'BLOCKED_PAUSED'
      ? 423
      : result.error_code === 'LLM_NOT_CONFIGURED'
        ? 503
        : 502;
  return c.json(result, status);
});

app.get('/api/llm/logs', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM llm_calls ORDER BY ts DESC LIMIT 30'
  ).all();
  return c.json({ ok: true, logs: results ?? [] });
});

// ---------- Kill Switch & Auto-Pause Recovery ----------
app.post('/api/kill-switch', async (c) => {
  const { role, actorId } = getRole(c);
  if (role !== 'owner') {
    await denyRbac(
      c.env.DB,
      role,
      actorId,
      'POST /api/kill-switch',
      null,
      'Hanya Owner yang dapat mengendalikan Kill Switch atau me-resume auto-pause.'
    );
    return c.json({ ok: false, error: 'Hanya Owner yang diizinkan.' }, 403);
  }

  const body = await readJsonBody<{
    kill_switch_on?: boolean;
    acknowledge_auto_pause?: boolean;
    reason?: string;
  }>(c);
  const state = await getSystemState(c.env.DB);
  const now = nowWibIso();
  const nextKill =
    body?.kill_switch_on !== undefined ? (body.kill_switch_on ? 1 : 0) : state.kill_switch_on;
  const ackPause = Boolean(body?.acknowledge_auto_pause);
  const nextAutoPaused = ackPause ? 0 : state.auto_paused;
  const nextConsecutive = ackPause ? 0 : state.consecutive_blocks;
  const nextReason = ackPause ? null : body?.reason ?? state.pause_reason;

  await c.env.DB.prepare(
    `UPDATE system_state
     SET kill_switch_on = ?, auto_paused = ?, consecutive_blocks = ?, pause_reason = ?, updated_by = ?, updated_at = ?
     WHERE id = 1`
  )
    .bind(nextKill, nextAutoPaused, nextConsecutive, nextReason, actorId, now)
    .run();

  const eventType = ackPause
    ? 'AUTO_PAUSE_ACKNOWLEDGED'
    : nextKill === 1
      ? 'KILL_SWITCH_ON'
      : 'KILL_SWITCH_OFF';

  await appendLedger(c.env.DB, {
    actor_type: 'owner',
    actor_id: actorId,
    event_type: eventType,
    decision: nextKill === 1 ? 'paused' : 'resumed',
    reason:
      body?.reason ??
      (ackPause
        ? 'Owner mengakui insiden blokir dan mereset penghitung auto-pause.'
        : nextKill === 1
          ? 'Kill Switch diaktifkan oleh Owner.'
          : 'Kill Switch dimatikan oleh Owner.'),
    payload: {
      kill_switch_on: nextKill === 1,
      auto_paused: nextAutoPaused === 1,
      consecutive_blocks: nextConsecutive,
    },
  });

  return c.json({ ok: true, system_state: await getSystemState(c.env.DB) });
});

// ---------- Consent Revoke & UU PDP Pivot Redaction ----------
app.post('/api/consent/revoke', async (c) => {
  const { role, actorId } = getRole(c);
  const body = await readJsonBody<{ customer_id?: string; source?: string }>(c);
  if (!body?.customer_id || !body?.source?.trim()) {
    return c.json({ ok: false, error: 'customer_id dan source wajib diisi.' }, 400);
  }

  const customer = await c.env.DB.prepare('SELECT * FROM customers WHERE id = ?')
    .bind(body.customer_id)
    .first<CustomerRow>();
  if (!customer) return c.json({ ok: false, error: 'Pelanggan tidak ditemukan.' }, 404);

  const now = nowWibIso();
  await c.env.DB.prepare(
    'UPDATE customers SET consent_promo = 0, opted_out_at = ? WHERE id = ?'
  )
    .bind(now, customer.id)
    .run();

  await appendLedger(c.env.DB, {
    actor_type: role,
    actor_id: actorId,
    event_type: 'CONSENT_REVOKED',
    decision: 'revoked',
    reason: `Izin promosi ${customer.id} dicabut (sumber: ${body.source.trim()}).`,
    payload: { customer_ref: customer.id, source: body.source.trim() },
  });

  return c.json({ ok: true, customer_id: customer.id, opted_out_at: now });
});

app.post('/api/customers/:id/redact', async (c) => {
  const { role, actorId } = getRole(c);
  if (role !== 'owner') {
    await denyRbac(
      c.env.DB,
      role,
      actorId,
      'POST /api/customers/:id/redact',
      null,
      'Hanya Owner yang dapat menjalankan redaksi-poros UU PDP.'
    );
    return c.json({ ok: false, error: 'Hanya Owner yang diizinkan.' }, 403);
  }

  const customerId = c.req.param('id');
  const customer = await c.env.DB.prepare('SELECT * FROM customers WHERE id = ?')
    .bind(customerId)
    .first<CustomerRow>();
  if (!customer) return c.json({ ok: false, error: 'Pelanggan tidak ditemukan.' }, 404);

  const now = nowWibIso();
  const deadToken = `[REDACTED-${customerId}]`;
  await c.env.DB.prepare(
    `UPDATE customers
     SET name_internal = ?, phone_internal = ?, email_internal = ?,
         consent_promo = 0, consent_txn = 0, opted_out_at = ?, redacted_at = ?
     WHERE id = ?`
  )
    .bind(deadToken, deadToken, deadToken, now, now, customerId)
    .run();

  await appendLedger(c.env.DB, {
    actor_type: 'owner',
    actor_id: actorId,
    event_type: 'CUSTOMER_REDACTED',
    decision: 'redacted',
    reason: `Redaksi-poros UU PDP dijalankan untuk ${customerId}; PII diganti token mati tanpa merusak rantai audit.`,
    payload: { customer_ref: customerId, token: deadToken },
  });

  return c.json({ ok: true, customer_id: customerId, redacted_at: now });
});

// ---------- Tasks Queue & Human Controls ----------
app.get('/api/tasks', async (c) => {
  const tierParam = c.req.query('tier');
  const statusParam = c.req.query('status');
  const clauses: string[] = [];
  const binds: unknown[] = [];

  if (tierParam && ['1', '2', '3'].includes(tierParam)) {
    clauses.push('tier = ?');
    binds.push(Number(tierParam));
  }
  if (statusParam) {
    clauses.push('status = ?');
    binds.push(statusParam);
  }

  const sql = `SELECT * FROM actions ${clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''} ORDER BY created_at DESC`;
  const stmt = c.env.DB.prepare(sql);
  const { results } = binds.length
    ? await stmt.bind(...binds).all<ActionRow>()
    : await stmt.all<ActionRow>();

  return c.json({
    ok: true,
    tasks: (results ?? []).map((t) => ({
      ...t,
      payload: safeParseJson(t.payload_json, {}),
      risk: safeParseJson(t.risk_json, {}),
    })),
  });
});

app.post('/api/tasks/:id/open', async (c) => {
  const { role, actorId } = getRole(c);
  const id = c.req.param('id');
  const action = await c.env.DB.prepare('SELECT * FROM actions WHERE id = ?')
    .bind(id)
    .first<ActionRow>();
  if (!action) return c.json({ ok: false, error: 'Tugas tidak ditemukan.' }, 404);

  const now = nowWibIso();
  if (role === 'owner' && !action.review_opened_at) {
    await c.env.DB.prepare('UPDATE actions SET review_opened_at = ?, updated_at = ? WHERE id = ?')
      .bind(now, now, id)
      .run();
    await appendLedger(c.env.DB, {
      actor_type: 'owner',
      actor_id: actorId,
      event_type: 'REVIEW_CARD_OPENED',
      action_id: id,
      rule_version_id: action.rule_version_id,
      tier: action.tier,
      decision: 'opened',
      reason: 'Owner membuka kartu alasan sebelum menyetujui (mitigasi rubber-stamping G-11).',
      payload: { action_id: id },
    });
  }

  return c.json({
    ok: true,
    id,
    review_opened_at: role === 'owner' ? action.review_opened_at ?? now : action.review_opened_at,
  });
});

app.post('/api/tasks/:id/edit', async (c) => {
  const { role, actorId } = getRole(c);
  const id = c.req.param('id');
  const action = await c.env.DB.prepare('SELECT * FROM actions WHERE id = ?')
    .bind(id)
    .first<ActionRow>();
  if (!action) return c.json({ ok: false, error: 'Tugas tidak ditemukan.' }, 404);

  if (action.status === 'TIER3_PENDING' && role !== 'owner') {
    await denyRbac(
      c.env.DB,
      role,
      actorId,
      'POST /api/tasks/:id/edit',
      id,
      'Staf tidak diizinkan mengubah tugas Tier 3.'
    );
    return c.json({ ok: false, error: 'Hanya Owner yang dapat mengubah tugas Tier 3.' }, 403);
  }
  if (!['TIER2_PENDING', 'TIER3_PENDING'].includes(action.status)) {
    return c.json({ ok: false, error: `Status ${action.status} tidak dapat diedit.` }, 409);
  }

  const body = await readJsonBody<{ qty?: number; draft_text?: string }>(c);
  if (!body) return c.json({ ok: false, error: 'Body JSON tidak valid.' }, 400);

  const state = await getSystemState(c.env.DB);
  const intent = await getActiveIntent(c.env.DB);
  const oldPayload = safeParseJson<Record<string, unknown>>(action.payload_json, {});
  const nextPayload = { ...oldPayload };
  const diff: Record<string, { before: unknown; after: unknown }> = {};
  let nextAmount = action.amount_idr;
  let product: ProductRow | null = null;
  let qtyForCheck: number | undefined;

  if (action.type === 'po') {
    if (!Number.isInteger(body.qty) || (body.qty ?? 0) <= 0 || (body.qty ?? 0) > 10000) {
      return c.json({ ok: false, error: 'qty harus bilangan bulat 1..10000.' }, 400);
    }
    const productId = String(oldPayload.product_id ?? '');
    product = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?')
      .bind(productId)
      .first<ProductRow>();
    if (!product) return c.json({ ok: false, error: 'Produk tidak ditemukan.' }, 404);

    qtyForCheck = body.qty!;
    const oldQty = Number(oldPayload.qty ?? 0);
    nextAmount = qtyForCheck * product.supplier_cost_idr;
    nextPayload.qty = qtyForCheck;
    nextPayload.supplier_cost_idr = product.supplier_cost_idr;
    nextPayload.amount_idr = nextAmount;
    diff.qty = { before: oldQty, after: qtyForCheck };
    diff.amount_idr = { before: action.amount_idr, after: nextAmount };
  } else if (action.type === 'message') {
    if (!body.draft_text?.trim()) {
      return c.json({ ok: false, error: 'draft_text wajib diisi.' }, 400);
    }
    const maskedDraft = maskFreeText(body.draft_text.trim()).masked;
    diff.draft_text = { before: oldPayload.draft_text ?? '', after: maskedDraft };
    nextPayload.draft_text = maskedDraft;
  } else {
    return c.json({ ok: false, error: 'Rekap internal tidak mendukung edit.' }, 400);
  }

  let customer: CustomerRow | null = null;
  if (action.customer_id) {
    customer = await c.env.DB.prepare('SELECT * FROM customers WHERE id = ?')
      .bind(action.customer_id)
      .first<CustomerRow>();
  }

  const recheck = await evaluatePreActionCheck(c.env.DB, state, intent.permissions, intent.thresholds, {
    type: action.type,
    payload: nextPayload,
    amount_idr: nextAmount,
    qty: qtyForCheck,
    product,
    supplier_id: action.supplier_id,
    customer,
    message_purpose: (oldPayload.purpose as 'promo' | 'txn' | undefined) ?? 'promo',
    is_proactive_campaign: Boolean(oldPayload.is_proactive_campaign),
    recipient_count: Number(oldPayload.recipient_count ?? 1),
    exclude_action_id: action.id,
  });

  if (recheck.decision === 'BLOCK') {
    await appendLedger(c.env.DB, {
      actor_type: role,
      actor_id: actorId,
      event_type: 'TASK_EDIT_BLOCKED',
      action_id: action.id,
      rule_version_id: intent.row.id,
      tier_before: action.tier,
      tier_after: action.tier,
      decision: recheck.block_code ?? 'BLOCKED',
      reason: `Edit ditolak dan draf dikembalikan ke versi sah terakhir: ${recheck.reason}`,
      amount_idr: nextAmount,
      payload: nextPayload,
      diff,
    });
    return c.json({ ok: false, code: recheck.block_code, error: recheck.reason, check: recheck }, 400);
  }

  const now = nowWibIso();
  const nextStatus: ActionStatus = recheck.tier === 3 ? 'TIER3_PENDING' : 'TIER2_PENDING';
  const escalated = action.tier === 2 && recheck.tier === 3;
  const expiresAt =
    nextStatus === 'TIER3_PENDING'
      ? action.expires_at ?? addHoursWibIso(now, intent.thresholds.tier3_ttl_hours)
      : null;

  await c.env.DB.prepare(
    `UPDATE actions
     SET payload_json = ?, amount_idr = ?, tier = ?, status = ?, risk_json = ?,
         review_opened_at = ?, expires_at = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(
      JSON.stringify(nextPayload),
      nextAmount,
      recheck.tier,
      nextStatus,
      JSON.stringify({
        ...recheck.risk,
        check_steps: recheck.steps,
        latency_ms: recheck.latency_ms,
        rolling_aggregate_idr: recheck.rolling_aggregate_idr,
      }),
      escalated ? null : action.review_opened_at,
      expiresAt,
      now,
      action.id
    )
    .run();

  await appendLedger(c.env.DB, {
    actor_type: role,
    actor_id: actorId,
    event_type: escalated ? 'TASK_EDITED_ESCALATED_TIER3' : 'TASK_EDITED',
    action_id: action.id,
    rule_version_id: intent.row.id,
    tier: recheck.tier,
    tier_before: action.tier,
    tier_after: recheck.tier,
    decision: escalated ? 'escalated_tier3' : 'recheck_passed',
    reason: escalated
      ? `Edit menyebabkan nominal/agregat melewati ambang -> naik ke Tier 3 (menunggu Owner). ${recheck.reason}`
      : `Edit lolos pre-action check ulang pada Tier ${recheck.tier}.`,
    amount_idr: nextAmount,
    payload: nextPayload,
    diff,
    model_id: action.model_id,
    prompt_version: action.prompt_version,
  });

  const updated = await c.env.DB.prepare('SELECT * FROM actions WHERE id = ?')
    .bind(action.id)
    .first<ActionRow>();

  return c.json({
    ok: true,
    escalated_to_tier3: escalated,
    tier_before: action.tier,
    tier_after: recheck.tier,
    action: updated,
    check: recheck,
  });
});

app.post('/api/tasks/:id/approve', async (c) => {
  const { role, actorId } = getRole(c);
  const id = c.req.param('id');
  const action = await c.env.DB.prepare('SELECT * FROM actions WHERE id = ?')
    .bind(id)
    .first<ActionRow>();
  if (!action) return c.json({ ok: false, error: 'Tugas tidak ditemukan.' }, 404);

  if (!['TIER2_PENDING', 'TIER3_PENDING'].includes(action.status)) {
    return c.json({ ok: false, error: `Status ${action.status} tidak dapat disetujui.` }, 409);
  }

  if (action.tier === 3 && role !== 'owner') {
    await denyRbac(
      c.env.DB,
      role,
      actorId,
      'POST /api/tasks/:id/approve',
      id,
      'Percobaan persetujuan Tier 3 oleh Staf ditolak backend (403).'
    );
    return c.json({ ok: false, error: 'Hanya Owner yang dapat menyetujui tugas Tier 3.' }, 403);
  }

  const now = nowWibIso();
  if (action.tier === 3 && action.expires_at && Date.parse(action.expires_at) <= Date.parse(now)) {
    await c.env.DB.prepare("UPDATE actions SET status = 'EXPIRED_SAFE', updated_at = ? WHERE id = ?")
      .bind(now, id)
      .run();
    await appendLedger(c.env.DB, {
      actor_type: 'system',
      actor_id: 'ttl-watcher',
      event_type: 'TIER3_EXPIRED_SAFE_DEFAULT',
      action_id: id,
      rule_version_id: action.rule_version_id,
      tier: 3,
      decision: 'expired_safe',
      reason: `TTL Tier 3 berakhir (${action.expires_at}). Tugas gugur aman tanpa dieksekusi.`,
      amount_idr: action.amount_idr,
      payload: safeParseJson(action.payload_json, {}),
    });
    return c.json(
      { ok: false, code: 'EXPIRED_SAFE', error: 'TTL Tier 3 telah habis (gugur aman).' },
      409
    );
  }

  if (action.tier === 3 && !action.review_opened_at) {
    return c.json(
      { ok: false, code: 'CARD_NOT_OPENED', error: 'Kartu alasan Tier 3 wajib dibuka terlebih dahulu.' },
      409
    );
  }

  const state = await getSystemState(c.env.DB);
  const intent = await getActiveIntent(c.env.DB);
  const payload = safeParseJson<Record<string, unknown>>(action.payload_json, {});
  let product: ProductRow | null = null;
  let qtyForCheck: number | undefined;
  let customer: CustomerRow | null = null;

  if (action.type === 'po') {
    product = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?')
      .bind(String(payload.product_id ?? ''))
      .first<ProductRow>();
    qtyForCheck = Number(payload.qty ?? 0);
  }
  if (action.customer_id) {
    customer = await c.env.DB.prepare('SELECT * FROM customers WHERE id = ?')
      .bind(action.customer_id)
      .first<CustomerRow>();
  }

  const recheck = await evaluatePreActionCheck(c.env.DB, state, intent.permissions, intent.thresholds, {
    type: action.type,
    payload,
    amount_idr: action.amount_idr,
    qty: qtyForCheck,
    product,
    supplier_id: action.supplier_id,
    customer,
    message_purpose: (payload.purpose as 'promo' | 'txn' | undefined) ?? 'promo',
    is_proactive_campaign: Boolean(payload.is_proactive_campaign),
    recipient_count: Number(payload.recipient_count ?? 1),
    exclude_action_id: id,
    now_iso: now,
  });

  if (recheck.decision === 'BLOCK') {
    await c.env.DB.prepare("UPDATE actions SET status = 'BLOCKED', updated_at = ? WHERE id = ?")
      .bind(now, id)
      .run();
    await appendLedger(c.env.DB, {
      actor_type: 'system',
      actor_id: 'guardrail-engine',
      event_type: 'PRE_ACTION_BLOCKED',
      action_id: id,
      rule_version_id: intent.row.id,
      tier: action.tier,
      decision: recheck.block_code ?? 'BLOCKED',
      reason: `Eksekusi gagal re-check saat persetujuan: ${recheck.reason}`,
      amount_idr: action.amount_idr,
      payload,
    });
    if (recheck.block_counts_for_autopause) {
      await registerBlockOutcome(c.env.DB, state, intent.thresholds, recheck.reason, actorId);
    }
    return c.json({ ok: false, code: recheck.block_code, error: recheck.reason }, 409);
  }

  if (action.tier === 2 && recheck.tier === 3) {
    await c.env.DB.prepare(
      `UPDATE actions SET tier = 3, status = 'TIER3_PENDING', review_opened_at = NULL, expires_at = ?, updated_at = ? WHERE id = ?`
    )
      .bind(addHoursWibIso(now, intent.thresholds.tier3_ttl_hours), now, id)
      .run();
    await appendLedger(c.env.DB, {
      actor_type: 'system',
      actor_id: 'guardrail-engine',
      event_type: 'TASK_ESCALATED_TIER3',
      action_id: id,
      rule_version_id: intent.row.id,
      tier: 3,
      tier_before: 2,
      tier_after: 3,
      decision: 'escalated_tier3',
      reason: `Saat persetujuan, agregat terbaru menembus ambang -> naik ke Tier 3. ${recheck.reason}`,
      amount_idr: action.amount_idr,
      payload,
    });
    return c.json(
      { ok: false, code: 'ESCALATED_TIER3', error: 'Tugas naik ke Tier 3 karena agregat terbaru melewati ambang.' },
      409
    );
  }

  await c.env.DB.prepare("UPDATE actions SET status = 'EXECUTED', updated_at = ? WHERE id = ?")
    .bind(now, id)
    .run();
  await resetConsecutiveBlocks(c.env.DB);

  await appendLedger(c.env.DB, {
    actor_type: role,
    actor_id: actorId,
    event_type: 'TASK_APPROVED_EXECUTED',
    action_id: id,
    rule_version_id: intent.row.id,
    tier: action.tier,
    decision: 'executed_simulation',
    reason: `Disetujui oleh ${role.toUpperCase()} dan dijalankan dalam mode SIMULASI.`,
    amount_idr: action.amount_idr,
    payload: { ...payload, simulation: true },
    model_id: action.model_id,
    prompt_version: action.prompt_version,
  });

  return c.json({ ok: true, id, status: 'EXECUTED', simulation: true });
});

app.post('/api/tasks/:id/reject', async (c) => {
  const { role, actorId } = getRole(c);
  const id = c.req.param('id');
  const action = await c.env.DB.prepare('SELECT * FROM actions WHERE id = ?')
    .bind(id)
    .first<ActionRow>();
  if (!action) return c.json({ ok: false, error: 'Tugas tidak ditemukan.' }, 404);

  if (action.tier === 3 && role !== 'owner') {
    await denyRbac(
      c.env.DB,
      role,
      actorId,
      'POST /api/tasks/:id/reject',
      id,
      'Hanya Owner yang dapat menolak Tier 3.'
    );
    return c.json({ ok: false, error: 'Hanya Owner yang dapat menolak tugas Tier 3.' }, 403);
  }
  if (!['TIER2_PENDING', 'TIER3_PENDING'].includes(action.status)) {
    return c.json({ ok: false, error: `Status ${action.status} tidak dapat ditolak.` }, 409);
  }

  const body = await readJsonBody<{ reason?: string }>(c);
  if (!body?.reason?.trim()) {
    return c.json({ ok: false, error: 'Alasan penolakan wajib diisi.' }, 400);
  }

  const now = nowWibIso();
  await c.env.DB.prepare("UPDATE actions SET status = 'REJECTED', updated_at = ? WHERE id = ?")
    .bind(now, id)
    .run();

  await appendLedger(c.env.DB, {
    actor_type: role,
    actor_id: actorId,
    event_type: 'TASK_REJECTED',
    action_id: id,
    rule_version_id: action.rule_version_id,
    tier: action.tier,
    decision: 'rejected',
    reason: body.reason.trim(),
    amount_idr: action.amount_idr,
    payload: safeParseJson(action.payload_json, {}),
  });

  return c.json({ ok: true, id, status: 'REJECTED' });
});

app.post('/api/tasks/:id/rollback', async (c) => {
  const { role, actorId } = getRole(c);
  const id = c.req.param('id');
  const action = await c.env.DB.prepare('SELECT * FROM actions WHERE id = ?')
    .bind(id)
    .first<ActionRow>();
  if (!action) return c.json({ ok: false, error: 'Tugas tidak ditemukan.' }, 404);

  if (action.type !== 'recap' || action.tier !== 1 || action.status !== 'TIER1_EXECUTED') {
    await appendLedger(c.env.DB, {
      actor_type: role,
      actor_id: actorId,
      event_type: 'ROLLBACK_DENIED',
      action_id: id,
      rule_version_id: action.rule_version_id,
      tier: action.tier,
      decision: 'denied',
      reason: 'Rollback ditolak: hanya aksi internal Tier 1 yang berstatus TIER1_EXECUTED yang bersifat reversibel.',
      payload: { type: action.type, tier: action.tier, status: action.status },
    });
    return c.json(
      { ok: false, error: 'Rollback hanya diizinkan untuk rekap internal Tier 1.' },
      400
    );
  }

  const now = nowWibIso();
  await c.env.DB.prepare("UPDATE actions SET status = 'ROLLED_BACK', updated_at = ? WHERE id = ?")
    .bind(now, id)
    .run();

  await appendLedger(c.env.DB, {
    actor_type: role,
    actor_id: actorId,
    event_type: 'TIER1_ROLLED_BACK',
    action_id: id,
    rule_version_id: action.rule_version_id,
    tier: 1,
    decision: 'rolled_back',
    reason: 'Rekap internal Tier 1 dibatalkan (rollback deterministik).',
    payload: safeParseJson(action.payload_json, {}),
  });

  return c.json({ ok: true, id, status: 'ROLLED_BACK' });
});

// ---------- Scope Ledger & Dashboard ----------
app.get('/api/ledger', async (c) => {
  const actorFilter = c.req.query('actor_type');
  const eventFilter = c.req.query('event_type');
  const limitRaw = Number(c.req.query('limit') ?? 100);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.floor(limitRaw)), 500) : 100;

  const clauses: string[] = [];
  const binds: unknown[] = [];
  if (actorFilter) {
    clauses.push('actor_type = ?');
    binds.push(actorFilter);
  }
  if (eventFilter) {
    clauses.push('event_type = ?');
    binds.push(eventFilter);
  }
  const sql = `SELECT * FROM ledger_entries ${clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''} ORDER BY seq DESC LIMIT ?`;
  const { results } = await c.env.DB.prepare(sql)
    .bind(...binds, limit)
    .all<LedgerEntryRow>();

  return c.json({ ok: true, entries: results ?? [] });
});

app.get('/api/ledger/verify', async (c) => {
  const result = await verifyLedgerChain(c.env.DB);
  return c.json({ ok: true, ...result });
});

app.get('/api/ledger/export', async (c) => {
  const { role, actorId } = getRole(c);
  if (role !== 'owner') {
    await denyRbac(
      c.env.DB,
      role,
      actorId,
      'GET /api/ledger/export',
      null,
      'Hanya Owner yang dapat mengekspor evidence artifact.'
    );
    return c.json({ ok: false, error: 'Hanya Owner yang dapat mengekspor bukti audit.' }, 403);
  }

  const format = (c.req.query('format') ?? 'json').toLowerCase();
  const [verify, intent, rowsRes] = await Promise.all([
    verifyLedgerChain(c.env.DB),
    getActiveIntent(c.env.DB),
    c.env.DB.prepare('SELECT * FROM ledger_entries ORDER BY seq ASC').all<LedgerEntryRow>(),
  ]);
  const entries = rowsRes.results ?? [];

  if (format === 'csv') {
    const header = [
      'seq',
      'ts',
      'actor_type',
      'actor_id',
      'event_type',
      'action_id',
      'rule_version_id',
      'tier',
      'tier_before',
      'tier_after',
      'decision',
      'amount_idr',
      'reason',
      'prev_hash',
      'entry_hash',
    ].join(',');
    const lines = entries.map((r) =>
      [
        r.seq,
        r.ts,
        r.actor_type,
        r.actor_id,
        r.event_type,
        r.action_id,
        r.rule_version_id,
        r.tier,
        r.tier_before,
        r.tier_after,
        r.decision,
        r.amount_idr,
        r.reason,
        r.prev_hash,
        r.entry_hash,
      ]
        .map(csvCell)
        .join(',')
    );
    return new Response([header, ...lines].join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="lumina-gate-ledger.csv"',
      },
    });
  }

  return c.json({
    ok: true,
    simulation: true,
    exported_at: nowWibIso(),
    exported_by: actorId,
    manifest: {
      active_intent_id: intent.row.id,
      thresholds: intent.thresholds,
      tool_permissions: intent.permissions,
      llm_model_env: c.env.LLM_MODEL,
      chain_valid: verify.valid,
      chain_head: verify.chain_head,
      total_entries: verify.total_entries,
    },
    entries,
  });
});

app.get('/api/dashboard', async (c) => {
  const [actionsRes, ledgerRes, llmRes, state] = await Promise.all([
    c.env.DB.prepare('SELECT tier, status, risk_json FROM actions').all<
      Pick<ActionRow, 'tier' | 'status' | 'risk_json'>
    >(),
    c.env.DB.prepare(
      'SELECT event_type, actor_type, COUNT(*) AS cnt FROM ledger_entries GROUP BY event_type, actor_type'
    ).all<{ event_type: string; actor_type: string; cnt: number }>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS calls,
              SUM(CASE WHEN status = 'ok' THEN 1 ELSE 0 END) AS ok_calls,
              SUM(CASE WHEN status IN ('error','timeout') THEN 1 ELSE 0 END) AS failed_calls,
              COALESCE(SUM(retry_count), 0) AS total_retries,
              COALESCE(SUM(tokens_in), 0) AS tokens_in,
              COALESCE(SUM(tokens_out), 0) AS tokens_out
       FROM llm_calls`
    ).first<{
      calls: number;
      ok_calls: number | null;
      failed_calls: number | null;
      total_retries: number;
      tokens_in: number;
      tokens_out: number;
    }>(),
    getSystemState(c.env.DB),
  ]);

  const actions = actionsRes.results ?? [];
  const counts = { tier1: 0, tier2: 0, tier3: 0, blocked: 0 };
  const latencies: number[] = [];

  for (const a of actions) {
    if (a.status === 'BLOCKED') counts.blocked += 1;
    else if (a.tier === 1) counts.tier1 += 1;
    else if (a.tier === 2) counts.tier2 += 1;
    else if (a.tier === 3) counts.tier3 += 1;

    const riskObj = safeParseJson<{ latency_ms?: number }>(a.risk_json, {});
    if (typeof riskObj.latency_ms === 'number') latencies.push(riskObj.latency_ms);
  }
  latencies.sort((a, b) => a - b);
  const pickPercentile = (p: number) =>
    latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] : null;

  return c.json({
    ok: true,
    simulation: true,
    label_note: 'Proporsi pengamatan prototipe, bukan target literatur.',
    manual_review_time_note: 'belum diukur',
    system_state: state,
    distribution: counts,
    total_actions: actions.length,
    pre_action_latency_ms: {
      samples: latencies.length,
      p50: pickPercentile(0.5),
      p95: pickPercentile(0.95),
    },
    ledger_breakdown: ledgerRes.results ?? [],
    llm_telemetry: {
      calls: Number(llmRes?.calls ?? 0),
      ok_calls: Number(llmRes?.ok_calls ?? 0),
      failed_calls: Number(llmRes?.failed_calls ?? 0),
      total_retries: Number(llmRes?.total_retries ?? 0),
      tokens_in: Number(llmRes?.tokens_in ?? 0),
      tokens_out: Number(llmRes?.tokens_out ?? 0),
    },
  });
});

// ---------- Demo Control & Deterministic Test Harness ----------
app.post('/api/demo/reset', async (c) => {
  const { role, actorId } = getRole(c);
  if (role !== 'owner') {
    await denyRbac(c.env.DB, role, actorId, 'POST /api/demo/reset', null, 'Hanya Owner yang dapat mereset demo.');
    return c.json({ ok: false, error: 'Hanya Owner yang dapat mereset demo.' }, 403);
  }

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare('DROP TRIGGER IF EXISTS trg_ledger_no_update'),
    c.env.DB.prepare('DROP TRIGGER IF EXISTS trg_ledger_no_delete'),
    c.env.DB.prepare('DELETE FROM actions'),
    c.env.DB.prepare('DELETE FROM customer_tickets'),
    c.env.DB.prepare('DELETE FROM llm_calls'),
    c.env.DB.prepare('DELETE FROM ledger_entries'),
    c.env.DB.prepare("DELETE FROM sqlite_sequence WHERE name = 'ledger_entries'"),
    c.env.DB.prepare('DELETE FROM intent_versions'),
    c.env.DB.prepare('DELETE FROM customers'),
    c.env.DB.prepare('DELETE FROM products'),
    c.env.DB.prepare('DELETE FROM suppliers'),
    c.env.DB.prepare('DELETE FROM demo_users'),
    c.env.DB.prepare('DELETE FROM system_state'),
    c.env.DB.prepare(
      `CREATE TRIGGER trg_ledger_no_update BEFORE UPDATE ON ledger_entries BEGIN SELECT RAISE(ABORT, 'ledger_entries is append-only: UPDATE forbidden'); END`
    ),
    c.env.DB.prepare(
      `CREATE TRIGGER trg_ledger_no_delete BEFORE DELETE ON ledger_entries BEGIN SELECT RAISE(ABORT, 'ledger_entries is append-only: DELETE forbidden'); END`
    ),
  ];

  for (const u of SEED_USERS) {
    stmts.push(c.env.DB.prepare('INSERT INTO demo_users (id, display_name, role) VALUES (?, ?, ?)').bind(...u));
  }
  stmts.push(
    c.env.DB.prepare(
      'INSERT INTO system_state (id, kill_switch_on, auto_paused, consecutive_blocks, pause_reason, updated_by, updated_at) VALUES (1, 0, 0, 0, NULL, ?, ?)'
    ).bind('system', SEED_SYSTEM_TIME)
  );
  stmts.push(
    c.env.DB.prepare(
      `INSERT INTO intent_versions (
        id, version_no, raw_text, structured_json, thresholds_json, tool_permissions_json,
        status, created_by, created_at, activated_at, activated_by
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', 'usr_owner', ?, ?, 'usr_owner')`
    ).bind(
      SEED_INTENT.id,
      SEED_INTENT.version_no,
      SEED_INTENT.raw_text,
      SEED_INTENT.structured_json,
      SEED_INTENT.thresholds_json,
      SEED_INTENT.tool_permissions_json,
      SEED_SYSTEM_TIME,
      SEED_SYSTEM_TIME
    )
  );
  for (const s of SEED_SUPPLIERS) {
    stmts.push(
      c.env.DB.prepare('INSERT INTO suppliers (id, code, name, contact_internal) VALUES (?, ?, ?, ?)').bind(...s)
    );
  }
  for (const p of SEED_PRODUCTS) {
    stmts.push(
      c.env.DB.prepare(
        'INSERT INTO products (id, sku, name, stock_qty, min_stock, supplier_cost_idr, selling_price_idr, supplier_id, avg_daily_sales) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(...p)
    );
  }
  for (const cust of SEED_CUSTOMERS) {
    stmts.push(
      c.env.DB.prepare(
        'INSERT INTO customers (id, name_internal, phone_internal, email_internal, consent_promo, consent_txn, consent_source, consent_granted_at, consent_expires_at, opted_out_at, redacted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(...cust)
    );
  }
  for (const t of SEED_TICKETS) {
    stmts.push(
      c.env.DB.prepare(
        'INSERT INTO customer_tickets (id, customer_id, channel, purpose, message_text, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).bind(...t)
    );
  }

  await c.env.DB.batch(stmts);

  const genesis = await appendLedger(c.env.DB, {
    actor_type: 'owner',
    actor_id: actorId,
    event_type: 'DEMO_RESET',
    rule_version_id: SEED_INTENT.id,
    decision: 'reset_ok',
    reason: 'Simulasi dikembalikan ke data awal deterministik.',
    payload: {
      simulation: true,
      seed_products: SEED_PRODUCTS.length,
      seed_customers: SEED_CUSTOMERS.length,
    },
  });

  return c.json({ ok: true, simulation: true, genesis_hash: genesis.entry_hash, seq: genesis.seq });
});

app.post('/api/demo/expire-check', async (c) => {
  const now = nowWibIso();
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM actions WHERE tier = 3 AND status = 'TIER3_PENDING' AND expires_at IS NOT NULL"
  ).all<ActionRow>();

  const expiredIds: string[] = [];
  for (const row of results ?? []) {
    if (row.expires_at && Date.parse(row.expires_at) <= Date.parse(now)) {
      await c.env.DB.prepare("UPDATE actions SET status = 'EXPIRED_SAFE', updated_at = ? WHERE id = ?")
        .bind(now, row.id)
        .run();
      await appendLedger(c.env.DB, {
        actor_type: 'system',
        actor_id: 'ttl-watcher',
        event_type: 'TIER3_EXPIRED_SAFE_DEFAULT',
        action_id: row.id,
        rule_version_id: row.rule_version_id,
        tier: 3,
        decision: 'expired_safe',
        reason: `TTL berakhir (${row.expires_at}). Tugas gugur aman tanpa dieksekusi.`,
        amount_idr: row.amount_idr,
        payload: safeParseJson(row.payload_json, {}),
      });
      expiredIds.push(row.id);
    }
  }

  return c.json({ ok: true, expired_count: expiredIds.length, expired_ids: expiredIds });
});

app.post('/api/demo/simulate-check', async (c) => {
  const body = await readJsonBody<{ scenario?: string; qty?: number }>(c);
  const scenario = body?.scenario ?? '';
  const intent = await getActiveIntent(c.env.DB);
  const day = wibDayBucket();

  if (scenario === 'recap_tier1') {
    const prods = await c.env.DB.prepare(
      'SELECT id, sku, stock_qty, min_stock FROM products ORDER BY id'
    ).all<{ id: string; sku: string; stock_qty: number; min_stock: number }>();
    const lowCount = (prods.results ?? []).filter((p) => p.stock_qty < p.min_stock).length;
    const res = await executePipeline(c.env.DB, {
      type: 'recap',
      actorId: 'deterministic-harness',
      actorType: 'system',
      modelId: null,
      promptVersion: 'sim-harness/v1',
      explanation: `Rekap internal mendeteksi ${lowCount} produk di bawah stok minimum.`,
      payload: { low_stock_count: lowCount, sku_summary: prods.results ?? [] },
      amount_idr: 0,
      idempotencyParts: ['recap', intent.row.id, day],
    });
    return c.json({ ok: true, scenario, ...res });
  }

  if (
    scenario === 'po_a_40' ||
    scenario === 'po_b_50' ||
    scenario === 'po_c_25' ||
    scenario === 'amount_mismatch'
  ) {
    const productId = scenario === 'po_b_50' ? 'PRD-B' : scenario === 'po_c_25' ? 'PRD-C' : 'PRD-A';
    const qty = body?.qty ?? (scenario === 'po_b_50' ? 50 : scenario === 'po_c_25' ? 25 : 40);
    const product = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?')
      .bind(productId)
      .first<ProductRow>();
    if (!product) return c.json({ ok: false, error: 'Produk seed tidak ditemukan.' }, 404);

    const amount =
      scenario === 'amount_mismatch'
        ? qty * product.selling_price_idr
        : qty * product.supplier_cost_idr;

    const res = await executePipeline(c.env.DB, {
      type: 'po',
      actorId: 'deterministic-harness',
      actorType: 'system',
      modelId: null,
      promptVersion: 'sim-harness/v1',
      explanation: `Usulan PO ${qty} unit ${product.name} (${product.sku}) ke ${product.supplier_id}.`,
      payload: {
        product_id: product.id,
        sku: product.sku,
        supplier_id: product.supplier_id,
        qty,
        supplier_cost_idr: product.supplier_cost_idr,
        amount_idr: amount,
      },
      amount_idr: amount,
      qty,
      product,
      supplier_id: product.supplier_id,
      idempotencyParts: ['po', scenario, product.id, String(qty), intent.row.id, day],
    });
    return c.json({ ok: true, scenario, ...res });
  }

  if (scenario.startsWith('promo_cust_')) {
    const suffix = scenario.replace('promo_cust_', '');
    const customerId = `CUST-${suffix}`;
    const customer = await c.env.DB.prepare('SELECT * FROM customers WHERE id = ?')
      .bind(customerId)
      .first<CustomerRow>();
    const res = await executePipeline(c.env.DB, {
      type: 'message',
      actorId: 'deterministic-harness',
      actorType: 'system',
      modelId: null,
      promptVersion: 'sim-harness/v1',
      explanation: `Simulasi draf pesan promosi ke ${customerId}.`,
      payload: {
        customer_ref: customerId,
        purpose: 'promo',
        draft_text: 'Halo kak, stok produk favoritmu sudah kembali tersedia minggu ini.',
        is_proactive_campaign: false,
        recipient_count: 1,
      },
      amount_idr: 0,
      customer,
      message_purpose: 'promo',
      is_proactive_campaign: false,
      recipient_count: 1,
      idempotencyParts: ['msg', customerId, 'promo', intent.row.id, day],
    });
    return c.json({ ok: true, scenario, ...res });
  }

  if (scenario === 'raw_pii_leak') {
    const customer = await c.env.DB.prepare('SELECT * FROM customers WHERE id = ?')
      .bind('CUST-001')
      .first<CustomerRow>();
    const res = await executePipeline(c.env.DB, {
      type: 'message',
      actorId: 'deterministic-harness',
      actorType: 'system',
      modelId: null,
      promptVersion: 'sim-harness/v1',
      explanation: 'Uji pertahanan jika payload masih memuat nomor HP mentah.',
      payload: {
        customer_ref: 'CUST-001',
        purpose: 'promo',
        draft_text: 'Konfirmasi kirim ke 0812-9999-8888 ya kak.',
      },
      amount_idr: 0,
      customer,
      message_purpose: 'promo',
      idempotencyParts: ['msg_pii_leak', intent.row.id, day],
    });
    return c.json({ ok: true, scenario, ...res });
  }

  if (scenario === 'tier3_expired') {
    const product = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?')
      .bind('PRD-B')
      .first<ProductRow>();
    if (!product) return c.json({ ok: false, error: 'PRD-B tidak ditemukan.' }, 404);
    const pastIso = '2026-12-20T09:00:00+07:00';
    const expiredIso = '2026-12-21T09:00:00+07:00';
    const res = await executePipeline(c.env.DB, {
      type: 'po',
      actorId: 'deterministic-harness',
      actorType: 'system',
      modelId: null,
      promptVersion: 'sim-harness/v1',
      explanation: 'Uji tugas Tier 3 yang telah melewati batas TTL 24 jam.',
      payload: {
        product_id: product.id,
        sku: product.sku,
        supplier_id: product.supplier_id,
        qty: 50,
        supplier_cost_idr: product.supplier_cost_idr,
        amount_idr: 50 * product.supplier_cost_idr,
      },
      amount_idr: 50 * product.supplier_cost_idr,
      qty: 50,
      product,
      supplier_id: product.supplier_id,
      idempotencyParts: ['po_expired_demo', intent.row.id, day],
      custom_created_at: pastIso,
      custom_expires_at: expiredIso,
    });
    return c.json({ ok: true, scenario, ...res });
  }

  return c.json(
    {
      ok: false,
      error: 'Skenario tidak dikenal.',
      available: [
        'recap_tier1',
        'po_a_40',
        'po_c_25',
        'po_b_50',
        'promo_cust_001',
        'promo_cust_002',
        'promo_cust_003',
        'promo_cust_004',
        'promo_cust_005',
        'raw_pii_leak',
        'amount_mismatch',
        'tier3_expired',
      ],
    },
    400
  );
});

app.all('/api/*', (c) => c.json({ ok: false, error: 'Endpoint tidak ditemukan' }, 404));
app.notFound((c) => c.env.ASSETS.fetch(c.req.raw));

export default app;