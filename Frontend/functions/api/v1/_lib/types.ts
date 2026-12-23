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
  return env.LEDGER_HMAC_SECRET?.trim() || 'lumina-gate-demo-hmac-key';
}
