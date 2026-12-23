import { requireOwner } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleResetDemo(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  await store.resetDemo();
  return jsonResponse({
    ok: true,
    message: 'Kondisi demo dikembalikan ke preset awal 4 menit (v3, 3 antrean Inbox, 4 profil consent).',
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleResetDemo(context.request, getStore(context.env));
}
