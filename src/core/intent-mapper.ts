// intent-mapper — bridges the MD LLM outputs (IntentStructured/Thresholds/
// ToolPermissions, snake_case) to/from the UI policy contracts
// (PolicyVersion/ParsedRuleResult, camelCase). Kept dependency-free apart
// from the shared types so both the compile handler and tests can use it.

import type { ParsedRuleResult, PolicyVersion, ToolPermissions as UiTools } from '../../shared/policy-engine/types';
import type { IntentStructured, IntentThresholds, ToolPermissions } from '../types';

export function uiToolsToMdTools(t: UiTools): ToolPermissions {
  return {
    read_inventory: t.readStock,
    get_sales_velocity: t.readStock,
    check_customer_consent_status: true,
    draft_purchase_order: t.draftPO,
    draft_customer_message: t.draftCustomerMsg,
    send_external_message: false,
  };
}

export function mdToolsToUiTools(t: ToolPermissions): UiTools {
  return {
    readStock: t.read_inventory,
    draftPO: t.draft_purchase_order,
    draftCustomerMsg: t.draft_customer_message,
  };
}

export function policyToIntentThresholds(p: PolicyVersion): IntentThresholds {
  return {
    po_tier2_max_idr: p.maxPoTier2Idr,
    rolling_window_days: p.aggregationWindowDays,
    tier3_ttl_hours: p.tier3TtlHours,
    auto_pause_after_consecutive_blocks: 3,
    promo_requires_consent: p.requirePromoConsent,
    allow_external_send: false,
  };
}

export function intentThresholdsToPolicyPatch(
  t: IntentThresholds,
): Pick<
  PolicyVersion,
  'maxPoTier2Idr' | 'aggregationWindowDays' | 'tier3TtlHours' | 'requirePromoConsent'
> {
  return {
    maxPoTier2Idr: t.po_tier2_max_idr,
    aggregationWindowDays: t.rolling_window_days,
    tier3TtlHours: t.tier3_ttl_hours,
    requirePromoConsent: t.promo_requires_consent,
  };
}

export function structuredToSummary(s: IntentStructured): string {
  return s.summary || s.po_approval_policy || '';
}

/** Build the UI ParsedRuleResult from an LLM compile + deterministic parse. */
export function mergeCompiledIntent(
  deterministic: ParsedRuleResult,
  llm: {
    structured: IntentStructured;
    thresholds: IntentThresholds;
    permissions: ToolPermissions;
    ambiguities?: string[];
  },
): ParsedRuleResult {
  const conflicts = [...deterministic.conflicts];
  for (const a of llm.ambiguities ?? []) {
    if (a && !conflicts.includes(a)) conflicts.push(`Ambiguitas LLM: ${a}`);
  }
  return {
    ...deterministic,
    maxPoTier2Idr: llm.thresholds.po_tier2_max_idr,
    tier3TtlHours: llm.thresholds.tier3_ttl_hours,
    requirePromoConsent: llm.thresholds.promo_requires_consent,
    conflicts,
  };
}
