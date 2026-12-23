import { parseNaturalRule } from '../../../../shared/policy-engine/parser';
import type { ToolPermissions } from '../../../../shared/policy-engine/types';
import { requireOwner } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

interface ActivateBody {
  ruleText?: string;
  tools?: Partial<ToolPermissions>;
  minStockTrigger?: number;
  maxPoTier2Idr?: number;
  tier3TtlHours?: number;
  requirePromoConsent?: boolean;
}

export async function handleActivateIntent(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<ActivateBody>(request);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const { active: prev } = await store.getPolicies();
  const ruleText = String(body.ruleText ?? '').trim();
  if (!ruleText) {
    return errorResponse(400, 'EMPTY_RULE_TEXT', 'Teks aturan bisnis tidak boleh kosong.');
  }

  const compileCheck = parseNaturalRule(ruleText, {
    manualThresholdIdr:
      body.maxPoTier2Idr !== undefined ? Number(body.maxPoTier2Idr) : prev.maxPoTier2Idr,
    manualTtlHours:
      body.tier3TtlHours !== undefined ? Number(body.tier3TtlHours) : prev.tier3TtlHours,
    defaultThresholdIdr: prev.maxPoTier2Idr,
    defaultMinStock:
      body.minStockTrigger !== undefined ? Number(body.minStockTrigger) : prev.minStockTrigger,
    defaultTtlHours: prev.tier3TtlHours,
    defaultRequirePromoConsent:
      body.requirePromoConsent !== undefined
        ? Boolean(body.requirePromoConsent)
        : prev.requirePromoConsent,
  });

  if (compileCheck.conflicts.length > 0) {
    return errorResponse(400, 'RULE_CONFLICT', compileCheck.conflicts[0] ?? 'Konflik aturan terdeteksi.');
  }

  const tools: ToolPermissions = {
    readStock: body.tools?.readStock ?? prev.tools.readStock,
    draftPO: body.tools?.draftPO ?? prev.tools.draftPO,
    draftCustomerMsg: body.tools?.draftCustomerMsg ?? prev.tools.draftCustomerMsg,
  };

  const requirePromoConsent =
    compileCheck.explicitPromoConsentDirective === 'unspecified' &&
    body.requirePromoConsent !== undefined
      ? Boolean(body.requirePromoConsent)
      : compileCheck.requirePromoConsent;

  const created = await store.activatePolicy({
    actor: auth.session.user.role,
    ruleText,
    tools,
    minStockTrigger: compileCheck.minStockTrigger,
    maxPoTier2Idr: compileCheck.maxPoTier2Idr,
    tier3TtlHours: compileCheck.tier3TtlHours,
    requirePromoConsent,
  });

  const entry = await store.appendLedger({
    attribution: 'Owner',
    attrCode: 'owner',
    eventType: 'intent_activated',
    action: `INTENT_ACTIVATED (${created.version})`,
    detailTitle: `Aktivasi Aturan Bisnis ${created.version}`,
    verdict: 'Aturan Aktif',
    verdictTone: 'primary',
    diff: {
      removed: `max_po_tier2_idr: ${prev.maxPoTier2Idr} (${prev.version})`,
      added: `max_po_tier2_idr: ${created.maxPoTier2Idr} (${created.version})`,
    },
    meta: {
      min_stock_trigger: created.minStockTrigger,
      require_promo_consent: created.requirePromoConsent,
      tools_draft_po: created.tools.draftPO,
      tools_draft_msg: created.tools.draftCustomerMsg,
    },
  });

  return jsonResponse({
    ok: true,
    policy: created,
    ledgerRowNo: entry.rowNo,
    warnings: compileCheck.warnings,
    message: `Aturan ${created.version} dikunci dan diaktifkan. Routing Inbox diperbarui otomatis.`,
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleActivateIntent(context.request, getStore(context.env));
}
