import { describe, expect, it } from 'vitest';
import { dispatchApiRequest } from '../src/api/v1/_router';
import { createIsolatedMemoryStore } from '../src/api/v1/_lib/store';

function getCookie(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  return raw.split(';')[0] ?? '';
}

async function jsonReq(
  store: ReturnType<typeof createIsolatedMemoryStore>,
  path: string,
  method: string,
  cookie?: string,
  body?: unknown
) {
  const headers: Record<string, string> = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await dispatchApiRequest(
    new Request(`http://localhost${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
    store
  );
  return res;
}

describe('Alur End-to-End Owner & Staf Lumina Gate', () => {
  it('menyimpan dan mengembalikan storeName dinamis saat user mendaftar toko baru', async () => {
    const store = createIsolatedMemoryStore();
    const reg = await jsonReq(store, '/api/v1/auth/register', 'POST', undefined, {
      name: 'Dewi Lestari',
      storeName: 'Toko Sembako Dewi',
      email: 'dewi@sembakodewi.id',
      role: 'Owner',
      password: 'PasswordAman#88',
    });
    expect(reg.status).toBe(201);
    const cookie = getCookie(reg);

    const sessionRes = await jsonReq(store, '/api/v1/auth/session', 'GET', cookie);
    const sessionData = (await sessionRes.json()) as {
      authenticated: boolean;
      user?: { storeName: string; role: string };
    };
    expect(sessionData.authenticated).toBe(true);
    expect(sessionData.user?.storeName).toBe('Toko Sembako Dewi');
    // P0 Hardening: registrasi publik selalu menghasilkan peran Staf meski mengirim role: 'Owner'.
    expect(sessionData.user?.role).toBe('Staf');
  });

  it('menjalankan seluruh alur Owner dari Intent Studio hingga Reset Demo', async () => {
    const store = createIsolatedMemoryStore();
    const login = await jsonReq(store, '/api/v1/auth/login', 'POST', undefined, {
      email: 'owner@sumberpangan.id',
      password: 'OwnerDemo#Pass',
    });
    expect(login.status).toBe(200);
    const cookie = getCookie(login);

    // 1. Intent Studio: compile konflik vs valid -> activate v4
    const conflictRes = await jsonReq(store, '/api/v1/intents/compile', 'POST', cookie, {
      ruleText: 'Order ulang maksimal Rp3 juta bila stok < 10 unit.',
      manualThresholdIdr: 5000000,
    });
    const conflictBody = (await conflictRes.json()) as { compiled: { conflicts: string[] } };
    expect(conflictBody.compiled.conflicts.length).toBeGreaterThan(0);

    const activateRes = await jsonReq(store, '/api/v1/intents/activate', 'POST', cookie, {
      ruleText: 'Pantau stok di bawah 10 unit maksimal Rp5.000.000; wajib izin promosi aktif.',
      tools: { readStock: true, draftPO: true, draftCustomerMsg: true },
      minStockTrigger: 10,
      maxPoTier2Idr: 5000000,
      tier3TtlHours: 24,
      requirePromoConsent: true,
    });
    expect(activateRes.status).toBe(200);
    const activateBody = (await activateRes.json()) as { policy: { version: string } };
    expect(activateBody.policy.version).toBe('v4');

    // 2. Inbox: edit qty PO Beras jadi 90 -> eskalasi otomatis ke Tier 3 -> approve Tier 3
    const qtyRes = await jsonReq(store, '/api/v1/inbox/t2-brs-5kg/qty', 'PATCH', cookie, {
      qty: 90,
    });
    expect(qtyRes.status).toBe(200);
    const qtyBody = (await qtyRes.json()) as { escalatedToTier3: boolean; item: { effectiveTier: number } };
    expect(qtyBody.escalatedToTier3).toBe(true);
    expect(qtyBody.item.effectiveTier).toBe(3);

    // G-11: setelah eskalasi Tier 3, Owner harus membuka kartu alasan sebelum menyetujui.
    const openBrs = await jsonReq(store, '/api/v1/inbox/t2-brs-5kg/open', 'POST', cookie, {});
    expect(openBrs.status).toBe(200);

    const approveBrs = await jsonReq(store, '/api/v1/inbox/t2-brs-5kg/approve', 'POST', cookie, {});
    expect(approveBrs.status).toBe(200);

    // 3. Reject draf PO Minyak Goreng dengan alasan
    const rejectMgr = await jsonReq(store, '/api/v1/inbox/t3-mgr-2l/reject', 'POST', cookie, {
      reason: 'Stok gudang masih cukup untuk 2 minggu.',
    });
    expect(rejectMgr.status).toBe(200);

    // 4. Pemantauan harian + Undo Tier 1
    const monRes = await jsonReq(store, '/api/v1/inbox/simulate', 'POST', cookie, {
      action: 'daily-monitoring',
    });
    expect(monRes.status).toBe(200);

    const undoRes = await jsonReq(store, '/api/v1/inbox/simulate', 'POST', cookie, {
      action: 'undo-tier1',
    });
    expect(undoRes.status).toBe(200);

    // 5. Picu 3 blokir beruntun hingga Auto-Pause -> Acknowledge Auto-Pause
    let autoPaused = false;
    for (let i = 0; i < 3; i++) {
      const blk = await jsonReq(store, '/api/v1/inbox/simulate', 'POST', cookie, {
        action: 'promo-block',
        customerId: '#PLG-4410',
      });
      const blkBody = (await blk.json()) as { autoPaused?: boolean };
      if (blkBody.autoPaused) autoPaused = true;
    }
    expect(autoPaused).toBe(true);

    const ackRes = await jsonReq(store, '/api/v1/system/acknowledge-auto-pause', 'POST', cookie);
    expect(ackRes.status).toBe(200);

    // 6. Kill Switch aktif & pulihkan
    const ksOn = await jsonReq(store, '/api/v1/system/kill-switch', 'POST', cookie, {
      activate: true,
      reason: 'Pemeriksaan mendadak',
    });
    expect(ksOn.status).toBe(200);

    const ksOff = await jsonReq(store, '/api/v1/system/kill-switch', 'POST', cookie, {
      activate: false,
    });
    expect(ksOff.status).toBe(200);

    // 7. Consent: cabut #PLG-8842 & perbarui #PLG-3109
    const revokeRes = await jsonReq(store, '/api/v1/consents/revoke', 'POST', cookie, {
      customerId: '#PLG-8842',
      source: 'Balasan Pesan (STOP)',
    });
    expect(revokeRes.status).toBe(200);

    const renewRes = await jsonReq(store, '/api/v1/consents/renew', 'POST', cookie, {
      customerId: '#PLG-3109',
    });
    expect(renewRes.status).toBe(200);

    // 8. Ledger: filter, verifikasi SHA-256 + HMAC, ekspor JSON & CSV
    const filterRes = await jsonReq(store, '/api/v1/ledger?event=consent_revoked', 'GET', cookie);
    const filterBody = (await filterRes.json()) as { entries: Array<{ eventType: string }> };
    expect(filterBody.entries.every((e) => e.eventType === 'consent_revoked')).toBe(true);

    const verifyRes = await jsonReq(store, '/api/v1/ledger/verify', 'POST', cookie);
    expect(verifyRes.status).toBe(200);

    const expJson = await jsonReq(store, '/api/v1/ledger/export?format=json', 'GET', cookie);
    expect(expJson.status).toBe(200);
    expect(expJson.headers.get('content-disposition')).toContain('scope-ledger-lumina-gate.json');

    const expCsv = await jsonReq(store, '/api/v1/ledger/export?format=csv', 'GET', cookie);
    expect(expCsv.status).toBe(200);
    expect(expCsv.headers.get('content-disposition')).toContain('scope-ledger-lumina-gate.csv');

    // 9. Reset Demo
    const resetRes = await jsonReq(store, '/api/v1/system/reset-demo', 'POST', cookie);
    expect(resetRes.status).toBe(200);
  });

  it('menegakkan RBAC ketat pada alur penuh Staf', async () => {
    const store = createIsolatedMemoryStore();
    const login = await jsonReq(store, '/api/v1/auth/login', 'POST', undefined, {
      demoRole: 'Staf',
    });
    expect(login.status).toBe(200);
    const cookie = getCookie(login);

    // Aksi khusus Owner wajib ditolak 403
    expect(
      (
        await jsonReq(store, '/api/v1/intents/activate', 'POST', cookie, {
          ruleText: 'Pantau stok di bawah 10 unit maksimal Rp5.000.000.',
          maxPoTier2Idr: 5000000,
        })
      ).status
    ).toBe(403);
    expect((await jsonReq(store, '/api/v1/inbox/t3-mgr-2l/approve', 'POST', cookie, {})).status).toBe(403);
    expect((await jsonReq(store, '/api/v1/inbox/t3-mgr-2l/reject', 'POST', cookie, { reason: 'Tolak' })).status).toBe(403);
    expect((await jsonReq(store, '/api/v1/system/kill-switch', 'POST', cookie, { activate: true, reason: 'Uji' })).status).toBe(403);
    expect((await jsonReq(store, '/api/v1/ledger/export?format=csv', 'GET', cookie)).status).toBe(403);
    expect((await jsonReq(store, '/api/v1/system/reset-demo', 'POST', cookie)).status).toBe(403);

    // Aksi yang diizinkan untuk Staf wajib 200
    expect((await jsonReq(store, '/api/v1/inbox/t2-brs-5kg/qty', 'PATCH', cookie, { qty: 55 })).status).toBe(200);
    const approveT2 = await jsonReq(store, '/api/v1/inbox/t2-brs-5kg/approve', 'POST', cookie, {});
    expect(approveT2.status).toBe(200);
    const approveT2Body = (await approveT2.json()) as { attribution: string };
    expect(approveT2Body.attribution).toBe('AI + Edit Staf');

    expect(
      (
        await jsonReq(store, '/api/v1/inbox/simulate', 'POST', cookie, {
          action: 'daily-monitoring',
        })
      ).status
    ).toBe(200);
    expect(
      (
        await jsonReq(store, '/api/v1/consents/revoke', 'POST', cookie, {
          customerId: '#PLG-8842',
          source: 'Telepon Toko',
        })
      ).status
    ).toBe(200);
  });
});
