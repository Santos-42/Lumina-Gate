import { serializeLedgerCsv } from '../../../../shared/policy-engine/csv';
import { requireOwner } from '../_lib/auth';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';
import { applyLedgerFilters, parseLedgerQueryFilters } from './index';

export async function handleExportLedger(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  // SEC-01: Ekspor audit bukti dikunci khusus untuk Owner
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const format = (url.searchParams.get('format') ?? 'json').toLowerCase();
  const filters = parseLedgerQueryFilters(url);

  const [ledgerData, system, { active, history }, telemetry] = await Promise.all([
    store.getLedgerEntries({ attr: filters.attr, event: filters.event }),
    store.getSystemState(),
    store.getPolicies(),
    store.getTelemetry(),
  ]);
  const ascending = applyLedgerFilters([...ledgerData.entries].reverse(), filters);

  if (format === 'csv') {
    const csv = serializeLedgerCsv(ascending);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="scope-ledger-lumina-gate.csv"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const thresholds = {
    max_po_tier2_idr: active.maxPoTier2Idr,
    min_stock_trigger: active.minStockTrigger,
    aggregation_window_days: active.aggregationWindowDays,
    tier3_ttl_hours: active.tier3TtlHours,
    require_promo_consent: active.requirePromoConsent,
    forbid_raw_pii_to_llm: active.forbidRawPiiToLlm,
  };
  const promptVersions = Array.from(
    new Set(
      ascending
        .map((e) => e.promptVersion ?? e.meta?.prompt_version)
        .filter((v): v is string => typeof v === 'string' && v.length > 0 && v !== 'n/a'),
    ),
  );
  const payload = JSON.stringify(
    {
      simulation: true,
      store: system.storeName,
      exported_at: new Date().toISOString(),
      exported_by: { role: auth.session.user.role, name: auth.session.user.name },
      applied_filters: filters,
      rule_version: active.version,
      active_thresholds: thresholds,
      policy_versions: {
        active: {
          version: active.version,
          date_label: active.dateLabel,
          rule_text: active.ruleText,
          thresholds,
          tools: active.tools,
          scoring_config: active.scoringConfig ?? null,
        },
        archived: history
          .filter((p) => p.status === 'Arsip')
          .map((p) => ({
            version: p.version,
            date_label: p.dateLabel,
            rule_text: p.ruleText,
            max_po_tier2_idr: p.maxPoTier2Idr,
            min_stock_trigger: p.minStockTrigger,
            tier3_ttl_hours: p.tier3TtlHours,
            scoring_config: p.scoringConfig ?? null,
          })),
      },
      models_used: telemetry.llmCallsByModel,
      prompt_versions: promptVersions,
      chain_head_sha256: ledgerData.chainHead,
      signature_algorithm: 'HMAC-SHA256',
      total_entries_in_chain: ledgerData.totalCount,
      exported_entry_count: ascending.length,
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
      'Content-Disposition': 'attachment; filename="scope-ledger-lumina-gate.json"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleExportLedger(context.request, getStore(context.env));
}
