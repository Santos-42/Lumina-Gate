import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { verifyPassword } from '../shared/policy-engine/crypto';
import { getStore, type EdgeStore } from '../src/api/v1/_lib/store';

class FakeD1Statement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly params: unknown[] = []
  ) {}

  bind(...params: unknown[]): FakeD1Statement {
    return new FakeD1Statement(this.db, this.sql, params);
  }

  private executeRun(): { success: true; meta: { changes: number }; results: unknown[] } {
    const res = this.db.prepare(this.sql).run(...(this.params as never[]));
    return {
      success: true,
      meta: { changes: Number(res.changes ?? 0) },
      results: [],
    };
  }

  async run() {
    return this.executeRun();
  }

  async all() {
    const results = this.db.prepare(this.sql).all(...(this.params as never[]));
    return { success: true, meta: {}, results };
  }

  async first() {
    const row = this.db.prepare(this.sql).get(...(this.params as never[]));
    return row ?? null;
  }
}

class FakeD1Database {
  private readonly db = new DatabaseSync(':memory:');

  prepare(sql: string): FakeD1Statement {
    return new FakeD1Statement(this.db, sql);
  }

  async batch(statements: FakeD1Statement[]) {
    this.db.exec('BEGIN');
    try {
      const results = [];
      for (const statement of statements) {
        results.push(await statement.run());
      }
      this.db.exec('COMMIT');
      return results;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async exec(sql: string) {
    this.db.exec(sql);
    return { count: 1, duration: 0 };
  }
}

async function createSeededD1Database(): Promise<{ db: FakeD1Database; store: EdgeStore }> {
  const db = new FakeD1Database();
  await db.exec(readFileSync('db/schema.sql', 'utf8'));
  await db.exec(readFileSync('db/seed.sql', 'utf8'));
  return {
    db,
    store: getStore({
      DB: db as unknown as D1Database,
      LEDGER_HMAC_SECRET: 'lumina-gate-demo-hmac-key',
      APP_ENV: 'development',
    }),
  };
}

async function createSeededD1Store(): Promise<EdgeStore> {
  return (await createSeededD1Database()).store;
}

function approvalLedger(actionId: string) {
  return {
    attribution: 'Owner',
    attrCode: 'owner' as const,
    eventType: 'pre_action_check' as const,
    action: `PO ${actionId}`,
    detailTitle: `PO ${actionId}`,
    verdict: 'Tier 2 Disetujui',
    verdictTone: 'tier2' as const,
    diff: { removed: 'pending', added: 'approved' },
    actionId,
    decision: 'APPROVED',
    reason: 'Uji guard D1',
  };
}

describe('Sprint 3: D1 guarded batch atomicity', () => {
  it('approval kedua pada item yang sama tidak menulis ledger atau menambah counter', async () => {
    const store = await createSeededD1Store();
    const beforeSystem = await store.getSystemState();
    const beforeLedger = await store.getLedgerEntries();
    const input = {
      id: 't2-brs-5kg',
      status: 'approved' as const,
      systemPatch: {
        consecutiveBlocks: 0,
        tier2Count: beforeSystem.tier2Count + 1,
      },
      ledger: approvalLedger('t2-brs-5kg'),
    };

    const [first, second] = await Promise.all([
      store.commitInboxResolution(input),
      store.commitInboxResolution(input),
    ]);
    const successes = [first, second].filter(Boolean);
    expect(successes).toHaveLength(1);

    const afterLedger = await store.getLedgerEntries();
    expect(afterLedger.totalCount).toBe(beforeLedger.totalCount + 1);
    expect(
      afterLedger.entries.filter((e) => e.actionId === 't2-brs-5kg' && e.decision === 'APPROVED')
    ).toHaveLength(1);
    const afterSystem = await store.getSystemState();
    expect(afterSystem.tier2Count).toBe(beforeSystem.tier2Count + 1);
  });

  it('reject/approve lanjutan setelah status bukan pending tidak menulis ledger', async () => {
    const store = await createSeededD1Store();
    const first = await store.commitInboxResolution({
      id: 't2-brs-5kg',
      status: 'approved',
      ledger: approvalLedger('t2-brs-5kg'),
    });
    expect(first).not.toBeNull();
    const countAfterFirst = (await store.getLedgerEntries()).totalCount;

    const second = await store.commitInboxResolution({
      id: 't2-brs-5kg',
      status: 'rejected',
      rejectReason: 'kedua',
      ledger: { ...approvalLedger('t2-brs-5kg'), decision: 'REJECTED' },
    });
    expect(second).toBeNull();
    const afterLedger = await store.getLedgerEntries();
    expect(afterLedger.totalCount).toBe(countAfterFirst);
    expect((await store.getInboxItemById('t2-brs-5kg'))?.status).toBe('approved');
  });

  it('commitProductStock untuk produk yang tidak ada tidak menulis ledger', async () => {
    const store = await createSeededD1Store();
    const before = (await store.getLedgerEntries()).totalCount;
    const res = await store.commitProductStock({
      productId: 'PRD-TIDAK-ADA',
      stockQty: 99,
      ledger: approvalLedger('PRD-TIDAK-ADA'),
    });
    expect(res).toBeNull();
    expect((await store.getLedgerEntries()).totalCount).toBe(before);
  });

  it('seed ledger v3 pada D1 valid dan HMAC-nya cocok', async () => {
    const store = await createSeededD1Store();
    const result = await store.verifyLedger();
    expect(result.valid).toBe(true);
    expect(result.hmacVerified).toBe(true);
    expect(result.count).toBe(4);
  });
});

describe('Sprint 3: D1 atomicity agent/open/expiry', () => {
  const agentItem = {
    id: 'ag-d1-test',
    baseTier: 2 as const,
    effectiveTier: 2 as const,
    kind: 'message' as const,
    status: 'pending' as const,
    title: 'Draf Agen D1',
    ttl: '24j',
    customerId: '#PLG-8842',
    orderId: '#ORD-D1',
    channel: 'WhatsApp Toko (Simulasi)',
    purpose: 'transactional' as const,
    messageText: 'Halo dari agen D1',
    idempotencyKey: 'idem-d1-test',
    modelId: 'meta/muse-ember-1.1',
    promptVersion: 'agent-test',
  };
  const agentLedger = {
    attribution: 'Agen (AI)',
    attrCode: 'ai' as const,
    eventType: 'pre_action_check' as const,
    action: 'AGENT_DRAFT_TIER2 (ag-d1-test)',
    detailTitle: 'Draf Agen D1',
    verdict: 'Tier 2 - TIER2',
    verdictTone: 'tier2' as const,
    diff: { removed: 'usulan_agen', added: 'pre_action: item dibuat' },
    actionId: 'ag-d1-test',
    decision: 'TIER2',
  };

  it('commitInboxItem D1 atomik dan idempoten', async () => {
    const store = await createSeededD1Store();
    const before = (await store.getLedgerEntries()).totalCount;
    const first = await store.commitInboxItem({ item: agentItem, ledger: agentLedger });
    expect(first.idempotent).toBe(false);
    expect(first.entry).not.toBeNull();
    expect((await store.getInboxItemById('ag-d1-test'))?.id).toBe('ag-d1-test');
    expect((await store.getLedgerEntries()).totalCount).toBe(before + 1);

    const duplicate = await store.commitInboxItem({ item: agentItem, ledger: agentLedger });
    expect(duplicate.idempotent).toBe(true);
    expect(duplicate.entry).toBeNull();
    expect((await store.getLedgerEntries()).totalCount).toBe(before + 1);
    expect((await store.verifyLedger()).valid).toBe(true);
  });

  it('commitReviewOpened D1 tidak menulis ledger untuk item yang tidak ada', async () => {
    const store = await createSeededD1Store();
    const before = (await store.getLedgerEntries()).totalCount;
    const missing = await store.commitReviewOpened({
      id: 'tidak-ada',
      atIso: new Date().toISOString(),
      ledger: approvalLedger('tidak-ada'),
    });
    expect(missing).toBeNull();
    expect((await store.getLedgerEntries()).totalCount).toBe(before);

    const atIso = '2026-12-25T10:00:00.000Z';
    const opened = await store.commitReviewOpened({
      id: 't3-mgr-2l',
      atIso,
      ledger: approvalLedger('t3-mgr-2l'),
    });
    expect(opened).not.toBeNull();
    expect((await store.getInboxItemById('t3-mgr-2l'))?.reviewOpenedAtIso).toBe(atIso);
    expect((await store.getLedgerEntries()).totalCount).toBe(before + 1);
  });

  it('expireStaleTier3 D1 atomik dan ledger valid', async () => {
    const { db, store } = await createSeededD1Database();
    await db
      .prepare('UPDATE inbox_items SET expires_at = ? WHERE id = ?')
      .bind(new Date(Date.now() - 60_000).toISOString(), 't3-mgr-2l')
      .run();
    const before = (await store.getLedgerEntries()).totalCount;
    const expired = await store.expireStaleTier3(new Date());
    expect(expired).toContain('t3-mgr-2l');
    expect((await store.getInboxItemById('t3-mgr-2l'))?.status).toBe('expired_safe');
    const after = await store.getLedgerEntries();
    expect(after.totalCount).toBe(before + 1);
    expect(
      after.entries.some(
        (e) => e.action === 'TIER3_EXPIRED (t3-mgr-2l)' && e.decision === 'EXPIRED_SAFE'
      )
    ).toBe(true);
    expect((await store.verifyLedger()).valid).toBe(true);
  });

  it('commitPolicyActivation D1 atomik dan menghasilkan rantai HMAC valid', async () => {
    const { store } = await createSeededD1Database();
    const beforePolicies = await store.getPolicies();
    const beforeLedger = (await store.getLedgerEntries()).totalCount;

    const committed = await store.commitPolicyActivation({
      policy: {
        actor: 'Owner',
        ruleText: 'Batas PO 6 juta dan wajib izin promosi.',
        tools: beforePolicies.active.tools,
        minStockTrigger: 12,
        maxPoTier2Idr: 6_000_000,
        tier3TtlHours: 24,
        requirePromoConsent: true,
      },
      buildLedger: (created, prev) => ({
        attribution: 'Owner',
        attrCode: 'owner',
        eventType: 'intent_activated',
        action: `INTENT_ACTIVATED (${created.version})`,
        detailTitle: `Aktivasi Aturan Bisnis ${created.version}`,
        verdict: 'Aturan Aktif',
        verdictTone: 'primary',
        diff: {
          removed: `max_po_tier2_idr: ${prev.maxPoTier2Idr}`,
          added: `max_po_tier2_idr: ${created.maxPoTier2Idr}`,
        },
      }),
    });

    const afterPolicies = await store.getPolicies();
    expect(afterPolicies.active.version).toBe(committed.policy.version);
    expect(afterPolicies.active.maxPoTier2Idr).toBe(6_000_000);
    expect((await store.getLedgerEntries()).totalCount).toBe(beforeLedger + 1);
    expect((await store.verifyLedger()).valid).toBe(true);
  });
});

describe('Production seed generator', () => {
  it('menghasilkan Owner non-demo dan ledger genesis yang cocok dengan HMAC production', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'lumina-prod-seed-'));
    const out = path.join(dir, 'seed.production.sql');
    const secret = 'prod-hmac-secret-0123456789abcdef';
    try {
      execFileSync(process.execPath, ['scripts/prepare-production-seed.mjs'], {
        env: {
          ...process.env,
          PROD_OWNER_EMAIL: 'prod-owner@example.id',
          PROD_OWNER_NAME: 'Prod Owner',
          PROD_OWNER_PASSWORD: 'ProdOwner#Pass123',
          PROD_STORE_NAME: 'Toko Produksi Uji',
          PROD_SEED_OUT: out,
          LEDGER_HMAC_SECRET: secret,
        },
        stdio: 'pipe',
      });
      const db = new FakeD1Database();
      await db.exec(readFileSync('db/schema.sql', 'utf8'));
      await db.exec(readFileSync(out, 'utf8'));
      const store = getStore({
        DB: db as unknown as D1Database,
        LEDGER_HMAC_SECRET: secret,
        APP_ENV: 'production',
      });

      expect(await store.findUserByEmail('owner@sumberpangan.id')).toBeNull();
      const owner = await store.findUserByEmail('prod-owner@example.id');
      expect(owner?.role).toBe('Owner');
      expect(owner?.storeName).toBe('Toko Produksi Uji');
      expect(
        owner
          ? await verifyPassword('ProdOwner#Pass123', owner.passwordSalt, owner.passwordHash)
          : false
      ).toBe(true);

      const verified = await store.verifyLedger();
      expect(verified.valid).toBe(true);
      expect(verified.hmacVerified).toBe(true);
      expect(verified.count).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
