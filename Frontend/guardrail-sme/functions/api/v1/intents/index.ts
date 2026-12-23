import { requireAuth } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleListIntents(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;
  const { active, history } = await store.getPolicies();
  return jsonResponse({ ok: true, active, history });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListIntents(context.request, getStore(context.env));
}
