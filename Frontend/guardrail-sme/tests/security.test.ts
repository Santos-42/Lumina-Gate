import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sanitizeCsvCell, serializeLedgerCsv } from '../shared/policy-engine/csv';
import {
  GENESIS_HASH,
  computeEntryHash,
  computeEntryHmac,
  verifyLedgerChain,
} from '../shared/policy-engine/crypto';
import { dispatchApiRequest } from '../functions/api/v1/_router';
import { createIsolatedMemoryStore } from '../functions/api/v1/_lib/store';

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
    const expectedHmac = await computeEntryHmac(expectedHash, 'guardrail-sme-demo-hmac-key');
    expect(seedSql).toContain(expectedHash);
    expect(seedSql).toContain(expectedHmac);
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
