import { requireAuth } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleListLedger(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const attr = url.searchParams.get('attr') ?? 'all';
  const event = url.searchParams.get('event') ?? 'all';

  const [ledgerData, system, telemetry] = await Promise.all([
    store.getLedgerEntries({ attr, event }),
    store.getSystemState(),
    store.getTelemetry(),
  ]);

  return jsonResponse({
    ok: true,
    entries: ledgerData.entries,
    totalCount: ledgerData.totalCount,
    totalAuditedDecisions: telemetry.total,
    chainHead: ledgerData.chainHead,
    chainTampered: system.chainTampered,
    lastChainVerifiedAt: system.lastChainVerifiedAt,
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListLedger(context.request, getStore(context.env));
}
