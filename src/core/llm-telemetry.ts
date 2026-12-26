// llm-telemetry: catat panggilan LLM ke llm_calls dan perbarui penghitung
// telemetri (tokens, estimasi biaya, error) di system_state.

import type { EdgeStore } from '../api/v1/_lib/store';
import type { Env } from '../api/v1/_lib/types';

// Harga Mistral 5 Nano per 1M token (OpenRouter, Des 2026): $0.042 input / $0.120 output.
const INPUT_USD_PER_M = 0.042;
const OUTPUT_USD_PER_M = 0.12;

export interface LlmCallOutcome {
  ok: boolean;
  errorCode?: string;
  modelId: string;
  latencyMs: number;
  retryCount: number;
  tokensIn: number;
  tokensOut: number;
  error?: string;
  provider?: string;
  reasoningEffort?: string;
}

export function resolveLlmContext(env?: Env): { provider: string; effort: string } {
  const raw = env?.LLM_BASE_URL?.trim() || 'https://openrouter.ai/api/v1';
  let provider = 'openrouter.ai';
  try {
    provider = new URL(raw).hostname;
  } catch {
    provider = 'custom-provider';
  }
  const isOpenRouter = provider.includes('openrouter');
  const effortRaw = (env?.LLM_REASONING ?? '').trim().toLowerCase();
  const effort = isOpenRouter
    ? ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'].includes(effortRaw)
      ? effortRaw
      : 'low'
    : 'provider-default';
  return { provider, effort };
}

export async function recordLlmTelemetry(
  store: EdgeStore,
  gate: 'intent' | 'agent',
  promptVersion: string,
  outcome: LlmCallOutcome,
): Promise<void> {
  try {
    await store.logLlmCall({
      gate,
      model_id: outcome.modelId,
      prompt_version: promptVersion,
      latency_ms: outcome.latencyMs,
      tokens_in: outcome.tokensIn,
      tokens_out: outcome.tokensOut,
      retry_count: outcome.retryCount,
      status: outcome.ok ? 'ok' : outcome.errorCode === 'LLM_NOT_CONFIGURED' ? 'skipped' : 'error',
      error: outcome.ok ? null : outcome.error ?? outcome.errorCode ?? 'LLM error',
      provider: outcome.provider ?? null,
      reasoning_effort: outcome.reasoningEffort ?? null,
    });
    const system = await store.getSystemState();
    const cost =
      (outcome.tokensIn * INPUT_USD_PER_M + outcome.tokensOut * OUTPUT_USD_PER_M) / 1_000_000;
    await store.updateSystemState({
      tokensIn: system.tokensIn + outcome.tokensIn,
      tokensOut: system.tokensOut + outcome.tokensOut,
      llmCostUsd: Number((system.llmCostUsd + cost).toFixed(6)),
      llmErrors:
        outcome.ok || outcome.errorCode === 'LLM_NOT_CONFIGURED'
          ? system.llmErrors
          : system.llmErrors + 1,
    });
  } catch {
    // Telemetri tidak boleh menggagalkan alur utama.
  }
}
