import { requireAuth } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleTelemetry(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const telemetry = await store.getTelemetry();
  return jsonResponse({ ok: true, telemetry, runtimeMode: store.mode });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleTelemetry(context.request, getStore(context.env));
}
