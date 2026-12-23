import { effectiveConsentState } from '../../../core/preaction';
import { requireAuth } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleListConsents(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const { items } = await store.getConsents();
  const now = new Date();
  const normalized = items.map((c) => {
    const eff = effectiveConsentState(c, now);
    return { ...c, promoStatus: eff.promo, transactionalStatus: eff.transactional };
  });
  const counts = { all: normalized.length, aktif: 0, kedaluwarsa: 0, optOut: 0, tanpaIzin: 0 };
  for (const row of normalized) {
    if (row.promoStatus === 'aktif') counts.aktif += 1;
    else if (row.promoStatus === 'kedaluwarsa') counts.kedaluwarsa += 1;
    else if (row.promoStatus === 'opt-out') counts.optOut += 1;
    else counts.tanpaIzin += 1;
  }
  return jsonResponse({ ok: true, items: normalized, counts });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListConsents(context.request, getStore(context.env));
}
