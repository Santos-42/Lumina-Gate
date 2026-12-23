import { requireAuth } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

// G-12: sapu massal tugas Tier 3 yang TTL-nya habis → EXPIRED_SAFE (gugur aman).
export async function handleExpireCheck(
  request: Request,
  store: ReturnType<typeof getStore>
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const expired = await store.expireStaleTier3(new Date());
  for (const id of expired) {
    await store.appendLedger({
      attribution: 'Sistem',
      attrCode: 'system',
      eventType: 'blocked',
      action: `TIER3_EXPIRED (${id})`,
      detailTitle: 'TTL Tier 3 Berakhir (Safe Default)',
      verdict: 'Gugur Aman',
      verdictTone: 'tier3',
      diff: { removed: `item: ${id} (pending)`, added: 'status: EXPIRED_SAFE (tidak dieksekusi)' },
    });
  }
  return jsonResponse({ ok: true, expiredCount: expired.length, expiredIds: expired });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleExpireCheck(context.request, getStore(context.env));
}
