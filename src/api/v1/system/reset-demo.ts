import { requireOwner } from '../_lib/auth';
import { errorResponse, jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { Env, PagesContext } from '../_lib/types';

export async function handleResetDemo(
  request: Request,
  store: EdgeStore,
  env?: Env
): Promise<Response> {
  if (env?.APP_ENV === 'production' && env?.ALLOW_DEMO_LOGIN === 'false') {
    return errorResponse(
      403,
      'RESET_DEMO_DISABLED',
      'Reset Demo dinonaktifkan pada lingkungan produksi.'
    );
  }

  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  await store.resetDemo();
  return jsonResponse({
    ok: true,
    message: 'Kondisi demo dikembalikan ke preset awal 4 menit (v3, 3 antrean Inbox, 4 profil consent).',
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleResetDemo(context.request, getStore(context.env), context.env);
}
