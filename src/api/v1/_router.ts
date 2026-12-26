import { errorResponse, verifyCsrfOrigin } from './_lib/http';
import type { EdgeStore } from './_lib/store';
import { isProductionEnv, type Env } from './_lib/types';
import { handleLogin } from './auth/login';
import { handleLogout } from './auth/logout';
import { handleOAuthLogin } from './auth/oauth';
import { handleRegister } from './auth/register';
import { handleSession } from './auth/session';
import { handleListCatalogProducts, handleUpdateCatalogProductStock } from './catalog/products';
import { handleListConsents } from './consents/index';
import { handleRenewConsent } from './consents/renew';
import { handleRevokeConsent } from './consents/revoke';
import { handleInboxApprove } from './inbox/[id]/approve';
import { handleInboxQty } from './inbox/[id]/qty';
import { handleInboxReject } from './inbox/[id]/reject';
import { handleOpenInboxItem } from './inbox/[id]/open';
import { handleExpireCheck } from './system/expire-check';
import { handleRedactCustomer } from './customers/[id]/redact';
import { handleListInbox } from './inbox/index';
import { handleInboxSimulate } from './inbox/simulate';
import { handleActivateIntent } from './intents/activate';
import { handleCompileIntent } from './intents/compile';
import { handleAgentRun } from './agent/run';
import { handleListIntents } from './intents/index';
import { handleExportLedger } from './ledger/export';
import { handleListLedger } from './ledger/index';
import { handleVerifyLedger } from './ledger/verify';
import { handlePublicSummary } from './public/summary';
import { handleAcknowledgeAutoPause } from './system/acknowledge-auto-pause';
import { handleKillSwitch } from './system/kill-switch';
import { handleResetDemo } from './system/reset-demo';
import { handleTelemetry } from './telemetry/index';

function decodePathParam(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export async function dispatchApiRequest(
  request: Request,
  store: EdgeStore,
  env?: Env
): Promise<Response> {
  const csrfBlocked = verifyCsrfOrigin(request);
  if (csrfBlocked) return csrfBlocked;

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  try {
    // Auth
    if (path === '/api/v1/auth/login' && method === 'POST') return await handleLogin(request, store, env);
    if (path === '/api/v1/auth/register' && method === 'POST') {
      return await handleRegister(request, store, env);
    }
    if (path === '/api/v1/auth/oauth' && method === 'POST') {
      return await handleOAuthLogin(request, store, env);
    }
    if (path === '/api/v1/auth/logout' && method === 'POST') return await handleLogout(request, store);
    if (path === '/api/v1/auth/session' && method === 'GET') return await handleSession(request, store);

    // Public summary
    if (path === '/api/v1/public/summary' && method === 'GET') {
      return await handlePublicSummary(request, store);
    }

    // Operational Agent (Gate B)
    if (path === '/api/v1/agent/run' && method === 'POST') return await handleAgentRun(request, store, env);

    // Intents
    if (path === '/api/v1/intents' && method === 'GET') return await handleListIntents(request, store);
    if (path === '/api/v1/intents/compile' && method === 'POST') {
      return await handleCompileIntent(request, store, env);
    }
    if (path === '/api/v1/intents/activate' && method === 'POST') {
      return await handleActivateIntent(request, store);
    }

    // Inbox
    if (path === '/api/v1/inbox' && method === 'GET') return await handleListInbox(request, store);
    if (path === '/api/v1/inbox/simulate' && method === 'POST') {
      return await handleInboxSimulate(request, store);
    }

    const openMatch = path.match(/^\/api\/v1\/inbox\/([^/]+)\/open$/);
    if (openMatch?.[1] && method === 'POST') {
      const id = decodePathParam(openMatch[1]);
      if (id === null) return errorResponse(400, 'INVALID_PATH_PARAM', 'Parameter URL tidak valid.');
      return await handleOpenInboxItem(request, store, id);
    }
    if (path === '/api/v1/system/expire-check' && method === 'POST') {
      return await handleExpireCheck(request, store);
    }
    const redactMatch = path.match(/^\/api\/v1\/customers\/([^/]+)\/redact$/);
    if (redactMatch?.[1] && method === 'POST') {
      const id = decodePathParam(redactMatch[1]);
      if (id === null) return errorResponse(400, 'INVALID_PATH_PARAM', 'Parameter URL tidak valid.');
      return await handleRedactCustomer(request, store, id);
    }
    const qtyMatch = path.match(/^\/api\/v1\/inbox\/([^/]+)\/qty$/);
    if (qtyMatch?.[1] && method === 'PATCH') {
      const id = decodePathParam(qtyMatch[1]);
      if (id === null) return errorResponse(400, 'INVALID_PATH_PARAM', 'Parameter URL tidak valid.');
      return await handleInboxQty(request, store, id);
    }
    const approveMatch = path.match(/^\/api\/v1\/inbox\/([^/]+)\/approve$/);
    if (approveMatch?.[1] && method === 'POST') {
      const id = decodePathParam(approveMatch[1]);
      if (id === null) return errorResponse(400, 'INVALID_PATH_PARAM', 'Parameter URL tidak valid.');
      return await handleInboxApprove(request, store, id);
    }
    const rejectMatch = path.match(/^\/api\/v1\/inbox\/([^/]+)\/reject$/);
    if (rejectMatch?.[1] && method === 'POST') {
      const id = decodePathParam(rejectMatch[1]);
      if (id === null) return errorResponse(400, 'INVALID_PATH_PARAM', 'Parameter URL tidak valid.');
      return await handleInboxReject(request, store, id);
    }

    // Catalog (simulasi stok live)
    if (path === '/api/v1/catalog/products' && method === 'GET') {
      return await handleListCatalogProducts(request, store);
    }
    const stockMatch = path.match(/^\/api\/v1\/catalog\/products\/([^/]+)\/stock$/);
    if (stockMatch?.[1] && method === 'PATCH') {
      const id = decodePathParam(stockMatch[1]);
      if (id === null) return errorResponse(400, 'INVALID_PATH_PARAM', 'Parameter URL tidak valid.');
      return await handleUpdateCatalogProductStock(request, store, id);
    }

    // Consents
    if (path === '/api/v1/consents' && method === 'GET') return await handleListConsents(request, store);
    if (path === '/api/v1/consents/revoke' && method === 'POST') {
      return await handleRevokeConsent(request, store);
    }
    if (path === '/api/v1/consents/renew' && method === 'POST') {
      return await handleRenewConsent(request, store);
    }

    // Ledger
    if (path === '/api/v1/ledger' && method === 'GET') return await handleListLedger(request, store);
    if (path === '/api/v1/ledger/verify' && method === 'POST') {
      return await handleVerifyLedger(request, store);
    }
    if (path === '/api/v1/ledger/export' && method === 'GET') {
      return await handleExportLedger(request, store);
    }

    // Telemetry
    if (path === '/api/v1/telemetry' && method === 'GET') return await handleTelemetry(request, store);

    // System controls
    if (path === '/api/v1/system/kill-switch' && method === 'POST') {
      return await handleKillSwitch(request, store);
    }
    if (path === '/api/v1/system/acknowledge-auto-pause' && method === 'POST') {
      return await handleAcknowledgeAutoPause(request, store);
    }
    if (path === '/api/v1/system/reset-demo' && method === 'POST') {
      return await handleResetDemo(request, store, env);
    }

    return errorResponse(404, 'ROUTE_NOT_FOUND', `Endpoint ${method} ${path} tidak ditemukan.`);
  } catch (err) {
    const message = isProductionEnv(env)
      ? 'Terjadi kesalahan internal server.'
      : err instanceof Error
        ? err.message
        : 'Terjadi kesalahan internal server.';
    return errorResponse(500, 'INTERNAL_ERROR', message);
  }
}
