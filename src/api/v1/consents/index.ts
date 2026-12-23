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

  const { items, counts } = await store.getConsents();
  return jsonResponse({ ok: true, items, counts });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListConsents(context.request, getStore(context.env));
}
