import { parseNaturalRule } from '../../../../shared/policy-engine/parser';
import type { GaieScoringConfig, ToolPermissions } from '../../../../shared/policy-engine/types';
import { normalizeScoringConfig } from '../../../../shared/policy-engine/scoring';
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
  scoringConfig?: Partial<GaieScoringConfig> & {
    weights?: Partial<GaieScoringConfig['weights']>;
    minimumTier?: Partial<GaieScoringConfig['minimumTier']>;
  };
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

  // Nilai yang dikonfirmasi manusia dari pratinjau (termasuk hasil LLM) dihormati.
  const confirmedMinStock =
    body.minStockTrigger !== undefined ? Number(body.minStockTrigger) : compileCheck.minStockTrigger;
  if (!Number.isInteger(confirmedMinStock) || confirmedMinStock < 1) {
    return errorResponse(400, 'INVALID_MIN_STOCK', 'Ambang stok minimum harus bilangan bulat ≥ 1.');
  }

  const { policy: created, entry } = await store.commitPolicyActivation({
    policy: {
      actor: auth.session.user.role,
      ruleText,
      tools,
      minStockTrigger: confirmedMinStock,
      maxPoTier2Idr: compileCheck.maxPoTier2Idr,
      tier3TtlHours: compileCheck.tier3TtlHours,
      requirePromoConsent,
      scoringConfig: body.scoringConfig
        ? normalizeScoringConfig({
            ...prev.scoringConfig,
            ...body.scoringConfig,
            weights: { ...prev.scoringConfig?.weights, ...body.scoringConfig.weights },
            minimumTier: { ...prev.scoringConfig?.minimumTier, ...body.scoringConfig.minimumTier },
          })
        : normalizeScoringConfig(prev.scoringConfig),
    },
    buildLedger: (nextPolicy, prevPolicy) => ({
      attribution: 'Owner',
      attrCode: 'owner',
      eventType: 'intent_activated',
      action: `INTENT_ACTIVATED (${nextPolicy.version})`,
      detailTitle: `Aktivasi Aturan Bisnis ${nextPolicy.version}`,
      verdict: 'Aturan Aktif',
      verdictTone: 'primary',
      diff: {
        removed: `max_po_tier2_idr: ${prevPolicy.maxPoTier2Idr} (${prevPolicy.version})`,
        added: `max_po_tier2_idr: ${nextPolicy.maxPoTier2Idr} (${nextPolicy.version})`,
      },
      meta: {
        min_stock_trigger: nextPolicy.minStockTrigger,
        require_promo_consent: nextPolicy.requirePromoConsent,
        tools_draft_po: nextPolicy.tools.draftPO,
        tools_draft_msg: nextPolicy.tools.draftCustomerMsg,
        scoring_version: nextPolicy.scoringConfig?.version ?? 'gaie-v1',
      },
    }),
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
