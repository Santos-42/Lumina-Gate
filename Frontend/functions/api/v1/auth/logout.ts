import { clearSession } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleLogout(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const clearCookie = await clearSession(request, store);
  return jsonResponse(
    { ok: true, message: 'Sesi Anda telah diakhiri dengan aman.' },
    200,
    { 'Set-Cookie': clearCookie }
  );
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleLogout(context.request, getStore(context.env));
}
