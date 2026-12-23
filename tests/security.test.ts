import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sanitizeCsvCell, serializeLedgerCsv } from '../shared/policy-engine/csv';
import {
  GENESIS_HASH,
  computeEntryHash,
  computeEntryHmac,
  verifyLedgerChain,
} from '../shared/policy-engine/crypto';
import { dispatchApiRequest } from '../src/api/v1/_router';
import { createIsolatedMemoryStore } from '../src/api/v1/_lib/store';
import { onRequest as catchallHandler } from '../src/api/v1/[[catchall]]';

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
    expect(csv).toContain('hmacSignature');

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
      verdict: 'Aturan Aktif',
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

  it('mendukung OAuth pihak ketiga (Google, Microsoft, GitHub) tanpa PII mentah di Ledger', async () => {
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
      const setCookie = res.headers.get('set-cookie') ?? '';
      expect(setCookie.toLowerCase()).toContain('lg_session=');
      expect(setCookie.toLowerCase()).toContain('httponly');

      // Login ulang dengan akun sama mengembalikan 200
      const relogin = await dispatchApiRequest(
        new Request('http://localhost/api/v1/auth/oauth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(p),
        }),
        store
      );
      expect(relogin.status).toBe(200);
    }

    const { entries } = await store.getLedgerEntries({ event: 'oauth_login' });
    expect(entries.length).toBe(6);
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
        detailTitle: 'Uji',
        verdict: 'Diblokir',
        verdictTone: 'tier3',
        diff: { removed: '-', added: '-' },
        meta: {},
        prevHash: GENESIS_HASH,
        entryHash: 'abc',
        hmacSignature: 'def',
      },
    ]);
    expect(csv).toContain('rowNo,timeWib,attribution');
    expect(csv).toContain('"\'=IMPORTXML');
  });
});
