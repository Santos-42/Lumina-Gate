import { parseNaturalRule } from '../../../../shared/policy-engine/parser';
import { requireAuth } from '../_lib/auth';
import { jsonResponse, readJsonBody } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

interface CompileBody {
  ruleText?: string;
  manualThresholdIdr?: number | null;
  manualTtlHours?: number | null;
}

export async function handleCompileIntent(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<CompileBody>(request);
  if (!parsed.ok) return parsed.response;

  const { active } = await store.getPolicies();
  const result = parseNaturalRule(parsed.data.ruleText ?? '', {
    manualThresholdIdr: parsed.data.manualThresholdIdr,
    manualTtlHours: parsed.data.manualTtlHours,
    defaultThresholdIdr: active.maxPoTier2Idr,
    defaultMinStock: active.minStockTrigger,
    defaultTtlHours: active.tier3TtlHours,
    defaultRequirePromoConsent: active.requirePromoConsent,
  });

  return jsonResponse({ ok: true, compiled: result });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleCompileIntent(context.request, getStore(context.env));
}
