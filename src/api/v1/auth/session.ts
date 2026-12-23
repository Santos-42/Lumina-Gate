import { getActiveSession } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleSession(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const session = await getActiveSession(request, store);
  return jsonResponse({
    ok: true,
    authenticated: Boolean(session),
    user: session?.user ?? null,
    expiresAtIso: session?.expiresAtIso ?? null,
    runtimeMode: store.mode,
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleSession(context.request, getStore(context.env));
}
