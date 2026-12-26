import type {
  CatalogProduct,
  ConsentCounts,
  CustomerConsent,
  InboxItem,
  LastTier1Action,
  LedgerEntry,
  LedgerVerifyResult,
  ParsedRuleResult,
  PolicyVersion,
  ProductRecord,
  PublicSummary,
  RuntimeMode,
  SessionUser,
  TelemetrySnapshot,
  ToolPermissions,
  UserRole,
} from '@shared/policy-engine/types';
import { beginProgress, endProgress } from './progress';

export const AUTH_RESYNC_EVENT = 'lumina:auth-resync';

function notifyAuthResyncIfNeeded(path: string, status: number, code: string, message: string): void {
  if (typeof window === 'undefined') return;
  if (status === 401 && !path.includes('/api/v1/auth/login') && !path.includes('/api/v1/auth/session')) {
    window.dispatchEvent(new CustomEvent(AUTH_RESYNC_EVENT, { detail: { status, code } }));
    return;
  }
  if (
    status === 403 &&
    code !== 'RESET_DEMO_DISABLED' &&
    /FORBIDDEN|ROLE|OWNER|STAF|peran|khusus/i.test(`${code} ${message}`)
  ) {
    window.dispatchEvent(new CustomEvent(AUTH_RESYNC_EVENT, { detail: { status, code } }));
  }
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  beginProgress();
  try {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(path, {
      ...init,
      headers,
      credentials: 'include',
    });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new ApiError(
          res.status,
          'NON_JSON_RESPONSE',
          res.ok
            ? 'Respons server bukan format JSON yang valid.'
            : `Permintaan gagal dengan status ${res.status}.`
        );
      }
    }
    if (!res.ok) {
      const errObj = data.error as { code?: string; message?: string } | undefined;
      const errCode = errObj?.code ?? 'HTTP_ERROR';
      const errMessage =
        errObj?.message ??
        (typeof data.message === 'string'
          ? data.message
          : `Permintaan gagal dengan status ${res.status}.`);
      notifyAuthResyncIfNeeded(path, res.status, errCode, errMessage);
      throw new ApiError(res.status, errCode, errMessage);
    }
    return data as T;
  } finally {
    endProgress();
  }
}

export interface SessionResponse {
  ok: true;
  authenticated: boolean;
  user: SessionUser | null;
  expiresAtIso: string | null;
  runtimeMode: RuntimeMode;
}

export interface LoginResponse {
  ok: true;
  user: SessionUser;
  expiresAtIso: string;
  runtimeMode: RuntimeMode;
  message: string;
}

export interface InboxListResponse {
  ok: true;
  items: InboxItem[];
  consents: CustomerConsent[];
  counts: {
    pendingTotal: number;
    pendingTier3: number;
    pendingTier2: number;
  };
  policy: {
    activeVersion: string;
    maxPoTier2Idr: number;
    minStockTrigger: number;
    tools: ToolPermissions;
  };
  system: {
    killSwitchActive: boolean;
    killSwitchReason: string;
    autoPaused: boolean;
    consecutiveBlocks: number;
    maxConsecutiveBlocks: number;
    consentAlertText: string;
    lastTier1Action: LastTier1Action | null;
  };
}

export interface HealthResponse {
  ok: true;
  service: string;
  simulation: boolean;
  db_ok: boolean;
  llm_model: string;
  llm_key_configured: boolean;
}

export interface LedgerFilterParams {
  attr?: string;
  event?: string;
  fromDate?: string;
  toDate?: string;
  q?: string;
}

export interface LedgerListResponse {
  ok: true;
  entries: LedgerEntry[];
  totalCount: number;
  filteredCount?: number;
  totalAuditedDecisions: number;
  chainHead: string;
  chainTampered: boolean;
  lastChainVerifiedAt: string;
}

function buildLedgerQuery(filters: LedgerFilterParams = {}): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.attr && filters.attr !== 'all') params.set('attr', filters.attr);
  if (filters.event && filters.event !== 'all') params.set('event', filters.event);
  if (filters.fromDate) params.set('fromDate', filters.fromDate);
  if (filters.toDate) params.set('toDate', filters.toDate);
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  return params;
}

export const api = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),

  getSession: () => requestJson<SessionResponse>('/api/v1/auth/session'),

  login: (payload: { email: string; password: string } | { demoRole: UserRole }) =>
    requestJson<LoginResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    name: string;
    storeName: string;
    email: string;
    role: UserRole;
    password: string;
  }) =>
    requestJson<LoginResponse & { ledgerRowNo: number }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  oauthLogin: (payload: {
    provider: 'google' | 'microsoft' | 'github';
    email: string;
    name: string;
    storeName?: string;
    role?: UserRole;
  }) =>
    requestJson<LoginResponse & { ledgerRowNo: number; isNewAccount: boolean; provider: string }>(
      '/api/v1/auth/oauth',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  logout: () =>
    requestJson<{ ok: true; message: string }>('/api/v1/auth/logout', {
      method: 'POST',
    }),

  getPublicSummary: () =>
    requestJson<{ ok: true; summary: PublicSummary }>('/api/v1/public/summary'),

  getIntents: () =>
    requestJson<{ ok: true; active: PolicyVersion; history: PolicyVersion[] }>(
      '/api/v1/intents'
    ),

  compileIntent: (payload: {
    ruleText: string;
    manualThresholdIdr?: number | null;
    manualTtlHours?: number | null;
  }) =>
    requestJson<{
      ok: true;
      compiled: ParsedRuleResult;
      llmUsed?: boolean;
      llmMeta?: {
        modelId: string;
        promptVersion: string;
        latencyMs: number;
        retryCount: number;
        tokensIn: number;
        tokensOut: number;
      };
    }>('/api/v1/intents/compile', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  activateIntent: (payload: {
    ruleText: string;
    tools: ToolPermissions;
    minStockTrigger: number;
    maxPoTier2Idr: number;
    tier3TtlHours: number;
    requirePromoConsent: boolean;
  }) =>
    requestJson<{
      ok: true;
      policy: PolicyVersion;
      ledgerRowNo: number;
      warnings: string[];
      message: string;
    }>('/api/v1/intents/activate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getInbox: () => requestJson<InboxListResponse>('/api/v1/inbox'),

  updateInboxQty: (id: string, qty: number) =>
    requestJson<{
      ok: true;
      item: InboxItem;
      previousTier: 2 | 3;
      escalatedToTier3: boolean;
      message: string;
    }>(`/api/v1/inbox/${encodeURIComponent(id)}/qty`, {
      method: 'PATCH',
      body: JSON.stringify({ qty }),
    }),

  approveInbox: (id: string, editedText?: string) =>
    requestJson<{
      ok: true;
      item: InboxItem;
      ledgerRowNo: number;
      attribution: string;
      message: string;
    }>(`/api/v1/inbox/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ editedText }),
    }),

  rejectInbox: (id: string, reason: string) =>
    requestJson<{
      ok: true;
      item: InboxItem;
      ledgerRowNo: number;
      message: string;
    }>(`/api/v1/inbox/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  simulateInbox: (payload: {
    action: 'daily-monitoring' | 'undo-tier1' | 'promo-block';
    customerId?: string;
  }) =>
    requestJson<{
      ok: boolean;
      blocked?: boolean;
      autoPaused?: boolean;
      consecutiveBlocks?: number;
      ledgerRowNo?: number;
      message: string;
    }>('/api/v1/inbox/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  openInbox: (id: string) =>
    requestJson<{ ok: true; id: string; reviewOpenedAtIso: string | null; reviewRecorded?: boolean }>(
      `/api/v1/inbox/${encodeURIComponent(id)}/open`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  redactCustomer: (customerId: string) =>
    requestJson<{ ok: true; customerId: string; redactedAtIso: string; ledgerRowNo: number }>(
      `/api/v1/customers/${encodeURIComponent(customerId)}/redact`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  runAgent: (instruction?: string) =>
    requestJson<{
      ok: true;
      drafts: Array<{ type: string; title: string; draft_text: string; reasoning: string }>;
      llmMeta: { modelId: string; latencyMs: number; retryCount: number };
      message: string;
    }>('/api/v1/agent/run', {
      method: 'POST',
      body: JSON.stringify({ instruction }),
    }),

  expireCheck: () =>
    requestJson<{ ok: true; expiredCount: number; expiredIds: string[] }>(
      '/api/v1/system/expire-check',
      { method: 'POST', body: JSON.stringify({}) }
    ),

  getConsents: () =>
    requestJson<{ ok: true; items: CustomerConsent[]; counts: ConsentCounts }>(
      '/api/v1/consents'
    ),

  revokeConsent: (customerId: string, source: string) =>
    requestJson<{
      ok: true;
      consent: CustomerConsent;
      ledgerRowNo: number;
      message: string;
    }>('/api/v1/consents/revoke', {
      method: 'POST',
      body: JSON.stringify({ customerId, source }),
    }),

  renewConsent: (customerId: string, reconsentEvidence?: string) =>
    requestJson<{
      ok: true;
      consent: CustomerConsent;
      ledgerRowNo: number;
      message: string;
    }>('/api/v1/consents/renew', {
      method: 'POST',
      body: JSON.stringify({
        customerId,
        ...(reconsentEvidence ? { reconsentEvidence } : {}),
      }),
    }),

  getCatalogProducts: () =>
    requestJson<{ ok: true; products: CatalogProduct[] }>('/api/v1/catalog/products'),

  updateProductStock: (productId: string, stockQty: number) =>
    requestJson<{
      ok: true;
      product: ProductRecord;
      ledgerRowNo: number;
      message: string;
    }>(`/api/v1/catalog/products/${encodeURIComponent(productId)}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ stockQty }),
    }),

  getLedger: (filtersOrAttr: LedgerFilterParams | string = 'all', event = 'all') => {
    const filters: LedgerFilterParams =
      typeof filtersOrAttr === 'string'
        ? { attr: filtersOrAttr, event }
        : filtersOrAttr;
    const qs = buildLedgerQuery(filters).toString();
    return requestJson<LedgerListResponse>(`/api/v1/ledger${qs ? `?${qs}` : ''}`);
  },

  verifyLedger: () =>
    requestJson<{
      ok: boolean;
      verification: LedgerVerifyResult;
      message: string;
    }>('/api/v1/ledger/verify', { method: 'POST' }),

  downloadLedgerExport: async (
    format: 'json' | 'csv',
    filters: LedgerFilterParams = {}
  ): Promise<string> => {
    beginProgress();
    try {
      const params = buildLedgerQuery(filters);
      params.set('format', format);
      const res = await fetch(`/api/v1/ledger/export?${params.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const text = await res.text();
        let msg = `Gagal mengekspor ${format.toUpperCase()}.`;
        let code = 'EXPORT_FAILED';
        try {
          const json = JSON.parse(text) as { error?: { code?: string; message?: string } };
          if (json.error?.message) msg = json.error.message;
          if (json.error?.code) code = json.error.code;
        } catch {
          // ignore
        }
        notifyAuthResyncIfNeeded('/api/v1/ledger/export', res.status, code, msg);
        throw new ApiError(res.status, code, msg);
      }
      const blob = await res.blob();
      const filename =
        format === 'csv'
          ? 'scope-ledger-lumina-gate.csv'
          : 'scope-ledger-lumina-gate.json';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return filename;
    } finally {
      endProgress();
    }
  },

  getTelemetry: () =>
    requestJson<{ ok: true; telemetry: TelemetrySnapshot; runtimeMode: RuntimeMode }>(
      '/api/v1/telemetry'
    ),

  toggleKillSwitch: (activate: boolean, reason = '') =>
    requestJson<{
      ok: true;
      system: {
        killSwitchActive: boolean;
        killSwitchReason: string;
        autoPaused: boolean;
        consecutiveBlocks: number;
      };
      ledgerRowNo: number;
      message: string;
    }>('/api/v1/system/kill-switch', {
      method: 'POST',
      body: JSON.stringify({ activate, reason }),
    }),

  acknowledgeAutoPause: () =>
    requestJson<{ ok: true; ledgerRowNo: number; message: string }>(
      '/api/v1/system/acknowledge-auto-pause',
      { method: 'POST' }
    ),

  resetDemo: () =>
    requestJson<{ ok: true; message: string }>('/api/v1/system/reset-demo', {
      method: 'POST',
    }),
};
