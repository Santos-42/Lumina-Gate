import { formatJakartaIsoDate } from '../../../../shared/policy-engine/router';
import type { LedgerEntry } from '../../../../shared/policy-engine/types';
import { requireAuth } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export interface LedgerQueryFilters {
  attr: string;
  event: string;
  fromDate: string;
  toDate: string;
  q: string;
}

export function parseLedgerQueryFilters(url: URL): LedgerQueryFilters {
  return {
    attr: (url.searchParams.get('attr') ?? url.searchParams.get('actor') ?? 'all').trim() || 'all',
    event: (url.searchParams.get('event') ?? url.searchParams.get('eventType') ?? 'all').trim() || 'all',
    fromDate: (url.searchParams.get('fromDate') ?? '').trim(),
    toDate: (url.searchParams.get('toDate') ?? '').trim(),
    q: (url.searchParams.get('q') ?? '').trim().toLowerCase(),
  };
}

export function applyLedgerFilters(
  entries: LedgerEntry[],
  filters: LedgerQueryFilters
): LedgerEntry[] {
  return entries.filter((row) => {
    if (filters.attr && filters.attr !== 'all' && row.attrCode !== filters.attr) {
      return false;
    }
    if (filters.event && filters.event !== 'all' && row.eventType !== filters.event) {
      return false;
    }
    const wibDay = formatJakartaIsoDate(row.createdAtIso);
    if (filters.fromDate && wibDay && wibDay < filters.fromDate) return false;
    if (filters.toDate && wibDay && wibDay > filters.toDate) return false;
    if (filters.q) {
      const haystack = [
        row.action,
        row.detailTitle,
        row.attribution,
        row.eventType,
        row.verdict,
        row.decision ?? '',
        row.reason ?? '',
        row.ruleVersionId ?? '',
        row.entryHash,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(filters.q)) return false;
    }
    return true;
  });
}

export async function handleListLedger(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const filters = parseLedgerQueryFilters(new URL(request.url));

  const [ledgerData, system, telemetry] = await Promise.all([
    store.getLedgerEntries({ attr: filters.attr, event: filters.event }),
    store.getSystemState(),
    store.getTelemetry(),
  ]);
  const entries = applyLedgerFilters(ledgerData.entries, filters);

  return jsonResponse({
    ok: true,
    entries,
    // totalCount = seluruh entri rantai; filteredCount = hasil filter aktif.
    totalCount: ledgerData.totalCount,
    filteredCount: entries.length,
    totalAuditedDecisions: telemetry.total,
    chainHead: ledgerData.chainHead,
    chainTampered: system.chainTampered,
    lastChainVerifiedAt: system.lastChainVerifiedAt,
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListLedger(context.request, getStore(context.env));
}
