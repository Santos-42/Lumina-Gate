import { errorResponse } from './_lib/http';
import type { EdgeStore } from './_lib/store';
import type { Env } from './_lib/types';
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

export async function dispatchApiRequest(
  request: Request,
  store: EdgeStore,
  env?: Env
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  try {
    // Auth
    if (path === '/api/v1/auth/login' && method === 'POST') return handleLogin(request, store, env);
    if (path === '/api/v1/auth/register' && method === 'POST') {
      return handleRegister(request, store, env);
    }
    if (path === '/api/v1/auth/oauth' && method === 'POST') {
      return handleOAuthLogin(request, store, env);
    }
    if (path === '/api/v1/auth/logout' && method === 'POST') return handleLogout(request, store);
    if (path === '/api/v1/auth/session' && method === 'GET') return handleSession(request, store);

    // Public summary
    if (path === '/api/v1/public/summary' && method === 'GET') {
      return handlePublicSummary(request, store);
    }

    // Operational Agent (Gate B)
    if (path === '/api/v1/agent/run' && method === 'POST') return handleAgentRun(request, store, env);

    // Intents
    if (path === '/api/v1/intents' && method === 'GET') return handleListIntents(request, store);
    if (path === '/api/v1/intents/compile' && method === 'POST') {
      return handleCompileIntent(request, store, env);
    }
    if (path === '/api/v1/intents/activate' && method === 'POST') {
      return handleActivateIntent(request, store);
    }

    // Inbox
    if (path === '/api/v1/inbox' && method === 'GET') return handleListInbox(request, store);
    if (path === '/api/v1/inbox/simulate' && method === 'POST') {
      return handleInboxSimulate(request, store);
    }

    const openMatch = path.match(/^\/api\/v1\/inbox\/([^/]+)\/open$/);
    if (openMatch?.[1] && method === 'POST') {
      return handleOpenInboxItem(request, store, decodeURIComponent(openMatch[1]));
    }
    if (path === '/api/v1/system/expire-check' && method === 'POST') {
      return handleExpireCheck(request, store);
    }
    const redactMatch = path.match(/^\/api\/v1\/customers\/([^/]+)\/redact$/);
    if (redactMatch?.[1] && method === 'POST') {
      return handleRedactCustomer(request, store, decodeURIComponent(redactMatch[1]));
    }
    const qtyMatch = path.match(/^\/api\/v1\/inbox\/([^/]+)\/qty$/);
    if (qtyMatch?.[1] && method === 'PATCH') {
      return handleInboxQty(request, store, decodeURIComponent(qtyMatch[1]));
    }
    const approveMatch = path.match(/^\/api\/v1\/inbox\/([^/]+)\/approve$/);
    if (approveMatch?.[1] && method === 'POST') {
      return handleInboxApprove(request, store, decodeURIComponent(approveMatch[1]));
    }
    const rejectMatch = path.match(/^\/api\/v1\/inbox\/([^/]+)\/reject$/);
    if (rejectMatch?.[1] && method === 'POST') {
      return handleInboxReject(request, store, decodeURIComponent(rejectMatch[1]));
    }

    // Catalog (simulasi stok live)
    if (path === '/api/v1/catalog/products' && method === 'GET') {
      return handleListCatalogProducts(request, store);
    }
    const stockMatch = path.match(/^\/api\/v1\/catalog\/products\/([^/]+)\/stock$/);
    if (stockMatch?.[1] && method === 'PATCH') {
      return handleUpdateCatalogProductStock(request, store, decodeURIComponent(stockMatch[1]));
    }

    // Consents
    if (path === '/api/v1/consents' && method === 'GET') return handleListConsents(request, store);
    if (path === '/api/v1/consents/revoke' && method === 'POST') {
      return handleRevokeConsent(request, store);
    }
    if (path === '/api/v1/consents/renew' && method === 'POST') {
      return handleRenewConsent(request, store);
    }

    // Ledger
    if (path === '/api/v1/ledger' && method === 'GET') return handleListLedger(request, store);
    if (path === '/api/v1/ledger/verify' && method === 'POST') {
      return handleVerifyLedger(request, store);
    }
    if (path === '/api/v1/ledger/export' && method === 'GET') {
      return handleExportLedger(request, store);
    }

    // Telemetry
    if (path === '/api/v1/telemetry' && method === 'GET') return handleTelemetry(request, store);

    // System controls
    if (path === '/api/v1/system/kill-switch' && method === 'POST') {
      return handleKillSwitch(request, store);
    }
    if (path === '/api/v1/system/acknowledge-auto-pause' && method === 'POST') {
      return handleAcknowledgeAutoPause(request, store);
    }
    if (path === '/api/v1/system/reset-demo' && method === 'POST') {
      return handleResetDemo(request, store, env);
    }

    return errorResponse(404, 'ROUTE_NOT_FOUND', `Endpoint ${method} ${path} tidak ditemukan.`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan internal server.';
    return errorResponse(500, 'INTERNAL_ERROR', message);
  }
}
