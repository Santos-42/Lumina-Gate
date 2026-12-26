import { parseNaturalRule } from '../../../../shared/policy-engine/parser';
import { maskFreeText } from '../../../../shared/policy-engine/privacy';
import {
  COMPILE_PROMPT_VERSION,
  compileIntentNoDb,
  isLlmKeyConfigured,
} from '../../../core/llm-compile';
import { recordLlmTelemetry, resolveLlmContext } from '../../../core/llm-telemetry';
import {
  mergeCompiledIntent,
  policyToIntentThresholds,
  uiToolsToMdTools,
} from '../../../core/intent-mapper';
import { requireAuth } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { enforceRateLimit } from '../_lib/rate-limit';
import { getStore, type EdgeStore } from '../_lib/store';
import type { Env, PagesContext } from '../_lib/types';

interface CompileBody {
  ruleText?: string;
  manualThresholdIdr?: number | null;
  manualTtlHours?: number | null;
}

export async function handleCompileIntent(
  request: Request,
  store: EdgeStore,
  env?: Env
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const rateLimited = await enforceRateLimit(request, env, 'intent-compile', {
    limit: 30,
    windowSeconds: 60,
    subjectKey: `user:${auth.session.user.id}`,
  });
  if (rateLimited) return rateLimited;

  const parsed = await readJsonBody<CompileBody>(request);
  if (!parsed.ok) return parsed.response;

  const { active } = await store.getPolicies();
  const ruleText = parsed.data.ruleText ?? '';
  const deterministic = parseNaturalRule(ruleText, {
    manualThresholdIdr: parsed.data.manualThresholdIdr,
    manualTtlHours: parsed.data.manualTtlHours,
    defaultThresholdIdr: active.maxPoTier2Idr,
    defaultMinStock: active.minStockTrigger,
    defaultTtlHours: active.tier3TtlHours,
    defaultRequirePromoConsent: active.requirePromoConsent,
  });

  // Gate A (LLM): only when a key is configured. Without a key the honest
  // deterministic preview is returned with llmUsed=false (never a hidden mock).
  if (!env || !isLlmKeyConfigured(env.LLM_API_KEY)) {
    return jsonResponse({ ok: true, compiled: deterministic, llmUsed: false });
  }

  const maskedRuleText = maskFreeText(ruleText).masked;
  const llm = await compileIntentNoDb(env, maskedRuleText, {
    thresholds: policyToIntentThresholds(active),
    permissions: uiToolsToMdTools(active.tools),
  });

  const llmCtx = resolveLlmContext(env);
  await recordLlmTelemetry(store, 'intent', COMPILE_PROMPT_VERSION, {
    provider: llmCtx.provider,
    reasoningEffort: llmCtx.effort,
    ok: llm.ok,
    errorCode: llm.ok ? undefined : llm.errorCode,
    modelId: llm.modelId,
    latencyMs: llm.latencyMs,
    retryCount: llm.retryCount,
    tokensIn: llm.tokensIn,
    tokensOut: llm.tokensOut,
    error: llm.ok ? undefined : llm.error,
  });

  if (!llm.ok) {
    await store.appendLedger({
      attribution: 'Sistem Gate',
      attrCode: 'system',
      eventType: 'blocked',
      action: 'LLM_FAILED (intent)',
      detailTitle: 'Gerbang A: Panggilan LLM Gagal',
      verdict: `Gagal (${llm.errorCode})`,
      verdictTone: 'tier3',
      diff: { removed: 'llm_call: direncanakan', added: `error: ${llm.errorCode}` },
      meta: {
        model_id: llm.modelId,
        prompt_version: COMPILE_PROMPT_VERSION,
        retry_count: llm.retryCount,
      },
    });
    const status = llm.errorCode === 'LLM_NOT_CONFIGURED' ? 503 : 502;
    return errorResponse(status, llm.errorCode, llm.error);
  }

  const merged = mergeCompiledIntent(deterministic, {
    structured: llm.structured,
    thresholds: llm.thresholds,
    permissions: llm.permissions,
    ambiguities: llm.ambiguities,
  });
  return jsonResponse({
    ok: true,
    compiled: merged,
    llmUsed: true,
    llmMeta: {
      modelId: llm.modelId,
      promptVersion: COMPILE_PROMPT_VERSION,
      latencyMs: llm.latencyMs,
      retryCount: llm.retryCount,
      tokensIn: llm.tokensIn,
      tokensOut: llm.tokensOut,
    },
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleCompileIntent(context.request, getStore(context.env), context.env);
}
