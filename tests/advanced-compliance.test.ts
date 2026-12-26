import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchApiRequest } from '../src/api/v1/_router';
import { createIsolatedMemoryStore } from '../src/api/v1/_lib/store';
import type { Env } from '../src/api/v1/_lib/types';
import { compileIntentNoDb } from '../src/core/llm-compile';
import { runAgentDraft } from '../src/core/llm-agent';
import type { InboxItem, PolicyVersion } from '../shared/policy-engine/types';
import { DEFAULT_GAIE_SCORING_CONFIG } from '../shared/policy-engine/scoring';

const fakeEnv = {
  LLM_API_KEY: 'test-key-12345678',
  LLM_MODEL: 'mistralai/mistral-5-nano',
  LLM_BASE_URL: 'https://openrouter.ai/api/v1',
  LLM_TIMEOUT_MS: '5000',
  LLM_REASONING: 'low',
} as unknown as Env;

function chatResponse(content: string, usage = { prompt_tokens: 120, completion_tokens: 80 }) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

function cookieOf(res: Response): string {
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

async function login(
  store: ReturnType<typeof createIsolatedMemoryStore>,
  demoRole: 'Owner' | 'Staf'
): Promise<string> {
  const res = await dispatchApiRequest(
    new Request('http://localhost/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoRole }),
    }),
    store
  );
  expect(res.status).toBe(200);
  return cookieOf(res);
}

async function api(
  store: ReturnType<typeof createIsolatedMemoryStore>,
  path: string,
  method: string,
  cookie: string,
  body?: unknown,
  env?: Env
) {
  const headers: Record<string, string> = { Cookie: cookie };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return dispatchApiRequest(
    new Request(`http://localhost${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
    store,
    env
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Kebijakan LLM: retry 3x termasuk skema invalid (§13.3)', () => {
  const fallback = {
    thresholds: {
      po_tier2_max_idr: 5_000_000,
      rolling_window_days: 7,
      tier3_ttl_hours: 24,
      auto_pause_after_consecutive_blocks: 3,
      promo_requires_consent: true,
      allow_external_send: false,
    },
    permissions: {
      read_inventory: true,
      get_sales_velocity: true,
      check_customer_consent_status: true,
      draft_purchase_order: true,
      draft_customer_message: true,
      send_external_message: false,
    },
  };

  const validIntent = JSON.stringify({
    structured: {
      allowed_actions: ['read_inventory', 'draft_purchase_order'],
      blocked_actions: ['send_external_message'],
      po_approval_policy: 'tier2_up_to_threshold_tier3_above',
      summary: 'Aturan uji',
    },
    thresholds: fallback.thresholds,
    permissions: fallback.permissions,
    ambiguities: [],
  });

  it('retry saat output pertama bukan JSON valid lalu sukses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(chatResponse('ini bukan JSON'))
      .mockResolvedValueOnce(chatResponse(validIntent));
    vi.stubGlobal('fetch', fetchMock);

    const result = await compileIntentNoDb(fakeEnv, 'Pantau stok di bawah 10 unit maksimal Rp5 juta.', fallback);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.retryCount).toBe(1);
      expect(result.tokensIn).toBe(120);
      expect(result.tokensOut).toBe(80);
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  }, 10000);

  it('retry saat HTTP 500 (rate-limit/server) lalu sukses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('server error', { status: 500 }))
      .mockResolvedValueOnce(chatResponse(validIntent));
    vi.stubGlobal('fetch', fetchMock);

    const result = await compileIntentNoDb(fakeEnv, 'Pantau stok.', fallback);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.retryCount).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  }, 10000);

  it('gagal jujur setelah 4 percobaan (initial + 3 retry) dengan skema invalid', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => chatResponse('tetap bukan JSON'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await compileIntentNoDb(fakeEnv, 'Pantau stok.', fallback);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorCode).toBe('INTENT_PARSE_FAILED');
      expect(result.retryCount).toBe(3);
    }
    expect(fetchMock).toHaveBeenCalledTimes(4);
  }, 10000);

  it('Gerbang B retry saat skema invalid lalu sukses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(chatResponse('{rusak'))
      .mockResolvedValueOnce(
        chatResponse(
          JSON.stringify({
            drafts: [
              {
                type: 'po',
                title: 'Draf Uji',
                draft_text: 'PO uji',
                reasoning: 'stok rendah',
                sku: 'BRS-PW-05',
                qty: 10,
              },
            ],
          })
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await runAgentDraft(fakeEnv, {
      snapshot: { products: [], suppliers: [], tickets: [], pending_items: [] },
      policy: {},
      rules: 'uji',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.retryCount).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  }, 10000);
});

describe('Gerbang B end-to-end dengan fetch fake lokal (tanpa API key nyata)', () => {
  it('snapshot termask, verifikasi angka, pre-action routing, item Inbox, idempotensi', async () => {
    const store = createIsolatedMemoryStore();
    const cookie = await login(store, 'Owner');
    const capturedBodies: string[] = [];

    const draftsPayload = {
      drafts: [
        {
          type: 'po',
          title: 'Draf PO Beras Agen',
          sku: 'BRS-PW-05',
          supplier: 'PT Beras Nusantara Sejahtera',
          qty: 20,
          unit_label: 'sak',
          unit_price_idr: 57500,
          amount_idr: 1_150_000,
          draft_text: 'PO Beras Pandan Wangi 20 sak',
          reasoning: 'Stok 6 sak di bawah ambang 10; harga supplier Rp57.500/sak.',
        },
        {
          type: 'message',
          title: 'Balasan Keluhan Agen',
          customer_ref: '#PLG-8842',
          order_ref: '#ORD-2091',
          purpose: 'transactional',
          draft_text: 'Halo Kak, pesanan #ORD-2091 sedang kami prioritaskan sore ini.',
          reasoning: 'Keluhan pelanggan transaksional berizin aktif.',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        capturedBodies.push(String(init?.body ?? ''));
        return chatResponse(JSON.stringify(draftsPayload));
      })
    );

    const beforeCount = (await store.getInboxItems()).length;
    const res = await api(
      store,
      '/api/v1/agent/run',
      'POST',
      cookie,
      { instruction: 'uji agen' },
      fakeEnv
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      drafts: Array<{
        type: string;
        decision: string;
        tier: number;
        itemRef: { id: string; ledgerRowNo: number } | null;
        idempotent: boolean;
        explainability: { pre_action: { steps: unknown[]; risk: { scoring_version: string } }; consent_status: unknown };
      }>;
      llmMeta: { provider: string; reasoningEffort: string; retryCount: number };
    };
    expect(body.ok).toBe(true);
    expect(body.drafts).toHaveLength(2);
    expect(body.drafts[0]?.decision).toBe('TIER2');
    expect(body.drafts[1]?.decision).toBe('TIER2');
    expect(body.drafts[0]?.itemRef?.id).toBeTruthy();
    expect(body.drafts[1]?.itemRef?.id).toBeTruthy();
    expect(body.drafts[0]?.explainability.pre_action.steps).toHaveLength(9);
    expect(body.drafts[0]?.explainability.pre_action.risk.scoring_version).toBe('gaie-v1');
    expect(body.drafts[1]?.explainability.consent_status).toBeTruthy();
    expect(body.llmMeta.provider).toBe('openrouter.ai');
    expect(body.llmMeta.reasoningEffort).toBe('low');

    // F2/G-07: tidak ada PII mentah / contact_internal / nomor HP yang terkirim ke LLM.
    const sent = capturedBodies[0] ?? '';
    const sentReq = JSON.parse(sent) as { messages: Array<{ content: string }> };
    const sentContent = sentReq.messages.map((m) => m.content).join('\n');
    expect(sent).not.toContain('0812-9999-8888');
    expect(sent).not.toContain('pelanggan@contoh.id');
    expect(sent).not.toContain('Jl. Melati');
    expect(sent).not.toContain('supplier.internal@lumina.local');
    expect(sentContent).toContain('<customer_text untrusted>');
    expect(sentContent).toContain('"injection_suspected":true');
    expect(sentContent).toContain('"supplier_cost_idr":57500');
    expect(sentContent).toContain('"avg_daily_sales"');
    expect(sentContent).toContain('"stock_qty"');

    const itemsAfterFirst = await store.getInboxItems();
    expect(itemsAfterFirst.length).toBe(beforeCount + 2);
    expect(itemsAfterFirst.some((i: InboxItem) => i.id === body.drafts[0]?.itemRef?.id)).toBe(true);

    // Ledger metadata reproduksi tercatat untuk draf agen.
    const { entries } = await store.getLedgerEntries();
    const agentEntry = entries.find((e) => e.actionId === body.drafts[0]?.itemRef?.id);
    expect(agentEntry).toBeTruthy();
    expect(agentEntry?.decision).toBe('TIER2');
    expect(agentEntry?.modelId).toBe('mistralai/mistral-5-nano');
    expect(agentEntry?.promptVersion).toBe('ops-agent/v2');
    expect(agentEntry?.meta.risk_regulatory).toBeDefined();
    expect(agentEntry?.meta.scoring_version).toBe('gaie-v1');

    // Telemetri nyata LLM: provider, effort, tokens, model.
    const telemetry = await store.getTelemetry();
    expect(telemetry.llmCallsByModel).toHaveLength(1);
    expect(telemetry.llmCallsByModel[0]?.modelId).toBe('mistralai/mistral-5-nano');
    expect(telemetry.llmCallsByModel[0]?.provider).toBe('openrouter.ai');
    expect(telemetry.llmCallsByModel[0]?.reasoningEffort).toBe('low');
    expect(telemetry.llmCallsByModel[0]?.tokensIn).toBe(120);

    // Panggilan kedua dengan draf sama -> idempoten, tidak membuat item/PO ganda.
    const dup = await api(
      store,
      '/api/v1/agent/run',
      'POST',
      cookie,
      { instruction: 'uji agen' },
      fakeEnv
    );
    expect(dup.status).toBe(200);
    const dupBody = (await dup.json()) as typeof body;
    expect(dupBody.drafts[0]?.idempotent).toBe(true);
    expect(dupBody.drafts[0]?.itemRef?.id).toBe(body.drafts[0]?.itemRef?.id);
    expect((await store.getInboxItems()).length).toBe(itemsAfterFirst.length);
  });
});

describe('Keamanan, ledger metadata, ekspor, D-3, dan rolling window', () => {
  it('G-10: percobaan Staf menyetujui Tier 3 → 403 + baris telemetri keamanan', async () => {
    const store = createIsolatedMemoryStore();
    const staffCookie = await login(store, 'Staf');
    const res = await api(store, '/api/v1/inbox/t3-mgr-2l/approve', 'POST', staffCookie, {});
    expect(res.status).toBe(403);
    const { entries } = await store.getLedgerEntries();
    const forbidden = entries.find((e) => e.action.startsWith('FORBIDDEN_RBAC'));
    expect(forbidden).toBeTruthy();
    expect(forbidden?.meta.security_event).toBe('forbidden_tier3');
    expect(forbidden?.decision).toBe('BLOCKED_FORBIDDEN_RBAC');
  });

  it('G-06: baris ledger approve menyimpan tier, decision, reason, nominal, model/prompt, skor per parameter; retry berisi actionRef', async () => {
    const store = createIsolatedMemoryStore();
    const ownerCookie = await login(store, 'Owner');
    expect((await api(store, '/api/v1/inbox/t3-mgr-2l/open', 'POST', ownerCookie, {})).status).toBe(200);
    const approve = await api(store, '/api/v1/inbox/t3-mgr-2l/approve', 'POST', ownerCookie, {});
    expect(approve.status).toBe(200);
    const approveBody = (await approve.json()) as { ledgerRowNo: number };

    const { entries } = await store.getLedgerEntries();
    const row = entries.find((e) => e.rowNo === approveBody.ledgerRowNo);
    expect(row?.actionId).toBe('t3-mgr-2l');
    expect(row?.ruleVersionId).toBe('v3');
    expect(row?.tier).toBe(3);
    expect(row?.decision).toBe('APPROVED');
    expect(row?.reason).toBeTruthy();
    expect(row?.amountIdr).toBe(180 * 48000);
    expect(row?.modelId).toBe('mistralai/mistral-5-nano');
    expect(row?.promptVersion).toBe('seed-draft/v3');
    expect(row?.payloadMaskedJson).toBeTruthy();
    expect(row?.meta.risk_regulatory).toBe(3);
    expect(row?.meta.risk_total).toBe(8);
    expect(row?.meta.scoring_version).toBe('gaie-v1');

    const retry = await api(store, '/api/v1/inbox/t3-mgr-2l/approve', 'POST', ownerCookie, {});
    expect(retry.status).toBe(200);
    const retryBody = (await retry.json()) as {
      idempotent: boolean;
      actionRef: { ledgerRowNo: number; itemId: string };
    };
    expect(retryBody.idempotent).toBe(true);
    expect(retryBody.actionRef.ledgerRowNo).toBe(approveBody.ledgerRowNo);
    expect(retryBody.actionRef.itemId).toBe('t3-mgr-2l');
  });

  it('§15.3: manifest ekspor JSON lengkap (simulasi, arsip, ambang, model/prompt, chain head)', async () => {
    const store = createIsolatedMemoryStore();
    const ownerCookie = await login(store, 'Owner');
    const res = await api(store, '/api/v1/ledger/export?format=json', 'GET', ownerCookie);
    expect(res.status).toBe(200);
    const manifest = (await res.json()) as {
      simulation: boolean;
      exported_by: { role: string };
      rule_version: string;
      active_thresholds: { max_po_tier2_idr: number };
      policy_versions: { active: { version: string }; archived: Array<{ version: string }> };
      models_used: Array<{ modelId: string }>;
      prompt_versions: string[];
      chain_head_sha256: string;
      entries: unknown[];
    };
    expect(manifest.simulation).toBe(true);
    expect(manifest.exported_by.role).toBe('Owner');
    expect(manifest.rule_version).toBe('v3');
    expect(manifest.active_thresholds.max_po_tier2_idr).toBe(5_000_000);
    expect(manifest.policy_versions.active.version).toBe('v3');
    expect(manifest.policy_versions.archived.some((p) => p.version === 'v2')).toBe(true);
    expect(Array.isArray(manifest.models_used)).toBe(true);
    expect(Array.isArray(manifest.prompt_versions)).toBe(true);
    expect(manifest.chain_head_sha256.length).toBe(64);
    expect(manifest.entries.length).toBeGreaterThanOrEqual(4);
  });

  it('D-3 & pre-action aktif: harga supplier produk tidak cocok diblokir saat approve', async () => {
    const store = createIsolatedMemoryStore();
    const ownerCookie = await login(store, 'Owner');
    await store.__addInboxItemForTest({
      id: 'po-price-drift',
      baseTier: 2,
      effectiveTier: 2,
      kind: 'po',
      status: 'pending',
      title: 'PO Harga Menyimpang',
      ttl: '24j',
      supplier: 'PT Distribusi Nusantara',
      sku: 'SKU-003',
      qty: 10,
      aiQty: 10,
      unitLabel: 'karton',
      unitPrice: 80000,
      currentStock: 4,
      prior7DaySupplierIdr: 0,
      subtotalIdr: 800000,
      aggregatedIdr: 800000,
      reason: 'uji harga menyimpang',
      reversibility: 'Sedang',
      reversibilityNote: 'Draf internal',
      updatedAtIso: new Date().toISOString(),
    });
    const res = await api(store, '/api/v1/inbox/po-price-drift/approve', 'POST', ownerCookie, {});
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe('BLOCKED_AMOUNT_MISMATCH');
  });

  it('G-03: rolling window Memory menghormati jendela 7 hari', async () => {
    const store = createIsolatedMemoryStore();
    const mk = (id: string, qty: number, updatedAtIso: string): InboxItem => ({
      id,
      baseTier: 2,
      effectiveTier: 2,
      kind: 'po',
      status: 'pending',
      title: `PO ${id}`,
      ttl: '24j',
      supplier: 'PT Uji Window',
      sku: 'SKU-UJI',
      qty,
      aiQty: qty,
      unitLabel: 'sak',
      unitPrice: 100000,
      currentStock: 1,
      prior7DaySupplierIdr: 0,
      subtotalIdr: qty * 100000,
      aggregatedIdr: qty * 100000,
      reason: 'uji window',
      reversibility: 'Sedang',
      reversibilityNote: 'uji',
      updatedAtIso,
    });
    const now = Date.now();
    await store.__addInboxItemForTest(mk('po-old', 10, new Date(now - 10 * 86400000).toISOString()));
    await store.__addInboxItemForTest(mk('po-new', 20, new Date(now - 1 * 86400000).toISOString()));
    const aggregate = await store.getSupplierRollingAggregate('PT Uji Window', 7);
    expect(aggregate).toBe(2_000_000);
  });

  it('telemetri latensi p50/p95 memakai gate_latency_ms nyata dari ledger', async () => {
    const store = createIsolatedMemoryStore();
    const ownerCookie = await login(store, 'Owner');
    await api(store, '/api/v1/inbox/t2-brs-5kg/approve', 'POST', ownerCookie, {});
    const telemetry = await store.getTelemetry();
    expect(telemetry.gateLatencyP50).toBeGreaterThan(0);
    expect(telemetry.gateLatencyP95).toBeGreaterThan(0);
    expect(telemetry.recentIncidents.length).toBeGreaterThanOrEqual(0);
  });
});

// Silence unused type imports (used in helper casts)
export type _PolicyRef = PolicyVersion;
export const _scoringRef = DEFAULT_GAIE_SCORING_CONFIG;


describe('Konfigurasi default LLM Mistral 5 Nano', () => {
  it('memakai mistralai/mistral-5-nano dan reasoning low saat env tidak menyetel model/effort', async () => {
    const store = createIsolatedMemoryStore();
    await store.appendLedger({
      attribution: 'Sistem',
      attrCode: 'system',
      eventType: 'pre_action_check',
      action: 'noop',
      detailTitle: 'noop',
      verdict: 'noop',
      verdictTone: 'tier1',
      diff: { removed: '', added: '' },
    });
    let body = '';
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_url, init) => {
      body = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  structured: {
                    allowed_actions: ['read_inventory'],
                    blocked_actions: [],
                    po_approval_policy: 'tier2_up_to_threshold_tier3_above',
                    summary: 'ok',
                  },
                  thresholds: {
                    po_tier2_max_idr: 5000000,
                    rolling_window_days: 7,
                    tier3_ttl_hours: 24,
                    auto_pause_after_consecutive_blocks: 3,
                    promo_requires_consent: true,
                    allow_external_send: false,
                  },
                  permissions: {
                    read_inventory: true,
                    get_sales_velocity: true,
                    check_customer_consent_status: true,
                    draft_purchase_order: true,
                    draft_customer_message: true,
                    send_external_message: false,
                  },
                  ambiguities: [],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    try {
      const res = await compileIntentNoDb(
        { LLM_API_KEY: 'test-key-12345678', LLM_BASE_URL: 'https://openrouter.ai/api/v1' } as Env,
        'Pantau stok di bawah 10 unit maksimal Rp5.000.000.',
        {
          thresholds: {
            po_tier2_max_idr: 5000000,
            rolling_window_days: 7,
            tier3_ttl_hours: 24,
            auto_pause_after_consecutive_blocks: 3,
            promo_requires_consent: true,
            allow_external_send: false,
          },
          permissions: {
            read_inventory: true,
            get_sales_velocity: true,
            check_customer_consent_status: true,
            draft_purchase_order: true,
            draft_customer_message: true,
            send_external_message: false,
          },
        }
      );
      expect(res.ok).toBe(true);
      const payload = JSON.parse(body) as { model: string; reasoning?: { effort?: string } };
      expect(payload.model).toBe('mistralai/mistral-5-nano');
      expect(payload.reasoning?.effort).toBe('low');
    } finally {
      spy.mockRestore();
    }
  });
});
