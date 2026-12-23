import { serializeLedgerCsv } from '../../../../shared/policy-engine/csv';
import { requireOwner } from '../_lib/auth';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleExportLedger(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  // SEC-01: Ekspor audit bukti dikunci khusus untuk Owner
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const format = (url.searchParams.get('format') ?? 'json').toLowerCase();

  const [ledgerData, system, { active }, telemetry] = await Promise.all([
    store.getLedgerEntries(),
    store.getSystemState(),
    store.getPolicies(),
    store.getTelemetry(),
  ]);
  const ascending = [...ledgerData.entries].reverse();

  if (format === 'csv') {
    const csv = serializeLedgerCsv(ascending);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="scope-ledger-guardrail-sme.csv"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const payload = JSON.stringify(
    {
      store: system.storeName,
      exported_at: new Date().toISOString(),
      rule_version: active.version,
      chain_head_sha256: ledgerData.chainHead,
      signature_algorithm: 'HMAC-SHA256',
      total_entries_in_chain: ascending.length,
      total_audited_decisions: telemetry.total,
      entries: ascending,
    },
    null,
    2
  );
  return new Response(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="scope-ledger-guardrail-sme.json"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleExportLedger(context.request, getStore(context.env));
}
