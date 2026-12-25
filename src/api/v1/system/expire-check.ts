import { requireOwner } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

// G-12: sapu massal tugas Tier 3 yang TTL-nya habis → EXPIRED_SAFE (gugur aman).
export async function handleExpireCheck(
  request: Request,
  store: ReturnType<typeof getStore>
): Promise<Response> {
  // Sprint 3: sweep TTL massal hanya Owner (cegah Staf memicu expiry massal).
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const expired = await store.expireStaleTier3(new Date());
  return jsonResponse({ ok: true, expiredCount: expired.length, expiredIds: expired });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleExpireCheck(context.request, getStore(context.env));
}
