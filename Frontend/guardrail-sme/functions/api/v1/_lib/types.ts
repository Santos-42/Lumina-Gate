import type { RuntimeMode } from '../../../../shared/policy-engine/types';

export interface Env {
  DB?: D1Database;
  KV?: KVNamespace;
  LEDGER_HMAC_SECRET?: string;
  APP_ENV?: string;
  STORE_NAME?: string;
  MODEL_NAME?: string;
}

export interface PagesContext<Params = Record<string, string>> {
  request: Request;
  env: Env;
  params: Params;
  waitUntil?: (promise: Promise<unknown>) => void;
}

export function resolveRuntimeMode(env: Env): RuntimeMode {
  return env.DB ? 'cloudflare-d1' : 'mock-edge';
}

export function resolveHmacSecret(env: Env): string {
  // Di produksi Cloudflare, selalu set LEDGER_HMAC_SECRET melalui `wrangler pages secret put`.
  return env.LEDGER_HMAC_SECRET?.trim() || 'guardrail-sme-demo-hmac-key';
}
