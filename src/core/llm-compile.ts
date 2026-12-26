// llm-compile: Gerbang A (intent parsing) OpenAI-compatible tanpa dependensi D1.
// Retry <= 3, timeout clamp, effort Muse Ember, max_tokens cap (D-4), usage
// tokens dikembalikan untuk dicatat ke llm_calls/telemetri. Tanpa key:
// LLM_NOT_CONFIGURED secara jujur (tidak ada mock tersembunyi).

import { maskFreeText } from '../../shared/policy-engine/privacy';
import type { IntentStructured, IntentThresholds, ToolPermissions } from '../types';
import type { Env } from '../api/v1/_lib/types';

function sanitizeLlmError(raw: string): string {
  const withoutBearer = raw.replace(/Bearer\s+[A-Za-z0-9._\-+/=]+/gi, 'Bearer [REDACTED]');
  return maskFreeText(withoutBearer).masked;
}

export const COMPILE_PROMPT_VERSION = 'intent-compiler/v1';

export type CompileIntentResult =
  | {
      ok: true;
      structured: IntentStructured;
      thresholds: IntentThresholds;
      permissions: ToolPermissions;
      ambiguities: string[];
      modelId: string;
      latencyMs: number;
      retryCount: number;
      tokensIn: number;
      tokensOut: number;
    }
  | {
      ok: false;
      errorCode: 'LLM_NOT_CONFIGURED' | 'LLM_ERROR' | 'INTENT_PARSE_FAILED';
      error: string;
      modelId: string;
      latencyMs: number;
      retryCount: number;
      tokensIn: number;
      tokensOut: number;
    };

export function isLlmKeyConfigured(key?: string): boolean {
  const t = (key ?? '').trim();
  return Boolean(t.length >= 8 && !t.startsWith('ISI_') && t !== 'your_api_key_here');
}

function parseTimeoutMs(raw?: string): number {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(Math.max(3000, Math.round(n)), 60000) : 20000;
}

function normalizeEffort(raw?: string): string {
  const v = (raw ?? 'low').trim().toLowerCase();
  return ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'].includes(v) ? v : 'low';
}

function normalizeBaseUrl(raw?: string): string {
  return (raw?.trim() || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function extractJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

type RawCompiled = {
  structured?: Partial<IntentStructured>;
  thresholds?: Partial<IntentThresholds>;
  permissions?: Partial<ToolPermissions>;
  ambiguities?: string[];
};

export async function compileIntentNoDb(
  env: Env,
  rawText: string,
  fallback: { thresholds: IntentThresholds; permissions: ToolPermissions },
): Promise<CompileIntentResult> {
  const modelId = (env.LLM_MODEL || 'mistralai/mistral-5-nano').trim();
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);

  if (!isLlmKeyConfigured(env.LLM_API_KEY)) {
    return {
      ok: false,
      errorCode: 'LLM_NOT_CONFIGURED',
      error: 'API Key LLM belum dikonfigurasi. Isi LLM_API_KEY di .dev.vars (lokal) atau Worker Secret (produksi).',
      modelId,
      latencyMs: elapsed(),
      retryCount: 0,
      tokensIn: 0,
      tokensOut: 0,
    };
  }

  const systemPrompt = [
    'Anda adalah Intent Compiler untuk sistem tata kelola agen AI UMKM bernama Lumina Gate.',
    'Tugas Anda HANYA mengubah aturan Bahasa Indonesia menjadi objek JSON valid tanpa teks tambahan di luar JSON.',
    'Patuhi konversi nominal Indonesia: "5 juta" / "5jt" / "Rp5.000.000" -> 5000000 (integer Rupiah penuh).',
    'Struktur JSON wajib: { "structured": {"allowed_actions": string[], "blocked_actions": string[], "po_approval_policy": string, "summary": string}, "thresholds": {"po_tier2_max_idr": number, "rolling_window_days": number, "tier3_ttl_hours": number, "auto_pause_after_consecutive_blocks": number, "promo_requires_consent": boolean, "allow_external_send": boolean}, "permissions": {"read_inventory": boolean, "get_sales_velocity": boolean, "check_customer_consent_status": boolean, "draft_purchase_order": boolean, "draft_customer_message": boolean, "send_external_message": boolean}, "ambiguities": string[] }',
    'Jika sebuah nilai tidak disebutkan, gunakan fallback aman yang diberikan (send_external_message: false, allow_external_send: false, promo_requires_consent: true).',
  ].join('\n');

  const safeRuleText = maskFreeText(rawText.trim()).masked;
  const userPrompt = [
    'Nilai fallback aman saat ini:',
    JSON.stringify(fallback),
    '',
    'Teks kebijakan baru dari Owner:',
    safeRuleText,
  ].join('\n');

  const baseUrl = normalizeBaseUrl(env.LLM_BASE_URL);
  const timeoutMs = parseTimeoutMs(env.LLM_TIMEOUT_MS);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${(env.LLM_API_KEY ?? '').trim()}`,
    'Content-Type': 'application/json',
  };
  if (baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://lumina-gate.local';
    headers['X-Title'] = 'Lumina Gate';
  }

  const payload: Record<string, unknown> = {
    model: modelId,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.1,
    max_tokens: 700,
  };
  if (baseUrl.includes('openrouter.ai')) {
    payload.reasoning = { effort: normalizeEffort(env.LLM_REASONING) };
  }

  let lastError = 'Gagal memanggil LLM.';
  let lastErrorCode: 'LLM_ERROR' | 'INTENT_PARSE_FAILED' = 'LLM_ERROR';
  for (let attempt = 0; attempt <= 3; attempt += 1) {
    let tokensIn = 0;
    let tokensOut = 0;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      let res: Response;
      try {
        res = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      const bodyText = await res.text();
      if (!res.ok) {
        lastError = sanitizeLlmError(`LLM HTTP ${res.status}: ${bodyText.slice(0, 240)}`);
        if (res.status === 429 || res.status >= 500) {
          if (attempt < 3) {
            await sleep(300 * (attempt + 1));
            continue;
          }
        }
        return {
          ok: false,
          errorCode: 'LLM_ERROR',
          error: lastError,
          modelId,
          latencyMs: elapsed(),
          retryCount: attempt,
          tokensIn,
          tokensOut,
        };
      }

      let content = '';
      try {
        const json = JSON.parse(bodyText) as {
          choices?: Array<{ message?: { content?: unknown } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        const c = json.choices?.[0]?.message?.content;
        content = typeof c === 'string' ? c : '';
        tokensIn = Number(json.usage?.prompt_tokens ?? 0);
        tokensOut = Number(json.usage?.completion_tokens ?? 0);
      } catch {
        content = bodyText;
      }

      const parsed = extractJson<RawCompiled>(content);
      if (!parsed?.thresholds || !parsed?.structured) {
        lastError = 'Output model tidak berupa JSON intent yang valid.';
        lastErrorCode = 'INTENT_PARSE_FAILED';
        if (attempt < 3) {
          await sleep(300 * (attempt + 1));
          continue;
        }
        return {
          ok: false,
          errorCode: 'INTENT_PARSE_FAILED',
          error: lastError,
          modelId,
          latencyMs: elapsed(),
          retryCount: attempt,
          tokensIn,
          tokensOut,
        };
      }

      return {
        ok: true,
        structured: {
          allowed_actions: parsed.structured.allowed_actions ?? [],
          blocked_actions: parsed.structured.blocked_actions ?? [],
          po_approval_policy: parsed.structured.po_approval_policy ?? 'tier2_up_to_threshold_tier3_above',
          summary: parsed.structured.summary ?? '',
        },
        thresholds: { ...fallback.thresholds, ...parsed.thresholds },
        permissions: { ...fallback.permissions, ...parsed.permissions },
        ambiguities: Array.isArray(parsed.ambiguities) ? parsed.ambiguities : [],
        modelId,
        latencyMs: elapsed(),
        retryCount: attempt,
        tokensIn,
        tokensOut,
      };
    } catch (err) {
      lastError = sanitizeLlmError(err instanceof Error ? err.message : 'Gagal memanggil LLM.');
      if (attempt < 3) {
        await sleep(300 * (attempt + 1));
        continue;
      }
    }
  }
  return {
    ok: false,
    errorCode: lastErrorCode,
    error: lastError,
    modelId,
    latencyMs: elapsed(),
    retryCount: 3,
    tokensIn: 0,
    tokensOut: 0,
  };
}
