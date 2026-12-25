import { getActiveSession } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

// Ringkasan publik hanya untuk landing/status agregat. Client tanpa sesi tidak
// menerima status kill switch/auto-pause atau field turunan yang membocorkannya.
export async function handlePublicSummary(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const [summary, session] = await Promise.all([
    store.getPublicSummary(),
    getActiveSession(request, store),
  ]);
  if (!session) {
    const {
      operationalStatus: _operationalStatus,
      passedChecks: _passedChecks,
      lastBlockedLabel: _lastBlockedLabel,
      ...publicSummary
    } = summary;
    return jsonResponse({ ok: true, summary: publicSummary });
  }
  return jsonResponse({ ok: true, summary });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handlePublicSummary(context.request, getStore(context.env));
}
