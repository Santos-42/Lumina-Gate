import { Hono } from 'hono';
import { dispatchApiRequest } from './api/v1/_router';
import { getStore } from './api/v1/_lib/store';
import type { Env } from './api/v1/_lib/types';
import { compileIntentWithLlm, isLlmKeyConfigured, runAgentWithToolCalling } from './llm';
import type { Bindings } from './types';

export interface AppBindings extends Env {
  ASSETS?: Fetcher;
}

const app = new Hono<{ Bindings: AppBindings }>();

// Legacy MD endpoints kept for tooling/dock scripts (session store backed when DB present).
app.get('/api/health', async (c) => {
  const llmConfigured = isLlmKeyConfigured(c.env.LLM_API_KEY);
  return c.json({
    ok: true,
    service: 'lumina-gate',
    simulation: true,
    db_ok: Boolean(c.env.DB),
    llm_model: c.env.LLM_MODEL || 'meta/muse-ember-1.1',
    llm_key_configured: llmConfigured,
  });
});

app.post('/api/intent/parse', async (c) => {
  if (!c.env.DB) {
    return c.json(
      { ok: false, error_code: 'LLM_NOT_CONFIGURED', error: 'D1 belum terhubung untuk jalur LLM MD.' },
      503,
    );
  }
  const body = await c.req.json().catch(() => null) as { raw_text?: string } | null;
  if (!body?.raw_text?.trim()) return c.json({ ok: false, error: 'raw_text wajib diisi.' }, 400);
  const result = await compileIntentWithLlm(c.env as unknown as Bindings, c.env.DB, body.raw_text);
  const status = result.ok ? 200 : result.error_code === 'LLM_NOT_CONFIGURED' ? 503 : 502;
  return c.json(result, status);
});

app.post('/api/agent/run', async (c) => {
  if (!c.env.DB) {
    return c.json(
      { ok: false, error_code: 'LLM_NOT_CONFIGURED', error: 'D1 belum terhubung untuk jalur agen MD.' },
      503,
    );
  }
  const body = await c.req.json().catch(() => null) as { instruction?: string; ticket_ids?: string[] } | null;
  const result = await runAgentWithToolCalling(c.env as unknown as Bindings, c.env.DB, {
    instruction: body?.instruction,
    ticket_ids: Array.isArray(body?.ticket_ids) ? body!.ticket_ids!.map(String) : undefined,
  });
  const status = result.ok
    ? 200
    : result.error_code === 'BLOCKED_PAUSED'
      ? 423
      : result.error_code === 'LLM_NOT_CONFIGURED'
        ? 503
        : 502;
  return c.json(result, status);
});

// Canonical API: /api/v1/* handled by the same dispatch the Vitest suite exercises.
app.all('/api/v1/*', async (c) => {
  const store = getStore(c.env);
  return dispatchApiRequest(c.req.raw, store, c.env);
});

app.all('/api/*', (c) => c.json({ ok: false, error: { code: 'ROUTE_NOT_FOUND', message: 'Endpoint tidak ditemukan.' } }, 404));

// Static SPA assets (Frontend/dist) with index fallback.
app.all('*', async (c) => {
  if (c.env.ASSETS) return c.env.ASSETS.fetch(c.req.raw);
  return c.text('Assets binding belum dikonfigurasi. Jalankan wrangler dev dengan assets Frontend/dist.', 503);
});

export default app;
