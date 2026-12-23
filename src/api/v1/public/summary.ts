import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handlePublicSummary(store: EdgeStore): Promise<Response> {
  const summary = await store.getPublicSummary();
  return jsonResponse({ ok: true, summary });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handlePublicSummary(getStore(context.env));
}
