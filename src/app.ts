import { Hono } from 'hono';
import { dispatchApiRequest } from './api/v1/_router';
import { getStore } from './api/v1/_lib/store';
import type { Env } from './api/v1/_lib/types';
import { isLlmKeyConfigured } from './core/llm-compile';

export interface AppBindings extends Env {
  ASSETS?: Fetcher;
}

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const app = new Hono<{ Bindings: AppBindings }>();

app.use('*', async (c, next) => {
  await next();
  const headers = new Headers(c.res.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }
  if (c.req.path.startsWith('/api/') && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store');
  }
  c.res = new Response(c.res.body, {
    status: c.res.status,
    statusText: c.res.statusText,
    headers,
  });
});

app.get('/api/health', async (c) => {
  return c.json({
    ok: true,
    service: 'lumina-gate',
    simulation: true,
    db_ok: Boolean(c.env.DB),
    llm_model: c.env.LLM_MODEL || 'mistralai/mistral-5-nano',
    llm_key_configured: isLlmKeyConfigured(c.env.LLM_API_KEY),
  });
});

// Canonical API: /api/v1/* handled by the same dispatch the Vitest suite exercises.
app.all('/api/v1/*', async (c) => {
  try {
    const store = getStore(c.env);
    return await dispatchApiRequest(c.req.raw, store, c.env);
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : 'Terjadi kesalahan internal server.';
    const isConfigError = /LEDGER_HMAC_SECRET|Binding DB/i.test(rawMessage);
    const isProd = c.env.APP_ENV === 'production';
    const safeMessage = isProd
      ? isConfigError
        ? 'Konfigurasi server belum lengkap.'
        : 'Terjadi kesalahan internal server.'
      : rawMessage;
    return c.json(
      { ok: false, error: { code: isConfigError ? 'CONFIG_ERROR' : 'INTERNAL_ERROR', message: safeMessage } },
      500
    );
  }
});

app.all('/api/*', (c) => c.json({ ok: false, error: { code: 'ROUTE_NOT_FOUND', message: 'Endpoint tidak ditemukan.' } }, 404));

// Static SPA assets (Frontend/dist) with index fallback.
app.all('*', async (c) => {
  if (c.env.ASSETS) return c.env.ASSETS.fetch(c.req.raw);
  return c.text('Assets binding belum dikonfigurasi. Jalankan wrangler dev dengan assets Frontend/dist.', 503);
});

export default app;
