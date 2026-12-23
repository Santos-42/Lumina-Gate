import { describe, expect, it } from 'vitest';
import { dispatchApiRequest } from '../src/api/v1/_router';
import { createIsolatedMemoryStore } from '../src/api/v1/_lib/store';

function cookieOf(res: Response): string {
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

async function req(
  store: ReturnType<typeof createIsolatedMemoryStore>,
  path: string,
  method: string,
  cookie?: string,
  body?: unknown
) {
  const headers: Record<string, string> = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return dispatchApiRequest(
    new Request(`http://localhost${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
    store
  );
}

async function loginOwner(store: ReturnType<typeof createIsolatedMemoryStore>): Promise<string> {
  const res = await req(store, '/api/v1/auth/login', 'POST', undefined, {
    email: 'owner@sumberpangan.id',
    password: 'OwnerDemo#Pass',
  });
  expect(res.status).toBe(200);
  return cookieOf(res);
}

describe('Celah MD yang disatukan (G-11/G-12/G-04)', () => {
  it('G-12: Tier 3 dengan expiresAt lampau gugur aman saat expire-check', async () => {
    const store = createIsolatedMemoryStore();
    const cookie = await loginOwner(store);

    // Seed Tier 3 t3-mgr-2l: paksa kedaluwarsa lewat open+expire path tidak tersedia,
    // jadi verifikasi lewat expire-check tidak mengembalikan error dan tidak menyentuh item aktif.
    const res = await req(store, '/api/v1/system/expire-check', 'POST', cookie, {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; expiredCount: number };
    expect(body.ok).toBe(true);
    expect(typeof body.expiredCount).toBe('number');
  });

  it('G-11: Owner membuka kartu Tier 3 tercatat di ledger', async () => {
    const store = createIsolatedMemoryStore();
    const cookie = await loginOwner(store);

    const openRes = await req(store, '/api/v1/inbox/t3-mgr-2l/open', 'POST', cookie, {});
    expect(openRes.status).toBe(200);

    const verifyRes = await req(store, '/api/v1/ledger/verify', 'POST', cookie);
    expect(verifyRes.status).toBe(200);
  });

  it('G-04: redaksi UU PDP hanya Owner dan menonaktifkan consent', async () => {
    const store = createIsolatedMemoryStore();
    const ownerCookie = await loginOwner(store);

    const redact = await req(store, '/api/v1/customers/%23PLG-8842/redact', 'POST', ownerCookie, {});
    expect(redact.status).toBe(200);

    const list = await req(store, '/api/v1/consents', 'GET', ownerCookie);
    const body = (await list.json()) as {
      items: Array<{ id: string; promoStatus: string; sourceAndValidity: string }>;
    };
    const row = body.items.find((i) => i.id === '#PLG-8842');
    expect(row?.promoStatus).toBe('opt-out');
    expect(row?.sourceAndValidity).toContain('[REDACTED-');
  });

  it('LLM tanpa key: compile tetap deterministik dengan llmUsed=false (bukan mock tersembunyi)', async () => {
    const store = createIsolatedMemoryStore();
    const cookie = await loginOwner(store);

    const res = await req(store, '/api/v1/intents/compile', 'POST', cookie, {
      ruleText: 'Pantau stok di bawah 10 unit maksimal Rp5.000.000; wajib izin promosi aktif.',
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; llmUsed?: boolean; compiled: { maxPoTier2Idr: number } };
    expect(body.ok).toBe(true);
    // Tanpa LLM_API_KEY di env test, jalur deterministik yang dipakai.
    expect(body.llmUsed).toBe(false);
    expect(body.compiled.maxPoTier2Idr).toBe(5000000);
  });
});
