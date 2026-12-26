import type { RuntimeMode } from '../../../../shared/policy-engine/types';

export interface Env {
  DB?: D1Database;
  KV?: KVNamespace;
  LEDGER_HMAC_SECRET?: string;
  APP_ENV?: string;
  ALLOW_DEMO_LOGIN?: string;
  GOOGLE_CLIENT_ID?: string;
  MICROSOFT_CLIENT_ID?: string;
  GITHUB_CLIENT_ID?: string;
  STORE_NAME?: string;
  MODEL_NAME?: string;
  LLM_API_KEY?: string;
  LLM_MODEL?: string;
  LLM_BASE_URL?: string;
  LLM_TIMEOUT_MS?: string;
  LLM_REASONING?: string;
  ASSETS?: Fetcher;
}

export interface PagesContext<Params = Record<string, string>> {
  request: Request;
  env: Env;
  params: Params;
  waitUntil?: (promise: Promise<unknown>) => void;
}

export function isProductionEnv(env?: Env): boolean {
  return env?.APP_ENV === 'production';
}

/**
 * Demo-role login is opt-in for non-production demo environments only.
 * Production is fail-closed even if ALLOW_DEMO_LOGIN is missing.
 */
export function isDemoLoginEnabled(env?: Env): boolean {
  return !isProductionEnv(env) && env?.ALLOW_DEMO_LOGIN !== 'false';
}

export function resolveRuntimeMode(env: Env): RuntimeMode {
  return env.DB ? 'cloudflare-d1' : 'mock-edge';
}

export function resolveHmacSecret(env: Env): string {
  const configured = env.LEDGER_HMAC_SECRET?.trim();
  if (configured) return configured;
  if (env.APP_ENV === 'production') {
    throw new Error('LEDGER_HMAC_SECRET wajib dikonfigurasi pada lingkungan produksi.');
  }
  return 'lumina-gate-demo-hmac-key';
}
