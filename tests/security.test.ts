import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeCsvCell, serializeLedgerCsv } from '../shared/policy-engine/csv';
import {
  GENESIS_HASH,
  computeEntryHash,
  computeEntryHmac,
  verifyLedgerChain,
} from '../shared/policy-engine/crypto';
import { getEffectiveTier, formatJakartaIsoDate } from '../shared/policy-engine/router';
import { computeItemGaieBreakdown } from '../shared/policy-engine/scoring';
import { dispatchApiRequest } from '../src/api/v1/_router';
import { resetInMemoryRateLimitsForTest } from '../src/api/v1/_lib/rate-limit';
import { createIsolatedMemoryStore, getStore } from '../src/api/v1/_lib/store';
import { resolveHmacSecret } from '../src/api/v1/_lib/types';
import { onRequest as catchallHandler } from '../src/api/v1/[[catchall]]';

beforeEach(() => {
  resetInMemoryRateLimitsForTest();
});

function extractSessionCookie(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  const first = raw.split(';')[0] ?? '';
  return first;
}

describe('Keamanan Autentikasi & RBAC Server-Side (SEC-01)', () => {
  it('menolak request tanpa sesi dengan HTTP 401', async () => {
    const store = createIsolatedMemoryStore();
    const res = await dispatchApiRequest(new Request('http://localhost/api/v1/inbox'), store);
    expect(res.status).toBe(401);
  });

  it('menerbitkan HttpOnly cookie dan menolak akses Staf ke endpoint khusus Owner (403)', async () => {
    const store = createIsolatedMemoryStore();
    const loginRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Staf' }),
      }),
      store
    );
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get('set-cookie') ?? '';
    expect(setCookie.toLowerCase()).toContain('httponly');
    expect(setCookie.toLowerCase()).toContain('samesite=lax');

    const cookie = extractSessionCookie(loginRes);

    // Staf mencoba aktivasi Intent
    const intentRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/intents/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          ruleText: 'Pantau stok di bawah 10 unit maksimal Rp5.000.000.',
          maxPoTier2Idr: 5000000,
        }),
      }),
      store
    );
    expect(intentRes.status).toBe(403);

    // Staf mencoba menyetujui PO Tier 3
    const t3Res = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t3-mgr-2l/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({}),
      }),
      store
    );
    expect(t3Res.status).toBe(403);

    // Staf mencoba mengaktifkan Kill Switch
    const ksRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/system/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ activate: true, reason: 'Uji akses' }),
      }),
      store
    );
    expect(ksRes.status).toBe(403);

    // Staf mencoba ekspor CSV audit
    const expRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/ledger/export?format=csv', {
        headers: { Cookie: cookie },
      }),
      store
    );
    expect(expRes.status).toBe(403);
  });

  it('mengizinkan Owner login kredensial, menyetujui Tier 3, mengaktifkan Kill Switch, dan ekspor CSV', async () => {
    const store = createIsolatedMemoryStore();
    const loginRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'owner@sumberpangan.id', password: 'OwnerDemo#Pass' }),
      }),
      store
    );
    expect(loginRes.status).toBe(200);
    const cookie = extractSessionCookie(loginRes);

    // G-11: Tier 3 wajib buka kartu alasan dulu — approve sebelum open ditolak 409.
    const t3BeforeOpen = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t3-mgr-2l/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({}),
      }),
      store
    );
    expect(t3BeforeOpen.status).toBe(409);
    const t3Open = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t3-mgr-2l/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({}),
      }),
      store
    );
    expect(t3Open.status).toBe(200);

    const t3Res = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t3-mgr-2l/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({}),
      }),
      store
    );
    expect(t3Res.status).toBe(200);

    const expRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/ledger/export?format=csv', {
        headers: { Cookie: cookie },
      }),
      store
    );
    expect(expRes.status).toBe(200);
    const csv = await expRes.text();
    expect(csv).toContain('hmac_signature');

    const ksRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/system/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ activate: true, reason: 'Inspeksi darurat' }),
      }),
      store
    );
    expect(ksRes.status).toBe(200);

    // Saat dibekukan, perubahan qty Tier 2 dan penolakan item wajib ditolak (423)
    const qtyFrozenRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t2-brs-5kg/qty', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ qty: 65 }),
      }),
      store
    );
    expect(qtyFrozenRes.status).toBe(423);

    const rejectFrozenRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t2-brs-5kg/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ reason: 'Uji beku' }),
      }),
      store
    );
    expect(rejectFrozenRes.status).toBe(423);
  });

  it('mencatat atribusi AI + Edit Owner saat Owner mengubah qty Tier 2 lalu menyetujuinya', async () => {
    const store = createIsolatedMemoryStore();
    const loginRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Owner' }),
      }),
      store
    );
    const cookie = extractSessionCookie(loginRes);

    const qtyRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t2-brs-5kg/qty', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ qty: 55 }),
      }),
      store
    );
    expect(qtyRes.status).toBe(200);

    const approveRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t2-brs-5kg/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({}),
      }),
      store
    );
    const approveBody = (await approveRes.json()) as { attribution?: string };
    expect(approveRes.status).toBe(200);
    expect(approveBody.attribution).toBe('AI + Edit Owner');
  });
});

describe('Integritas Kriptografis Ledger SHA-256 + HMAC (SEC-02 & BUG-09)', () => {
  it('memverifikasi rantai utuh dan mendeteksi tampering pada data ledger', async () => {
    const store = createIsolatedMemoryStore('test-hmac-secret');
    const verified = await store.verifyLedger();
    expect(verified.valid).toBe(true);
    expect(verified.hmacVerified).toBe(true);
    expect(verified.count).toBe(4);

    await store.__tamperLedgerEntryForTest(140, 'Rekap Stok Dimodifikasi');
    const tampered = await store.verifyLedger();
    expect(tampered.valid).toBe(false);
    expect(tampered.brokenAt).toBe(140);
  });

  it('memastikan seed SQL baris #139 cocok dengan fungsi Web Crypto canonical', async () => {
    const seedSql = readFileSync('db/seed.sql', 'utf8');
    const expectedHash = await computeEntryHash({
      rowNo: 139,
      timeWib: '08:15 WIB',
      attribution: 'Owner',
      eventType: 'intent_activated',
      action: 'INTENT_ACTIVATED (v3)',
      detailTitle: 'Aktivasi Aturan Bisnis v3',
      verdict: 'Aturan Aktif',
      decision: null,
      reason: null,
      amountIdr: null,
      prevHash: GENESIS_HASH,
      diff: {
        removed: 'max_po_tier2_idr: 3000000 (v2)',
        added: 'max_po_tier2_idr: 5000000 (v3)',
      },
      meta: { model: 'muse-ember-1.1', prompt_version: 'p-2.4', rule_version: 'v3' },
    });
    const expectedHmac = await computeEntryHmac(expectedHash, 'lumina-gate-demo-hmac-key');
    expect(seedSql).toContain(expectedHash);
    expect(seedSql).toContain(expectedHmac);
  });

  it('mendukung registrasi akun baru dengan HttpOnly cookie dan menolak email duplikat (409)', async () => {
    const store = createIsolatedMemoryStore();
    const regRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Bima Saputra',
          storeName: 'Toko Berkah Mandiri',
          email: 'bima@berkahmandiri.id',
          role: 'Staf',
          password: 'PasswordKuat#99',
        }),
      }),
      store
    );
    expect(regRes.status).toBe(201);
    const setCookie = regRes.headers.get('set-cookie') ?? '';
    expect(setCookie.toLowerCase()).toContain('lg_session=');
    expect(setCookie.toLowerCase()).toContain('httponly');

    const cookie = extractSessionCookie(regRes);
    // Staf baru dapat membaca Inbox
    const inboxRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox', { headers: { Cookie: cookie } }),
      store
    );
    expect(inboxRes.status).toBe(200);

    // Staf baru tetap ditolak di endpoint khusus Owner (403)
    const ksRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/system/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ activate: true, reason: 'Uji RBAC' }),
      }),
      store
    );
    expect(ksRes.status).toBe(403);

    // Pastikan peristiwa USER_REGISTERED tercatat tanpa email/nama asli di diff
    const { entries } = await store.getLedgerEntries({ event: 'user_registered' });
    expect(entries.length).toBe(1);
    expect(entries[0]?.diff.added).not.toContain('bima@berkahmandiri.id');
    expect(entries[0]?.diff.added).not.toContain('Bima Saputra');

    // Registrasi ulang dengan email sama harus ditolak 409
    const dupRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Duplikat',
          storeName: 'Toko Lain',
          email: 'bima@berkahmandiri.id',
          role: 'Owner',
          password: 'PasswordKuat#99',
        }),
      }),
      store
    );
    expect(dupRes.status).toBe(409);
    const dupBody = (await dupRes.json()) as { error?: { code?: string } };
    expect(dupBody.error?.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('menolak demoRole dengan HTTP 403 saat ALLOW_DEMO_LOGIN bernilai "false" (NEW-02)', async () => {
    const store = createIsolatedMemoryStore();
    const res = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Owner' }),
      }),
      store,
      { ALLOW_DEMO_LOGIN: 'false' }
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe('DEMO_LOGIN_DISABLED');
  });

  it('mengembalikan JSON 404 ROUTE_NOT_FOUND untuk rute API tak dikenal (NEW-06)', async () => {
    const store = createIsolatedMemoryStore();
    const routerRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/tidak-ada'),
      store
    );
    expect(routerRes.status).toBe(404);
    const routerBody = (await routerRes.json()) as { error?: { code?: string } };
    expect(routerBody.error?.code).toBe('ROUTE_NOT_FOUND');

    const catchRes = await catchallHandler({
      request: new Request('http://localhost/api/v1/tidak-ada'),
      env: {},
      params: {},
    });
    expect(catchRes.status).toBe(404);
    const catchBody = (await catchRes.json()) as { error?: { code?: string } };
    expect(catchBody.error?.code).toBe('ROUTE_NOT_FOUND');
  });

  it('membatasi laju login per IP menggunakan KV saat melebihi 20 permintaan (NEW-04)', async () => {
    const memKv = new Map<string, string>();
    const fakeKv = {
      async get(key: string) {
        return memKv.get(key) ?? null;
      },
      async put(key: string, value: string) {
        memKv.set(key, value);
      },
    } as unknown as KVNamespace;

    const store = createIsolatedMemoryStore();
    const env = { KV: fakeKv, ALLOW_DEMO_LOGIN: 'true' };

    let lastStatus = 200;
    for (let i = 0; i < 21; i++) {
      const res = await dispatchApiRequest(
        new Request('http://localhost/api/v1/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'cf-connecting-ip': '203.0.113.10',
          },
          body: JSON.stringify({ email: 'nobody@toko.id', password: 'wrong' }),
        }),
        store,
        env
      );
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });

  it('mendukung OAuth sandbox sebagai Staf, menolak konflik akun lokal (409), dan menolak saat nonaktif (403)', async () => {
    const store = createIsolatedMemoryStore();
    const providers = [
      { provider: 'google', email: 'mitra.google@example.id', name: 'Sari Wulandari', role: 'Owner', storeName: 'Toko Sari Jaya' },
      { provider: 'microsoft', email: 'mitra.ms@example.id', name: 'Agus Setiawan', role: 'Staf', storeName: 'Toko Sari Jaya' },
      { provider: 'github', email: 'mitra.gh@example.id', name: 'Raka Pratama', role: 'Owner', storeName: 'Toko Raka Tech' },
    ] as const;

    for (const p of providers) {
      const res = await dispatchApiRequest(
        new Request('http://localhost/api/v1/auth/oauth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(p),
        }),
        store
      );
      expect(res.status).toBe(201);
      const body = (await res.json()) as { user: { role: string } };
      // P0 Hardening: role dari body diabaikan; akun OAuth sandbox baru selalu Staf
      expect(body.user.role).toBe('Staf');
      const setCookie = res.headers.get('set-cookie') ?? '';
      expect(setCookie.toLowerCase()).toContain('lg_session=');
      expect(setCookie.toLowerCase()).toContain('httponly');

      // Mengirim ulang email yang sudah ada ditolak 409 (cegah account takeover)
      const conflictRes = await dispatchApiRequest(
        new Request('http://localhost/api/v1/auth/oauth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(p),
        }),
        store
      );
      expect(conflictRes.status).toBe(409);
      const conflictBody = (await conflictRes.json()) as { error?: { code?: string } };
      expect(conflictBody.error?.code).toBe('OAUTH_ACCOUNT_CONFLICT');
    }

    // Account takeover ke akun lokal Owner wajib ditolak 409
    const ownerTakeover = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/oauth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'google',
          email: 'owner@sumberpangan.id',
          name: 'Attacker',
          role: 'Owner',
        }),
      }),
      store
    );
    expect(ownerTakeover.status).toBe(409);
    const takeoverBody = (await ownerTakeover.json()) as { error?: { code?: string } };
    expect(takeoverBody.error?.code).toBe('OAUTH_ACCOUNT_CONFLICT');

    // Ditolak 403 saat ALLOW_DEMO_LOGIN="false" atau APP_ENV="production"
    const disabledDemo = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/oauth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'google',
          email: 'baru@example.id',
          name: 'Baru',
        }),
      }),
      store,
      { ALLOW_DEMO_LOGIN: 'false' }
    );
    expect(disabledDemo.status).toBe(403);
    expect(((await disabledDemo.json()) as { error?: { code?: string } }).error?.code).toBe(
      'OAUTH_SIMULATION_DISABLED'
    );

    const disabledProd = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/oauth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'google',
          email: 'baru2@example.id',
          name: 'Baru 2',
        }),
      }),
      store,
      { APP_ENV: 'production' }
    );
    expect(disabledProd.status).toBe(403);
    expect(((await disabledProd.json()) as { error?: { code?: string } }).error?.code).toBe(
      'OAUTH_SIMULATION_DISABLED'
    );

    const { entries } = await store.getLedgerEntries({ event: 'oauth_login' });
    expect(entries.length).toBe(3);
    for (const e of entries) {
      expect(e.diff.added).not.toContain('mitra.google@example.id');
      expect(e.diff.added).not.toContain('mitra.ms@example.id');
      expect(e.diff.added).not.toContain('mitra.gh@example.id');
    }

    const badRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/oauth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'unknown', email: 'a@b.id', name: 'Uji' }),
      }),
      store
    );
    expect(badRes.status).toBe(400);
  });

  it('memaksa registrasi publik menjadi Staf walau mengirim role Owner', async () => {
    const store = createIsolatedMemoryStore();
    const res = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Calon Pengelola',
          storeName: 'Toko Uji Publik',
          email: 'publik.owner@uji.id',
          role: 'Owner',
          password: 'PasswordAman#99',
        }),
      }),
      store
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { user: { role: string } };
    expect(body.user.role).toBe('Staf');
    const cookie = extractSessionCookie(res);
    const ksRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/system/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ activate: true, reason: 'Coba eskalasi' }),
      }),
      store
    );
    expect(ksRes.status).toBe(403);
  });

  it('mencegah bypass Tier 3 via edit qty, open kartu oleh Staf, dan penurunan baseTier', async () => {
    const store = createIsolatedMemoryStore();
    const loginStaf = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Staf' }),
      }),
      store
    );
    const stafCookie = extractSessionCookie(loginStaf);

    const qtyRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t3-mgr-2l/qty', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: stafCookie },
        body: JSON.stringify({ qty: 10 }),
      }),
      store
    );
    expect(qtyRes.status).toBe(403);
    expect(((await qtyRes.json()) as { error?: { code?: string } }).error?.code).toBe(
      'TIER3_OWNER_ONLY'
    );

    const openRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/inbox/t3-mgr-2l/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: stafCookie },
        body: JSON.stringify({}),
      }),
      store
    );
    expect(openRes.status).toBe(403);
    expect(((await openRes.json()) as { error?: { code?: string } }).error?.code).toBe('OWNER_ONLY');

    // Fungsi router tidak boleh menurunkan effectiveTier di bawah baseTier
    expect(
      getEffectiveTier(
        { kind: 'po', baseTier: 3, qty: 10, unitPrice: 1000, prior7DaySupplierIdr: 0 },
        5000000
      )
    ).toBe(3);
  });

  it('mendeteksi tamper pada detailTitle, decision, reason, amountIdr dan menolak chain kosong', async () => {
    const emptyRes = await verifyLedgerChain([], 'test-secret');
    expect(emptyRes.valid).toBe(false);
    expect(emptyRes.code).toBe('EMPTY_CHAIN');

    const store = createIsolatedMemoryStore('test-hmac-secret');
    await store.appendLedger({
      attribution: 'Owner',
      attrCode: 'owner',
      eventType: 'pre_action_check',
      action: 'PO Uji Canonical',
      detailTitle: 'Detail Asli',
      verdict: 'Tier 3 Disetujui',
      verdictTone: 'primary',
      diff: { removed: 'a', added: 'b' },
      decision: 'APPROVED',
      reason: 'Alasan Asli',
      amountIdr: 7500000,
    });
    const { entries } = await store.getLedgerEntries();
    const asc = [...entries].sort((a, b) => a.rowNo - b.rowNo);
    const valid = await verifyLedgerChain(asc, 'test-hmac-secret');
    expect(valid.valid).toBe(true);

    const tamperCases = [
      (e: (typeof asc)[number]) => ({ ...e, detailTitle: 'Detail Palsu' }),
      (e: (typeof asc)[number]) => ({ ...e, decision: 'REJECTED' }),
      (e: (typeof asc)[number]) => ({ ...e, reason: 'Alasan Palsu' }),
      (e: (typeof asc)[number]) => ({ ...e, amountIdr: 100 }),
    ];
    for (const mutate of tamperCases) {
      const copy = [...asc];
      const last = copy[copy.length - 1];
      if (!last) continue;
      copy[copy.length - 1] = mutate(last);
      const res = await verifyLedgerChain(copy, 'test-hmac-secret');
      expect(res.valid).toBe(false);
      expect(res.code).toBe('HASH_MISMATCH');
    }
  });

  it('mengunci consents/renew khusus Owner dan mewajibkan reconsentEvidence untuk opt-out', async () => {
    const store = createIsolatedMemoryStore();
    const stafLogin = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Staf' }),
      }),
      store
    );
    const stafCookie = extractSessionCookie(stafLogin);
    const stafRenew = await dispatchApiRequest(
      new Request('http://localhost/api/v1/consents/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: stafCookie },
        body: JSON.stringify({ customerId: '#PLG-3109' }),
      }),
      store
    );
    expect(stafRenew.status).toBe(403);

    const ownerLogin = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Owner' }),
      }),
      store
    );
    const ownerCookie = extractSessionCookie(ownerLogin);

    const missingEvidence = await dispatchApiRequest(
      new Request('http://localhost/api/v1/consents/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ customerId: '#PLG-4410' }),
      }),
      store
    );
    expect(missingEvidence.status).toBe(400);
    expect(((await missingEvidence.json()) as { error?: { code?: string } }).error?.code).toBe(
      'RECONSENT_EVIDENCE_REQUIRED'
    );

    const withEvidence = await dispatchApiRequest(
      new Request('http://localhost/api/v1/consents/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({
          customerId: '#PLG-4410',
          reconsentEvidence: 'Form WhatsApp Opt-in 25 Des 2026',
        }),
      }),
      store
    );
    expect(withEvidence.status).toBe(200);
  });

  it('menyaring PII mentah dari draft.reasoning pada /api/v1/agent/run', async () => {
    const store = createIsolatedMemoryStore();
    const ownerLogin = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Owner' }),
      }),
      store
    );
    const ownerCookie = extractSessionCookie(ownerLogin);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  drafts: [
                    {
                      type: 'po',
                      title: 'Draf PO Beras Uji Masking',
                      sku: 'BRS-PW-05',
                      supplier_name: 'PT Beras Nusantara Sejahtera',
                      qty: 20,
                      unit_label: 'sak',
                      unit_price_idr: 57500,
                      draft_text: 'Pesan 20 sak beras.',
                      reasoning: 'Hubungi budi@gmail.com atau 081234567890 untuk konfirmasi.',
                    },
                  ],
                }),
              },
            },
          ],
          usage: { prompt_tokens: 100, completion_tokens: 50 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    try {
      const res = await dispatchApiRequest(
        new Request('http://localhost/api/v1/agent/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ instruction: 'Susun PO beras.' }),
        }),
        store,
        {
          LLM_API_KEY: 'sk-test-key-12345',
          LLM_BASE_URL: 'https://openrouter.ai/api/v1',
          LLM_MODEL: 'meta/muse-ember-1.1',
        }
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        drafts: Array<{ reasoning: string; itemRef: { id: string } | null }>;
      };
      const reasoning = body.drafts[0]?.reasoning ?? '';
      expect(reasoning).not.toContain('budi@gmail.com');
      expect(reasoning).not.toContain('081234567890');

      const createdId = body.drafts[0]?.itemRef?.id;
      expect(createdId).toBeTruthy();
      const persisted = createdId ? await store.getInboxItemById(createdId) : null;
      expect(persisted?.kind).toBe('po');
      if (persisted?.kind === 'po') {
        expect(persisted.reason).not.toContain('budi@gmail.com');
        expect(persisted.reason).not.toContain('081234567890');
      }
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('menolak double approval paralel dengan HTTP 409 ALREADY_PROCESSED', async () => {
    const store = createIsolatedMemoryStore();
    const ownerLogin = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole: 'Owner' }),
      }),
      store
    );
    const cookie = extractSessionCookie(ownerLogin);

    // Simulasikan true race condition: kedua request membaca status 'pending' secara bersamaan
    const origGet = store.getInboxItemById.bind(store);
    let readCount = 0;
    let releaseBarrier!: () => void;
    const bothRead = new Promise<void>((resolve) => {
      releaseBarrier = resolve;
    });
    const spy = vi.spyOn(store, 'getInboxItemById').mockImplementation(async (id: string) => {
      const snap = await origGet(id);
      readCount += 1;
      if (readCount >= 2) releaseBarrier();
      if (readCount <= 2) await bothRead;
      return snap;
    });

    try {
      const [r1, r2] = await Promise.all([
        dispatchApiRequest(
          new Request('http://localhost/api/v1/inbox/t2-brs-5kg/approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: cookie },
            body: JSON.stringify({}),
          }),
          store
        ),
        dispatchApiRequest(
          new Request('http://localhost/api/v1/inbox/t2-brs-5kg/approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: cookie },
            body: JSON.stringify({}),
          }),
          store
        ),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);
      const conflictRes = r1.status === 409 ? r1 : r2;
      const conflictBody = (await conflictRes.json()) as { error?: { code?: string } };
      expect(conflictBody.error?.code).toBe('ALREADY_PROCESSED');
    } finally {
      spy.mockRestore();
    }
  });

  it('menerapkan fail-fast produksi, blokir reset-demo produksi, dan menyaring public/summary', async () => {
    expect(() => resolveHmacSecret({ APP_ENV: 'production' })).toThrow();
    expect(() => getStore({ APP_ENV: 'production', LEDGER_HMAC_SECRET: 'prod-secret' })).toThrow();

    const store = createIsolatedMemoryStore();
    const resetRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/system/reset-demo', { method: 'POST' }),
      store,
      { APP_ENV: 'production', ALLOW_DEMO_LOGIN: 'false' }
    );
    expect(resetRes.status).toBe(403);
    expect(((await resetRes.json()) as { error?: { code?: string } }).error?.code).toBe(
      'RESET_DEMO_DISABLED'
    );

    const summaryRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/public/summary'),
      store
    );
    expect(summaryRes.status).toBe(200);
    const summaryText = await summaryRes.text();
    expect(summaryText).not.toContain('#PLG-4410');
    expect(summaryText).not.toContain('#PLG-8842');
    expect(summaryText).not.toContain('#ORD-2091');
    expect(summaryText).not.toContain('Minyak Goreng');
  });

  it('mendeteksi ketidaksesuaian kunci HMAC meskipun SHA-256 tetap cocok', async () => {
    const store = createIsolatedMemoryStore('secret-A');
    const { entries } = await store.getLedgerEntries();
    const res = await verifyLedgerChain(entries, 'secret-B');
    expect(res.valid).toBe(false);
    expect(res.hmacVerified).toBe(false);
  });
});

describe('Sanitasi CSV Formula Injection (SEC-03)', () => {
  it('menetralkan awalan formula berbahaya =, +, -, @, tab, dan CR', () => {
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(sanitizeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(sanitizeCsvCell('-2+3')).toBe('"\'-2+3"');
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
    expect(sanitizeCsvCell('\t=1+1')).toBe('"\'\t=1+1"');
    expect(sanitizeCsvCell('\r=1+1')).toBe('"\'\r=1+1"');
    expect(sanitizeCsvCell('PO Beras')).toBe('"PO Beras"');
  });

  it('menghasilkan CSV ledger yang tersanitasi dengan header HMAC', () => {
    const csv = serializeLedgerCsv([
      {
        rowNo: 1,
        timeWib: '09:00 WIB',
        createdAtIso: new Date().toISOString(),
        attribution: 'Owner',
        attrCode: 'owner',
        eventType: 'blocked',
        action: '=IMPORTXML("http://evil.example","//a")',
        detailTitle: '=IMPORTXML("http://evil.example","//a")',
        verdict: 'Diblokir',
        verdictTone: 'tier3',
        diff: { removed: '-', added: '-' },
        meta: {},
        prevHash: GENESIS_HASH,
        entryHash: 'abc',
        hmacSignature: 'def',
      },
    ]);
    expect(csv).toContain('row_no,timestamp,event_type,actor');
    expect(csv).toContain('"\'=IMPORTXML');
  });
});

describe('Sprint 2: Katalog Stok Simulasi, Ekspor Filter WIB, Redaksi & GAIE', () => {
  async function loginAs(store: ReturnType<typeof createIsolatedMemoryStore>, demoRole: 'Owner' | 'Staf') {
    const res = await dispatchApiRequest(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoRole }),
      }),
      store
    );
    expect(res.status).toBe(200);
    return extractSessionCookie(res);
  }

  it('melindungi GET/PATCH /api/v1/catalog/products dan mencatat perubahan stok ke ledger', async () => {
    const store = createIsolatedMemoryStore();

    const unauthRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/catalog/products'),
      store
    );
    expect(unauthRes.status).toBe(401);

    const stafCookie = await loginAs(store, 'Staf');
    const listRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/catalog/products', {
        headers: { Cookie: stafCookie },
      }),
      store
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      ok: boolean;
      products: Array<{ id: string; stockQty: number; supplierName: string; supplierCode: string }>;
    };
    expect(listJson.ok).toBe(true);
    expect(listJson.products.length).toBeGreaterThan(0);
    const targetProduct = listJson.products[0]!;
    expect(targetProduct.supplierName).toBeTruthy();
    expect(targetProduct.supplierCode).toBeTruthy();

    // Staf wajib ditolak 403 saat mengubah stok
    const stafPatch = await dispatchApiRequest(
      new Request(`http://localhost/api/v1/catalog/products/${targetProduct.id}/stock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: stafCookie },
        body: JSON.stringify({ stockQty: 6 }),
      }),
      store
    );
    expect(stafPatch.status).toBe(403);

    const ownerCookie = await loginAs(store, 'Owner');
    for (const invalidQty of [-1, 10001, 4.5, 'enam']) {
      const badRes = await dispatchApiRequest(
        new Request(`http://localhost/api/v1/catalog/products/${targetProduct.id}/stock`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ stockQty: invalidQty }),
        }),
        store
      );
      expect(badRes.status).toBe(400);
    }

    const okRes = await dispatchApiRequest(
      new Request(`http://localhost/api/v1/catalog/products/${targetProduct.id}/stock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ stockQty: 6 }),
      }),
      store
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as {
      ok: boolean;
      product: { id: string; stockQty: number };
      ledgerRowNo: number;
    };
    expect(okJson.product.stockQty).toBe(6);
    expect(okJson.ledgerRowNo).toBeGreaterThan(0);

    const afterList = await dispatchApiRequest(
      new Request('http://localhost/api/v1/catalog/products', {
        headers: { Cookie: ownerCookie },
      }),
      store
    );
    const afterJson = (await afterList.json()) as {
      products: Array<{ id: string; stockQty: number }>;
    };
    expect(afterJson.products.find((p) => p.id === targetProduct.id)?.stockQty).toBe(6);

    const ledgerRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/ledger?q=Stok%20simulasi', {
        headers: { Cookie: ownerCookie },
      }),
      store
    );
    expect(ledgerRes.status).toBe(200);
    const ledgerJson = (await ledgerRes.json()) as {
      entries: Array<{ action: string; detailTitle: string }>;
    };
    expect(
      ledgerJson.entries.some((e) => e.action.includes('STOCK_SIMULATION_UPDATED'))
    ).toBe(true);
  });

  it('mengekspor CSV ledger 15 kolom lengkap sesuai filter query & WIB serta menjaga sanitasi', async () => {
    const store = createIsolatedMemoryStore();
    const ownerCookie = await loginAs(store, 'Owner');

    // Tambahkan entri unik agar filter q & event dapat diuji akurat
    const productsRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/catalog/products', {
        headers: { Cookie: ownerCookie },
      }),
      store
    );
    const productsJson = (await productsRes.json()) as { products: Array<{ id: string }> };
    await dispatchApiRequest(
      new Request(`http://localhost/api/v1/catalog/products/${productsJson.products[0]!.id}/stock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ stockQty: 6 }),
      }),
      store
    );

    const todayWib = formatJakartaIsoDate(new Date().toISOString());
    const csvRes = await dispatchApiRequest(
      new Request(
        `http://localhost/api/v1/ledger/export?format=csv&attr=owner&fromDate=${todayWib}&toDate=${todayWib}&q=stok`,
        { headers: { Cookie: ownerCookie } }
      ),
      store
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    const lines = csvText.trim().split('\n');
    expect(lines[0]).toBe(
      'row_no,timestamp,event_type,actor,detail_title,rule_version_id,tier,decision,reason,amount_idr,model_id,prompt_version,prev_hash,entry_hash,hmac_signature'
    );
    expect(lines.length).toBeGreaterThanOrEqual(2);

    const jsonRes = await dispatchApiRequest(
      new Request(
        `http://localhost/api/v1/ledger/export?format=json&attr=owner&fromDate=${todayWib}&toDate=${todayWib}&q=stok`,
        { headers: { Cookie: ownerCookie } }
      ),
      store
    );
    expect(jsonRes.status).toBe(200);
    const jsonPayload = (await jsonRes.json()) as {
      exported_entry_count: number;
      total_entries_in_chain: number;
      applied_filters: { attr: string; q: string };
    };
    expect(jsonPayload.exported_entry_count).toBeGreaterThanOrEqual(1);
    expect(jsonPayload.total_entries_in_chain).toBeGreaterThanOrEqual(jsonPayload.exported_entry_count);
    expect(jsonPayload.applied_filters.attr).toBe('owner');
    expect(jsonPayload.applied_filters.q).toBe('stok');
  });

  it('menyimpan redactedAt setelah redaksi UU PDP dan menghitung 4 dimensi GAIE dengan benar', async () => {
    const store = createIsolatedMemoryStore();
    const ownerCookie = await loginAs(store, 'Owner');

    const redactRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/customers/%23PLG-4410/redact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({}),
      }),
      store
    );
    expect(redactRes.status).toBe(200);
    const redactJson = (await redactRes.json()) as { redactedAtIso: string };

    const consentsRes = await dispatchApiRequest(
      new Request('http://localhost/api/v1/consents', {
        headers: { Cookie: ownerCookie },
      }),
      store
    );
    const consentsJson = (await consentsRes.json()) as {
      items: Array<{ id: string; redactedAt?: string | null }>;
    };
    const row = consentsJson.items.find((c) => c.id === '#PLG-4410');
    expect(row?.redactedAt).toBe(redactJson.redactedAtIso);

    const inbox = await store.getInboxItems();
    const poItem = inbox.find((i) => i.kind === 'po')!;
    const gaie = computeItemGaieBreakdown(poItem, 3_000_000, { previewQty: 90 });
    expect(gaie.dimensions.map((d) => d.key)).toEqual([
      'regulatory',
      'proximity',
      'reversibility',
      'sensitivity',
    ]);
    expect(gaie.totalScore).toBeGreaterThan(0);
    expect(gaie.maxScore).toBe(12);
  });
});
