import {
  GENESIS_HASH,
  computeEntryHash,
  computeEntryHmac,
  verifyLedgerChain,
} from '../../../../shared/policy-engine/crypto';
import {
  computeHamiltonPercentages,
  formatJakartaDate,
  formatJakartaDateTime,
  formatJakartaShortTimestamp,
  formatWibTime,
  getEffectiveTier,
} from '../../../../shared/policy-engine/router';
import type {
  ConsentCounts,
  CustomerConsent,
  CustomerTicketRecord,
  GaieScoringConfig,
  HeroTaskPreview,
  InboxItem,
  LastTier1Action,
  LedgerAttrCode,
  LedgerDiff,
  LedgerEntry,
  LedgerEventType,
  LedgerVerdictTone,
  LedgerVerifyResult,
  PolicyVersion,
  ProductRecord,
  PublicSummary,
  RuntimeMode,
  SessionUser,
  SupplierRecord,
  SystemState,
  TelemetrySnapshot,
  ToolPermissions,
  UserRole,
} from '../../../../shared/policy-engine/types';
import type { ActiveSession } from './auth';
import { buildSeedDataset, type SeedUser } from './seed-data';
import { normalizeScoringConfig } from '../../../../shared/policy-engine/scoring';
import { resolveHmacSecret, resolveRuntimeMode, type Env } from './types';

export interface LlmCallLog {
  gate: 'intent' | 'agent';
  model_id: string;
  prompt_version: string;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  retry_count: number;
  status: 'ok' | 'error' | 'timeout' | 'skipped';
  error?: string | null;
  provider?: string | null;
  reasoning_effort?: string | null;
}

export interface AppendLedgerInput {
  attribution: string;
  attrCode: LedgerAttrCode;
  eventType: LedgerEventType;
  action: string;
  detailTitle: string;
  verdict: string;
  verdictTone: LedgerVerdictTone;
  diff: LedgerDiff;
  meta?: Record<string, string | number | boolean>;
  timeWib?: string;
  actionId?: string | null;
  ruleVersionId?: string | null;
  tier?: number | null;
  tierBefore?: number | null;
  tierAfter?: number | null;
  decision?: string | null;
  reason?: string | null;
  amountIdr?: number | null;
  payloadMaskedJson?: string | null;
  modelId?: string | null;
  promptVersion?: string | null;
}

export interface ActivatePolicyInput {
  actor: UserRole;
  ruleText: string;
  tools: ToolPermissions;
  minStockTrigger: number;
  maxPoTier2Idr: number;
  tier3TtlHours: number;
  requirePromoConsent: boolean;
  scoringConfig?: GaieScoringConfig;
}

export interface CreateUserInput {
  email: string;
  name: string;
  storeName: string;
  role: UserRole;
  passwordSalt: string;
  passwordHash: string;
}

export interface EdgeStore {
  readonly mode: RuntimeMode;
  readonly hmacSecret: string;

  findUserByEmail(email: string): Promise<SeedUser | null>;
  findDemoUserByRole(role: UserRole): Promise<SeedUser | null>;
  createUser(input: CreateUserInput): Promise<SeedUser>;

  saveSession(tokenHash: string, user: SessionUser, expiresAtIso: string): Promise<void>;
  getSession(tokenHash: string): Promise<ActiveSession | null>;
  deleteSession(tokenHash: string): Promise<void>;

  getSystemState(): Promise<SystemState>;
  updateSystemState(patch: Partial<SystemState>): Promise<SystemState>;

  getPolicies(): Promise<{ active: PolicyVersion; history: PolicyVersion[] }>;
  activatePolicy(input: ActivatePolicyInput): Promise<PolicyVersion>;

  getInboxItems(): Promise<InboxItem[]>;
  getInboxItemById(id: string): Promise<InboxItem | null>;
  getInboxItemByIdempotencyKey(key: string): Promise<InboxItem | null>;
  createInboxItem(item: InboxItem): Promise<InboxItem>;
  getSupplierRollingAggregate(supplier: string | null | undefined, windowDays: number, excludeId?: string): Promise<number>;
  updateInboxQty(id: string, qty: number, expiresAtIso?: string | null): Promise<InboxItem | null>;
  updateInboxResolution(
    id: string,
    status: 'approved' | 'rejected',
    opts?: { messageText?: string; rejectReason?: string }
  ): Promise<InboxItem | null>;
  markReviewOpened(id: string, atIso: string): Promise<void>;
  expireStaleTier3(now: Date): Promise<string[]>;

  getConsents(): Promise<{ items: CustomerConsent[]; counts: ConsentCounts }>;
  getConsentById(id: string): Promise<CustomerConsent | null>;
  upsertConsent(consent: CustomerConsent): Promise<CustomerConsent>;

  getLedgerEntries(filter?: {
    attr?: string;
    event?: string;
  }): Promise<{ entries: LedgerEntry[]; totalCount: number; chainHead: string }>;
  appendLedger(input: AppendLedgerInput): Promise<LedgerEntry>;
  verifyLedger(): Promise<LedgerVerifyResult>;

  getTelemetry(): Promise<TelemetrySnapshot>;
  logLlmCall(entry: LlmCallLog): Promise<void>;
  getProducts(): Promise<ProductRecord[]>;
  updateProductStock(productId: string, stockQty: number): Promise<ProductRecord | null>;
  getSuppliers(): Promise<SupplierRecord[]>;
  getOpenTickets(): Promise<CustomerTicketRecord[]>;
  getPublicSummary(): Promise<PublicSummary>;
  resetDemo(): Promise<void>;
}

function enrichInboxItem(item: InboxItem, maxPoTier2Idr: number): InboxItem {
  if (item.kind === 'po') {
    const subtotalIdr = item.qty * item.unitPrice;
    const aggregatedIdr = subtotalIdr + item.prior7DaySupplierIdr;
    const effectiveTier = getEffectiveTier(item, maxPoTier2Idr);
    return {
      ...item,
      subtotalIdr,
      aggregatedIdr,
      effectiveTier,
    };
  }
  return {
    ...item,
    effectiveTier: item.baseTier,
  };
}

function computeConsentCounts(items: CustomerConsent[]): ConsentCounts {
  const counts: ConsentCounts = {
    all: items.length,
    aktif: 0,
    kedaluwarsa: 0,
    optOut: 0,
    tanpaIzin: 0,
  };
  for (const row of items) {
    if (row.promoStatus === 'aktif') counts.aktif += 1;
    else if (row.promoStatus === 'kedaluwarsa') counts.kedaluwarsa += 1;
    else if (row.promoStatus === 'opt-out') counts.optOut += 1;
    else counts.tanpaIzin += 1;
  }
  return counts;
}

function percentileNearestRank(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[rank] ?? 0;
}

function buildTelemetrySnapshot(
  system: SystemState,
  activeVersion: string,
  ledgerEntryCount: number,
  extras?: { llmCalls?: LlmCallLog[]; ledger?: LedgerEntry[] }
): TelemetrySnapshot {
  const blockedTotal = system.blockedConsentCount + system.blockedToolCount;
  const total =
    system.tier1Count + system.tier2Count + system.tier3Count + blockedTotal;
  const [p1 = 0, p2 = 0, p3 = 0, p4 = 0] = computeHamiltonPercentages([
    system.tier1Count,
    system.tier2Count,
    system.tier3Count,
    blockedTotal,
  ]);

  const latencies = (extras?.ledger ?? [])
    .map((e) => Number(e.meta?.gate_latency_ms))
    .filter((n) => Number.isFinite(n) && n > 0);
  const gateLatencyP50 =
    latencies.length > 0 ? Math.round(percentileNearestRank(latencies, 0.5)) : system.gateLatencyP50;
  const gateLatencyP95 =
    latencies.length > 0 ? Math.round(percentileNearestRank(latencies, 0.95)) : system.gateLatencyP95;

  const calls = extras?.llmCalls ?? [];
  const byModel = new Map<string, TelemetrySnapshot['llmCallsByModel'][number]>();
  let llmRetries = 0;
  for (const c of calls) {
    llmRetries += c.retry_count;
    const prev = byModel.get(c.model_id) ?? {
      modelId: c.model_id,
      calls: 0,
      errors: 0,
      retries: 0,
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
      provider: c.provider ?? '-',
      reasoningEffort: c.reasoning_effort ?? '-',
    };
    prev.calls += 1;
    prev.errors += c.status === 'error' || c.status === 'timeout' ? 1 : 0;
    prev.retries += c.retry_count;
    prev.tokensIn += c.tokens_in;
    prev.tokensOut += c.tokens_out;
    prev.costUsd = Number(
      (
        prev.costUsd +
        (c.tokens_in * 0.07 + c.tokens_out * 0.35) / 1_000_000
      ).toFixed(6)
    );
    if (c.provider) prev.provider = c.provider;
    if (c.reasoning_effort) prev.reasoningEffort = c.reasoning_effort;
    byModel.set(c.model_id, prev);
  }

  const recentIncidents = [...(extras?.ledger ?? [])]
    .filter((e) => e.eventType === 'blocked' || Boolean(e.meta?.security_event))
    .sort((a, b) => b.rowNo - a.rowNo)
    .slice(0, 5)
    .map((e) => ({ timeWib: e.timeWib, action: e.action, verdict: e.verdict }));

  return {
    total,
    tier1Count: system.tier1Count,
    tier2Count: system.tier2Count,
    tier3Count: system.tier3Count,
    blockedTotal,
    blockedConsentCount: system.blockedConsentCount,
    blockedToolCount: system.blockedToolCount,
    p1,
    p2,
    p3,
    p4,
    gateLatencyP50,
    gateLatencyP95,
    tokensIn: system.tokensIn,
    tokensOut: system.tokensOut,
    llmErrors: system.llmErrors,
    llmCostUsd: system.llmCostUsd,
    consecutiveBlocks: system.consecutiveBlocks,
    maxConsecutiveBlocks: system.maxConsecutiveBlocks,
    activeVersion,
    ledgerEntryCount,
    modelName: system.modelName,
    killSwitchActive: system.killSwitchActive,
    autoPaused: system.autoPaused,
    llmRetries,
    llmCallsByModel: [...byModel.values()].sort((a, b) => b.calls - a.calls),
    recentIncidents,
  };
}

function buildPublicSummarySnapshot(
  mode: RuntimeMode,
  system: SystemState,
  active: PolicyVersion,
  inbox: InboxItem[],
  ledger: LedgerEntry[]
): PublicSummary {
  const telemetry = buildTelemetrySnapshot(system, active.version, ledger.length);
  const pending = inbox.filter((i) => i.status === 'pending');
  const pendingTier3 = pending.filter((i) => i.effectiveTier === 3).length;
  const pendingTier2 = pending.filter((i) => i.effectiveTier === 2).length;

  const passedChecks =
    (system.killSwitchActive ? 0 : 1) +
    (active.forbidRawPiiToLlm ? 1 : 0) +
    1 + // Konsistensi snapshot stok
    (system.consecutiveBlocks > 0 || system.autoPaused ? 0 : 1) +
    (active.tools.readStock ? 1 : 0);

  const heroTasks: HeroTaskPreview[] = pending.slice(0, 2).map((item) => ({
    id: item.id,
    tier: item.effectiveTier,
    label: item.effectiveTier === 3 ? 'TIER 3 · OWNER' : 'TIER 2 · STAF',
    title:
      item.effectiveTier === 3
        ? 'Persetujuan Pengadaan Menunggu Owner'
        : 'Draf Operasional Menunggu Tinjauan',
    nominalLabel:
      item.effectiveTier === 3 ? '> Ambang Tier 2' : 'Dalam Batas Tier 2',
  }));

  const chainHead = ledger.length
    ? (ledger[ledger.length - 1]?.entryHash ?? GENESIS_HASH)
    : GENESIS_HASH;

  return {
    runtimeMode: mode,
    storeName: system.storeName,
    modelName: system.modelName,
    modelStatus: system.modelStatus,
    activeVersion: active.version,
    maxPoTier2Idr: active.maxPoTier2Idr,
    requirePromoConsent: active.requirePromoConsent,
    readStockEnabled: active.tools.readStock,
    killSwitchActive: system.killSwitchActive,
    autoPaused: system.autoPaused,
    consecutiveBlocks: system.consecutiveBlocks,
    maxConsecutiveBlocks: system.maxConsecutiveBlocks,
    passedChecks,
    totalChecks: 5,
    gateLatencyP50: system.gateLatencyP50,
    tier1Pct: telemetry.p1,
    pendingTotal: pending.length,
    pendingTier2,
    pendingTier3,
    heroTasks,
    chainHead,
    chainValid: !system.chainTampered,
    ledgerCount: ledger.length,
    lastBlockedLabel:
      system.consecutiveBlocks > 0
        ? 'Consent Gate aktif memblokir kontak tanpa izin'
        : 'Tidak ada pelanggaran aktif',
    serverTimeWib: formatWibTime(),
  };
}

// ==================== MEMORY EDGE STORE (Fallback npm run dev & Vitest) ====================

interface MemoryState {
  initialized: boolean;
  llmCalls: LlmCallLog[];
  users: SeedUser[];
  sessions: Map<string, ActiveSession>;
  policies: PolicyVersion[];
  inbox: InboxItem[];
  consents: CustomerConsent[];
  ledger: LedgerEntry[];
  system: SystemState;
  suppliers: SupplierRecord[];
  products: ProductRecord[];
  tickets: CustomerTicketRecord[];
}

export class MemoryEdgeStore implements EdgeStore {
  readonly mode: RuntimeMode = 'mock-edge';
  readonly hmacSecret: string;
  private state: MemoryState;
  private initPromise: Promise<void> | null = null;

  constructor(hmacSecret: string) {
    this.hmacSecret = hmacSecret;
    this.state = {
      initialized: false,
      llmCalls: [],
      users: [],
      sessions: new Map(),
      policies: [],
      inbox: [],
      consents: [],
      ledger: [],
      suppliers: [],
      products: [],
      tickets: [],
      system: {
        storeName: 'Toko Sumber Pangan Jaya',
        modelName: 'Muse Ember 1.1',
        modelStatus: 'OK',
        killSwitchActive: false,
        killSwitchReason: '',
        autoPaused: false,
        consecutiveBlocks: 1,
        maxConsecutiveBlocks: 3,
        tier1Count: 97,
        tier2Count: 30,
        tier3Count: 9,
        blockedConsentCount: 4,
        blockedToolCount: 2,
        gateLatencyP50: 14,
        gateLatencyP95: 38,
        tokensIn: 48200,
        tokensOut: 12450,
        llmErrors: 0,
        llmCostUsd: 0.042,
        consentAlertText: '',
        lastTier1Action: null,
        chainTampered: false,
        lastChainVerifiedAt: formatJakartaDateTime(),
      },
    };
  }

  private async ensureInit(): Promise<void> {
    if (this.state.initialized) return;
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const seed = await buildSeedDataset(this.hmacSecret);
        this.state.users = seed.users;
        this.state.policies = seed.policies;
        this.state.inbox = seed.inbox;
        this.state.consents = seed.consents;
        this.state.ledger = seed.ledger;
        this.state.system = seed.system;
        this.state.suppliers = seed.suppliers;
        this.state.products = seed.products;
        this.state.tickets = seed.tickets;
        this.state.initialized = true;
      })();
    }
    await this.initPromise;
  }

  async findUserByEmail(email: string): Promise<SeedUser | null> {
    await this.ensureInit();
    const target = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === target) ?? null;
  }

  async findDemoUserByRole(role: UserRole): Promise<SeedUser | null> {
    await this.ensureInit();
    return this.state.users.find((u) => u.role === role) ?? null;
  }

  async createUser(input: CreateUserInput): Promise<SeedUser> {
    await this.ensureInit();
    const existing = await this.findUserByEmail(input.email);
    if (existing) {
      throw new Error('EMAIL_ALREADY_EXISTS');
    }
    const created: SeedUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      role: input.role,
      passwordSalt: input.passwordSalt,
      passwordHash: input.passwordHash,
      storeName: input.storeName.trim(),
    };
    this.state.users.push(created);
    return { ...created };
  }

  async saveSession(tokenHash: string, user: SessionUser, expiresAtIso: string): Promise<void> {
    await this.ensureInit();
    this.state.sessions.set(tokenHash, { tokenHash, user, expiresAtIso });
  }

  async getSession(tokenHash: string): Promise<ActiveSession | null> {
    await this.ensureInit();
    return this.state.sessions.get(tokenHash) ?? null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.ensureInit();
    this.state.sessions.delete(tokenHash);
  }

  async getSystemState(): Promise<SystemState> {
    await this.ensureInit();
    return { ...this.state.system };
  }

  async updateSystemState(patch: Partial<SystemState>): Promise<SystemState> {
    await this.ensureInit();
    this.state.system = { ...this.state.system, ...patch };
    return { ...this.state.system };
  }

  async getPolicies(): Promise<{ active: PolicyVersion; history: PolicyVersion[] }> {
    await this.ensureInit();
    const active =
      this.state.policies.find((p) => p.status === 'Aktif') ?? this.state.policies[0];
    if (!active) {
      throw new Error('Tidak ada kebijakan aktif.');
    }
    return {
      active: { ...active, tools: { ...active.tools } },
      history: this.state.policies.map((p) => ({ ...p, tools: { ...p.tools } })),
    };
  }

  async activatePolicy(input: ActivatePolicyInput): Promise<PolicyVersion> {
    await this.ensureInit();
    const { active } = await this.getPolicies();
    const prevNum = parseInt(active.version.replace(/\D/g, ''), 10) || 3;
    const nextVersion = `v${prevNum + 1}`;
    const now = new Date();

    this.state.policies = this.state.policies.map((p) => ({ ...p, status: 'Arsip' }));
    const created: PolicyVersion = {
      version: nextVersion,
      actor: input.actor,
      activatedAtIso: now.toISOString(),
      timestampLabel: formatJakartaShortTimestamp(now),
      dateLabel: formatJakartaDate(now).toUpperCase(),
      ruleText: input.ruleText,
      tools: { ...input.tools },
      minStockTrigger: input.minStockTrigger,
      maxPoTier2Idr: input.maxPoTier2Idr,
      aggregationWindowDays: 7,
      requirePromoConsent: input.requirePromoConsent,
      forbidRawPiiToLlm: true,
      tier3TtlHours: input.tier3TtlHours,
      scoringConfig: normalizeScoringConfig(input.scoringConfig ?? active.scoringConfig),
      status: 'Aktif',
    };
    this.state.policies.unshift(created);
    return { ...created, tools: { ...created.tools } };
  }

  async getSupplierRollingAggregate(
    supplier: string | null | undefined,
    windowDays: number,
    excludeId?: string
  ): Promise<number> {
    await this.ensureInit();
    if (!supplier) return 0;
    const cutoff = Date.now() - windowDays * 24 * 60 * 60 * 1000;
    let total = 0;
    for (const item of this.state.inbox) {
      if (item.id === excludeId) continue;
      if (item.kind !== 'po') continue;
      if (item.status !== 'pending' && item.status !== 'approved') continue;
      if (item.supplier !== supplier) continue;
      if (item.updatedAtIso && Date.parse(item.updatedAtIso) < cutoff) continue;
      total += item.qty * item.unitPrice;
    }
    return total;
  }

  async getInboxItemByIdempotencyKey(key: string): Promise<InboxItem | null> {
    await this.ensureInit();
    const found = this.state.inbox.find((item) => item.idempotencyKey === key);
    if (!found) return null;
    return this.getInboxItemById(found.id);
  }

  async createInboxItem(item: InboxItem): Promise<InboxItem> {
    await this.ensureInit();
    if (item.idempotencyKey) {
      const existing = await this.getInboxItemByIdempotencyKey(item.idempotencyKey);
      if (existing) return existing;
    }
    this.state.inbox.push({
      ...item,
      updatedAtIso: item.updatedAtIso ?? new Date().toISOString(),
    });
    return (await this.getInboxItemById(item.id)) ?? item;
  }

  async getProducts(): Promise<ProductRecord[]> {
    await this.ensureInit();
    return this.state.products.map((p) => ({ ...p }));
  }

  async updateProductStock(productId: string, stockQty: number): Promise<ProductRecord | null> {
    await this.ensureInit();
    const idx = this.state.products.findIndex((p) => p.id === productId);
    if (idx === -1) return null;
    const existing = this.state.products[idx];
    if (!existing) return null;
    const updated: ProductRecord = { ...existing, stockQty };
    this.state.products[idx] = updated;
    return { ...updated };
  }

  async getSuppliers(): Promise<SupplierRecord[]> {
    await this.ensureInit();
    return this.state.suppliers.map((s) => ({ ...s }));
  }

  async getOpenTickets(): Promise<CustomerTicketRecord[]> {
    await this.ensureInit();
    return this.state.tickets.filter((t) => t.status === 'open').map((t) => ({ ...t }));
  }

  async getInboxItems(): Promise<InboxItem[]> {
    await this.ensureInit();
    const { active } = await this.getPolicies();
    const out: InboxItem[] = [];
    for (const item of this.state.inbox) {
      const copy: InboxItem = { ...item };
      if (copy.kind === 'po') {
        copy.prior7DaySupplierIdr = await this.getSupplierRollingAggregate(
          copy.supplier,
          active.aggregationWindowDays,
          copy.id
        );
      }
      out.push(enrichInboxItem(copy, active.maxPoTier2Idr));
    }
    return out;
  }

  async getInboxItemById(id: string): Promise<InboxItem | null> {
    await this.ensureInit();
    const { active } = await this.getPolicies();
    const item = this.state.inbox.find((x) => x.id === id);
    if (!item) return null;
    const copy: InboxItem = { ...item };
    if (copy.kind === 'po') {
      copy.prior7DaySupplierIdr = await this.getSupplierRollingAggregate(
        copy.supplier,
        active.aggregationWindowDays,
        copy.id
      );
    }
    return enrichInboxItem(copy, active.maxPoTier2Idr);
  }

  async updateInboxQty(
    id: string,
    qty: number,
    expiresAtIso?: string | null
  ): Promise<InboxItem | null> {
    await this.ensureInit();
    const { active } = await this.getPolicies();
    const idx = this.state.inbox.findIndex((x) => x.id === id);
    if (idx === -1) return null;
    const existing = this.state.inbox[idx];
    if (!existing || existing.kind !== 'po') return null;
    const prior = await this.getSupplierRollingAggregate(
      existing.supplier,
      active.aggregationWindowDays,
      existing.id
    );
    const updated: InboxItem = {
      ...existing,
      qty,
      prior7DaySupplierIdr: prior,
      subtotalIdr: qty * existing.unitPrice,
      aggregatedIdr: qty * existing.unitPrice + prior,
      updatedAtIso: new Date().toISOString(),
      ...(expiresAtIso !== undefined
        ? { expiresAtIso, reviewOpenedAtIso: expiresAtIso ? null : existing.reviewOpenedAtIso ?? null }
        : {}),
    };
    this.state.inbox[idx] = updated;
    return enrichInboxItem(updated, active.maxPoTier2Idr);
  }

  async updateInboxResolution(
    id: string,
    status: 'approved' | 'rejected',
    opts?: { messageText?: string; rejectReason?: string }
  ): Promise<InboxItem | null> {
    await this.ensureInit();
    const { active } = await this.getPolicies();
    const idx = this.state.inbox.findIndex((x) => x.id === id);
    if (idx === -1) return null;
    const existing = this.state.inbox[idx];
    if (!existing || existing.status !== 'pending') return null;
    const updated: InboxItem =
      existing.kind === 'message'
        ? {
            ...existing,
            status,
            messageText: opts?.messageText?.trim() || existing.messageText,
            rejectReason: opts?.rejectReason,
            updatedAtIso: new Date().toISOString(),
          }
        : {
            ...existing,
            status,
            rejectReason: opts?.rejectReason,
            updatedAtIso: new Date().toISOString(),
          };
    const enriched = enrichInboxItem(updated, active.maxPoTier2Idr);
    this.state.inbox[idx] = enriched;
    return enriched;
  }

  async markReviewOpened(id: string, atIso: string): Promise<void> {
    await this.ensureInit();
    const idx = this.state.inbox.findIndex((x) => x.id === id);
    if (idx >= 0 && this.state.inbox[idx]) {
      this.state.inbox[idx] = { ...this.state.inbox[idx]!, reviewOpenedAtIso: atIso };
    }
  }

  async expireStaleTier3(now: Date): Promise<string[]> {
    await this.ensureInit();
    const expired: string[] = [];
    for (let i = 0; i < this.state.inbox.length; i++) {
      const item = this.state.inbox[i];
      if (!item) continue;
      const tier = item.kind === 'po' ? getEffectiveTier(item, (await this.getPolicies()).active.maxPoTier2Idr) : item.baseTier;
      if (item.status === 'pending' && tier === 3 && item.expiresAtIso) {
        if (new Date(item.expiresAtIso).getTime() <= now.getTime()) {
          this.state.inbox[i] = { ...item, status: 'expired_safe', rejectReason: 'TTL Tier 3 berakhir (safe default).', updatedAtIso: new Date().toISOString() };
          expired.push(item.id);
        }
      }
    }
    return expired;
  }

  async getConsents(): Promise<{ items: CustomerConsent[]; counts: ConsentCounts }> {
    await this.ensureInit();
    const items = this.state.consents.map((c) => ({ ...c }));
    return { items, counts: computeConsentCounts(items) };
  }

  async getConsentById(id: string): Promise<CustomerConsent | null> {
    await this.ensureInit();
    const upper = id.trim().toUpperCase();
    const found = this.state.consents.find((c) => c.id.toUpperCase() === upper);
    return found ? { ...found } : null;
  }

  async upsertConsent(consent: CustomerConsent): Promise<CustomerConsent> {
    await this.ensureInit();
    const upper = consent.id.trim().toUpperCase();
    const normalized: CustomerConsent = { ...consent, id: upper };
    const idx = this.state.consents.findIndex((c) => c.id.toUpperCase() === upper);
    if (idx >= 0) {
      this.state.consents[idx] = normalized;
    } else {
      this.state.consents.unshift(normalized);
    }
    return { ...normalized };
  }

  async getLedgerEntries(filter?: {
    attr?: string;
    event?: string;
  }): Promise<{ entries: LedgerEntry[]; totalCount: number; chainHead: string }> {
    await this.ensureInit();
    const ordered = [...this.state.ledger].sort((a, b) => a.rowNo - b.rowNo);
    const chainHead = ordered.length
      ? (ordered[ordered.length - 1]?.entryHash ?? GENESIS_HASH)
      : GENESIS_HASH;
    const filtered = ordered
      .filter((row) => {
        if (filter?.attr && filter.attr !== 'all' && row.attrCode !== filter.attr) return false;
        if (filter?.event && filter.event !== 'all' && row.eventType !== filter.event) return false;
        return true;
      })
      .reverse();
    return {
      entries: filtered.map((e) => ({ ...e, diff: { ...e.diff }, meta: { ...e.meta } })),
      totalCount: ordered.length,
      chainHead,
    };
  }

  async appendLedger(input: AppendLedgerInput): Promise<LedgerEntry> {
    await this.ensureInit();
    const { active } = await this.getPolicies();
    const prev = this.state.ledger[this.state.ledger.length - 1];
    const rowNo = prev ? prev.rowNo + 1 : 139;
    const prevHash = prev ? prev.entryHash : GENESIS_HASH;
    const now = new Date();
    const timeWib = input.timeWib ?? formatWibTime(now);
    const meta: Record<string, string | number | boolean> = {
      model:
        typeof input.meta?.model_id === 'string'
          ? input.meta.model_id
          : this.state.system.modelName.toLowerCase().replace(/\s+/g, '-'),
      rule_version: active.version,
      prompt_version:
        typeof input.meta?.prompt_version === 'string' ? input.meta.prompt_version : 'n/a',
      ...(input.meta ?? {}),
    };
    const entryHash = await computeEntryHash({
      rowNo,
      timeWib,
      attribution: input.attribution,
      eventType: input.eventType,
      action: input.action,
      detailTitle: input.detailTitle,
      verdict: input.verdict,
      decision: input.decision ?? null,
      reason: input.reason ?? null,
      amountIdr: input.amountIdr ?? null,
      prevHash,
      diff: input.diff,
      meta,
    });
    const hmacSignature = await computeEntryHmac(entryHash, this.hmacSecret);
    const entry: LedgerEntry = {
      rowNo,
      timeWib,
      createdAtIso: now.toISOString(),
      attribution: input.attribution,
      attrCode: input.attrCode,
      eventType: input.eventType,
      action: input.action,
      detailTitle: input.detailTitle,
      verdict: input.verdict,
      verdictTone: input.verdictTone,
      diff: { ...input.diff },
      meta,
      prevHash,
      entryHash,
      hmacSignature,
      actionId:
        input.actionId ??
        (typeof meta.item_id === 'string' ? meta.item_id : null),
      ruleVersionId: input.ruleVersionId ?? active.version,
      tier: input.tier ?? null,
      tierBefore: input.tierBefore ?? null,
      tierAfter: input.tierAfter ?? null,
      decision: input.decision ?? null,
      reason: input.reason ?? null,
      amountIdr: input.amountIdr ?? null,
      payloadMaskedJson: input.payloadMaskedJson ?? JSON.stringify(input.diff),
      modelId:
        input.modelId ??
        (typeof meta.model_id === 'string' ? meta.model_id : String(meta.model ?? '')),
      promptVersion:
        input.promptVersion ??
        (typeof meta.prompt_version === 'string' ? meta.prompt_version : null),
    };
    this.state.ledger.push(entry);
    return { ...entry, diff: { ...entry.diff }, meta: { ...entry.meta } };
  }

  async verifyLedger(): Promise<LedgerVerifyResult> {
    await this.ensureInit();
    const result = await verifyLedgerChain(this.state.ledger, this.hmacSecret);
    this.state.system.chainTampered = !result.valid;
    this.state.system.lastChainVerifiedAt = result.verifiedAtLabel;
    return result;
  }

  async logLlmCall(entry: LlmCallLog): Promise<void> {
    await this.ensureInit();
    this.state.llmCalls.push({ ...entry });
  }

  async getTelemetry(): Promise<TelemetrySnapshot> {
    await this.ensureInit();
    const { active } = await this.getPolicies();
    return buildTelemetrySnapshot(this.state.system, active.version, this.state.ledger.length, {
      llmCalls: this.state.llmCalls,
      ledger: this.state.ledger,
    });
  }

  async getPublicSummary(): Promise<PublicSummary> {
    await this.ensureInit();
    const { active } = await this.getPolicies();
    const inbox = await this.getInboxItems();
    return buildPublicSummarySnapshot(
      this.mode,
      this.state.system,
      active,
      inbox,
      this.state.ledger
    );
  }

  async resetDemo(): Promise<void> {
    const seed = await buildSeedDataset(this.hmacSecret);
    this.state.llmCalls = [];
    this.state.policies = seed.policies;
    this.state.inbox = seed.inbox;
    this.state.consents = seed.consents;
    this.state.ledger = seed.ledger;
    this.state.system = seed.system;
    this.state.suppliers = seed.suppliers;
    this.state.products = seed.products;
    this.state.tickets = seed.tickets;
    this.state.initialized = true;
  }

  // Hanya untuk kebutuhan test deteksi tampering di tests/security.test.ts
  async __tamperLedgerEntryForTest(rowNo: number, newAction: string): Promise<void> {
    await this.ensureInit();
    const target = this.state.ledger.find((e) => e.rowNo === rowNo);
    if (target) {
      target.action = newAction;
    }
  }

  async __addInboxItemForTest(item: InboxItem): Promise<void> {
    await this.ensureInit();
    this.state.inbox.push({ ...item });
  }

  // Hanya untuk test TTL Tier 3 (tests/md-gaps.test.ts)
  async __setInboxExpiryForTest(id: string, expiresAtIso: string | null): Promise<void> {
    await this.ensureInit();
    const idx = this.state.inbox.findIndex((x) => x.id === id);
    if (idx >= 0 && this.state.inbox[idx]) {
      this.state.inbox[idx] = {
        ...this.state.inbox[idx]!,
        expiresAtIso,
        reviewOpenedAtIso: null,
      };
    }
  }
}

// ==================== CLOUDFLARE D1 + KV EDGE STORE ====================

interface D1UserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  password_salt: string;
  password_hash: string;
  store_name: string;
}

interface D1PolicyRow {
  version: string;
  version_num: number;
  actor: UserRole;
  activated_at: string;
  timestamp_label: string;
  date_label: string;
  rule_text: string;
  tool_read_stock: number;
  tool_draft_po: number;
  tool_draft_customer_msg: number;
  min_stock_trigger: number;
  max_po_tier2_idr: number;
  aggregation_window_days: number;
  require_promo_consent: number;
  forbid_raw_pii_to_llm: number;
  tier3_ttl_hours: number;
  scoring_config_json: string | null;
  status: 'Aktif' | 'Arsip';
}

interface D1InboxRow {
  id: string;
  base_tier: 2 | 3;
  kind: 'po' | 'message';
  status: 'pending' | 'approved' | 'rejected' | 'expired_safe' | 'rolled_back';
  title: string;
  ttl: string;
  supplier: string | null;
  sku: string | null;
  qty: number | null;
  ai_qty: number | null;
  unit_label: string | null;
  unit_price: number | null;
  current_stock: number | null;
  prior_7day_supplier_idr: number | null;
  reason: string | null;
  reversibility: string | null;
  reversibility_note: string | null;
  customer_id: string | null;
  order_id: string | null;
  channel: string | null;
  purpose: 'transactional' | 'promo' | null;
  message_text: string | null;
  reject_reason: string | null;
  review_opened_at: string | null;
  expires_at: string | null;
  idempotency_key: string | null;
  model_id: string | null;
  prompt_version: string | null;
  updated_at: string;
}

interface D1ConsentRow {
  id: string;
  promo_status: 'aktif' | 'opt-out' | 'kedaluwarsa' | 'tanpa-izin';
  transactional_status: 'aktif' | 'nonaktif';
  source_and_validity: string;
  expires_at: string | null;
  updated_at_label: string;
  redacted_at?: string | null;
}

interface D1LedgerRow {
  row_no: number;
  time_wib: string;
  created_at: string;
  attribution: string;
  attr_code: LedgerAttrCode;
  event_type: LedgerEventType;
  action: string;
  detail_title: string;
  verdict: string;
  verdict_tone: LedgerVerdictTone;
  diff_json: string;
  meta_json: string;
  prev_hash: string;
  entry_hash: string;
  hmac_signature: string;
  action_id: string | null;
  rule_version_id: string | null;
  tier: number | null;
  tier_before: number | null;
  tier_after: number | null;
  decision: string | null;
  reason: string | null;
  amount_idr: number | null;
  payload_masked_json: string | null;
  model_id: string | null;
  prompt_version: string | null;
}

interface D1ProductRow {
  id: string;
  sku: string;
  name: string;
  stock_qty: number;
  min_stock: number;
  supplier_cost_idr: number;
  selling_price_idr: number;
  supplier_id: string;
  avg_daily_sales: number;
}

interface D1SupplierRow {
  id: string;
  code: string;
  name: string;
  contact_internal: string;
}

interface D1TicketRow {
  id: string;
  customer_id: string;
  channel: string;
  purpose: 'transactional' | 'promo';
  message_text: string;
  status: 'open' | 'processed';
  created_at: string;
}

interface D1LlmCallRow {
  gate: 'intent' | 'agent';
  model_id: string;
  prompt_version: string;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  retry_count: number;
  status: 'ok' | 'error' | 'timeout' | 'skipped';
  error: string | null;
  provider: string | null;
  reasoning_effort: string | null;
}

interface D1SystemRow {
  store_name: string;
  model_name: string;
  model_status: 'OK' | 'DEGRADED';
  kill_switch_active: number;
  kill_switch_reason: string;
  auto_paused: number;
  consecutive_blocks: number;
  max_consecutive_blocks: number;
  tier1_count: number;
  tier2_count: number;
  tier3_count: number;
  blocked_consent_count: number;
  blocked_tool_count: number;
  gate_latency_p50: number;
  gate_latency_p95: number;
  tokens_in: number;
  tokens_out: number;
  llm_errors: number;
  llm_cost_usd: number;
  consent_alert_text: string;
  last_tier1_json: string | null;
  chain_tampered: number;
  last_chain_verified_at: string;
}

function mapPolicyRow(r: D1PolicyRow): PolicyVersion {
  return {
    version: r.version,
    actor: r.actor,
    activatedAtIso: r.activated_at,
    timestampLabel: r.timestamp_label,
    dateLabel: r.date_label,
    ruleText: r.rule_text,
    tools: {
      readStock: Boolean(r.tool_read_stock),
      draftPO: Boolean(r.tool_draft_po),
      draftCustomerMsg: Boolean(r.tool_draft_customer_msg),
    },
    minStockTrigger: r.min_stock_trigger,
    maxPoTier2Idr: r.max_po_tier2_idr,
    aggregationWindowDays: r.aggregation_window_days,
    requirePromoConsent: Boolean(r.require_promo_consent),
    forbidRawPiiToLlm: Boolean(r.forbid_raw_pii_to_llm),
    tier3TtlHours: r.tier3_ttl_hours,
    scoringConfig: (() => {
      try {
        return r.scoring_config_json ? normalizeScoringConfig(JSON.parse(r.scoring_config_json)) : undefined;
      } catch {
        return undefined;
      }
    })(),
    status: r.status,
  };
}

function mapInboxRow(r: D1InboxRow, maxPoTier2Idr: number): InboxItem {
  if (r.kind === 'po') {
    const qty = r.qty ?? 0;
    const unitPrice = r.unit_price ?? 0;
    const prior = r.prior_7day_supplier_idr ?? 0;
    const base: InboxItem = {
      id: r.id,
      baseTier: r.base_tier,
      effectiveTier: r.base_tier,
      kind: 'po',
      status: r.status,
      title: r.title,
      ttl: r.ttl,
      rejectReason: r.reject_reason ?? undefined,
      supplier: r.supplier ?? '-',
      sku: r.sku ?? '-',
      qty,
      aiQty: r.ai_qty ?? qty,
      unitLabel: r.unit_label ?? 'unit',
      unitPrice,
      currentStock: r.current_stock ?? 0,
      prior7DaySupplierIdr: prior,
      subtotalIdr: qty * unitPrice,
      aggregatedIdr: qty * unitPrice + prior,
      reason: r.reason ?? '',
      reversibility: r.reversibility ?? 'Sedang',
      reversibilityNote: r.reversibility_note ?? '',
      reviewOpenedAtIso: r.review_opened_at ?? null,
      expiresAtIso: r.expires_at ?? null,
      idempotencyKey: r.idempotency_key ?? undefined,
      modelId: r.model_id ?? null,
      promptVersion: r.prompt_version ?? null,
      updatedAtIso: r.updated_at,
    };
    return enrichInboxItem(base, maxPoTier2Idr);
  }
  return {
    id: r.id,
    baseTier: r.base_tier,
    effectiveTier: r.base_tier,
    kind: 'message',
    status: r.status,
    title: r.title,
    ttl: r.ttl,
    rejectReason: r.reject_reason ?? undefined,
    customerId: r.customer_id ?? '',
    orderId: r.order_id ?? '',
    channel: r.channel ?? 'WhatsApp Toko (Simulasi)',
    purpose: r.purpose ?? 'transactional',
    messageText: r.message_text ?? '',
    reviewOpenedAtIso: r.review_opened_at ?? null,
    expiresAtIso: r.expires_at ?? null,
    idempotencyKey: r.idempotency_key ?? undefined,
    modelId: r.model_id ?? null,
    promptVersion: r.prompt_version ?? null,
    updatedAtIso: r.updated_at,
  };
}

function mapLedgerRow(r: D1LedgerRow): LedgerEntry {
  return {
    rowNo: r.row_no,
    timeWib: r.time_wib,
    createdAtIso: r.created_at,
    attribution: r.attribution,
    attrCode: r.attr_code,
    eventType: r.event_type,
    action: r.action,
    detailTitle: r.detail_title,
    verdict: r.verdict,
    verdictTone: r.verdict_tone,
    diff: JSON.parse(r.diff_json) as LedgerDiff,
    meta: JSON.parse(r.meta_json) as Record<string, string | number | boolean>,
    prevHash: r.prev_hash,
    entryHash: r.entry_hash,
    hmacSignature: r.hmac_signature,
    actionId: r.action_id ?? null,
    ruleVersionId: r.rule_version_id ?? null,
    tier: r.tier ?? null,
    tierBefore: r.tier_before ?? null,
    tierAfter: r.tier_after ?? null,
    decision: r.decision ?? null,
    reason: r.reason ?? null,
    amountIdr: r.amount_idr ?? null,
    payloadMaskedJson: r.payload_masked_json ?? null,
    modelId: r.model_id ?? null,
    promptVersion: r.prompt_version ?? null,
  };
}

function mapSystemRow(r: D1SystemRow): SystemState {
  return {
    storeName: r.store_name,
    modelName: r.model_name,
    modelStatus: r.model_status,
    killSwitchActive: Boolean(r.kill_switch_active),
    killSwitchReason: r.kill_switch_reason,
    autoPaused: Boolean(r.auto_paused),
    consecutiveBlocks: r.consecutive_blocks,
    maxConsecutiveBlocks: r.max_consecutive_blocks,
    tier1Count: r.tier1_count,
    tier2Count: r.tier2_count,
    tier3Count: r.tier3_count,
    blockedConsentCount: r.blocked_consent_count,
    blockedToolCount: r.blocked_tool_count,
    gateLatencyP50: r.gate_latency_p50,
    gateLatencyP95: r.gate_latency_p95,
    tokensIn: r.tokens_in,
    tokensOut: r.tokens_out,
    llmErrors: r.llm_errors,
    llmCostUsd: r.llm_cost_usd,
    consentAlertText: r.consent_alert_text,
    lastTier1Action: r.last_tier1_json
      ? (JSON.parse(r.last_tier1_json) as LastTier1Action)
      : null,
    chainTampered: Boolean(r.chain_tampered),
    lastChainVerifiedAt: r.last_chain_verified_at,
  };
}

class D1EdgeStore implements EdgeStore {
  readonly mode: RuntimeMode = 'cloudflare-d1';
  readonly hmacSecret: string;
  private db: D1Database;
  private kv?: KVNamespace;

  constructor(db: D1Database, hmacSecret: string, kv?: KVNamespace) {
    this.db = db;
    this.hmacSecret = hmacSecret;
    this.kv = kv;
  }

  async findUserByEmail(email: string): Promise<SeedUser | null> {
    const row = await this.db
      .prepare('SELECT id, email, name, role, password_salt, password_hash, store_name FROM users WHERE lower(email) = lower(?) LIMIT 1')
      .bind(email.trim())
      .first<D1UserRow>();
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      passwordSalt: row.password_salt,
      passwordHash: row.password_hash,
      storeName: row.store_name,
    };
  }

  async findDemoUserByRole(role: UserRole): Promise<SeedUser | null> {
    const row = await this.db
      .prepare('SELECT id, email, name, role, password_salt, password_hash, store_name FROM users WHERE role = ? LIMIT 1')
      .bind(role)
      .first<D1UserRow>();
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      passwordSalt: row.password_salt,
      passwordHash: row.password_hash,
      storeName: row.store_name,
    };
  }

  async createUser(input: CreateUserInput): Promise<SeedUser> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    try {
      await this.db
        .prepare(
          `INSERT INTO users (id, email, name, role, password_salt, password_hash, store_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          normalizedEmail,
          input.name.trim(),
          input.role,
          input.passwordSalt,
          input.passwordHash,
          input.storeName.trim(),
          nowIso
        )
        .run();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/UNIQUE|constraint/i.test(msg)) {
        throw new Error('EMAIL_ALREADY_EXISTS');
      }
      throw err;
    }
    return {
      id,
      email: normalizedEmail,
      name: input.name.trim(),
      role: input.role,
      passwordSalt: input.passwordSalt,
      passwordHash: input.passwordHash,
      storeName: input.storeName.trim(),
    };
  }

  async saveSession(tokenHash: string, user: SessionUser, expiresAtIso: string): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.db
      .prepare('INSERT INTO sessions (token_hash, user_id, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(tokenHash, user.id, user.role, expiresAtIso, nowIso)
      .run();
    if (this.kv) {
      const payload: ActiveSession = { tokenHash, user, expiresAtIso };
      await this.kv.put(`session:${tokenHash}`, JSON.stringify(payload), {
        expirationTtl: 60 * 60 * 24,
      });
    }
  }

  async getSession(tokenHash: string): Promise<ActiveSession | null> {
    // D1 menjadi sumber kebenaran agar perubahan role/logout tidak pernah membaca cache KV stale.
    const row = await this.db
      .prepare(
        `SELECT s.token_hash, s.expires_at, u.id, u.email, u.name, u.role, u.store_name
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? LIMIT 1`
      )
      .bind(tokenHash)
      .first<{
        token_hash: string;
        expires_at: string;
        id: string;
        email: string;
        name: string;
        role: UserRole;
        store_name: string;
      }>();
    if (!row || Date.parse(row.expires_at) <= Date.now()) {
      if (this.kv) {
        try {
          await this.kv.delete(`session:${tokenHash}`);
        } catch {
          // ignore cache delete error
        }
      }
      return null;
    }
    const activeSession: ActiveSession = {
      tokenHash: row.token_hash,
      expiresAtIso: row.expires_at,
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        storeName: row.store_name,
      },
    };
    if (this.kv) {
      try {
        await this.kv.put(`session:${tokenHash}`, JSON.stringify(activeSession), {
          expirationTtl: 60 * 60 * 24,
        });
      } catch {
        // ignore cache refresh error
      }
    }
    return activeSession;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    try {
      await this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    } finally {
      if (this.kv) {
        try {
          await this.kv.delete(`session:${tokenHash}`);
        } catch {
          // ignore cache delete error
        }
      }
    }
  }

  async getSystemState(): Promise<SystemState> {
    const row = await this.db
      .prepare('SELECT * FROM system_state WHERE id = 1 LIMIT 1')
      .first<D1SystemRow>();
    if (!row) {
      throw new Error('Baris system_state belum di-seed.');
    }
    return mapSystemRow(row);
  }

  async updateSystemState(patch: Partial<SystemState>): Promise<SystemState> {
    const current = await this.getSystemState();
    const next: SystemState = { ...current, ...patch };
    await this.db
      .prepare(
        `UPDATE system_state SET
          model_status = ?,
          kill_switch_active = ?,
          kill_switch_reason = ?,
          auto_paused = ?,
          consecutive_blocks = ?,
          tier1_count = ?,
          tier2_count = ?,
          tier3_count = ?,
          blocked_consent_count = ?,
          blocked_tool_count = ?,
          gate_latency_p50 = ?,
          gate_latency_p95 = ?,
          tokens_in = ?,
          tokens_out = ?,
          llm_errors = ?,
          llm_cost_usd = ?,
          consent_alert_text = ?,
          last_tier1_json = ?,
          chain_tampered = ?,
          last_chain_verified_at = ?,
          updated_at = ?
         WHERE id = 1`
      )
      .bind(
        next.modelStatus,
        next.killSwitchActive ? 1 : 0,
        next.killSwitchReason,
        next.autoPaused ? 1 : 0,
        next.consecutiveBlocks,
        next.tier1Count,
        next.tier2Count,
        next.tier3Count,
        next.blockedConsentCount,
        next.blockedToolCount,
        next.gateLatencyP50,
        next.gateLatencyP95,
        next.tokensIn,
        next.tokensOut,
        next.llmErrors,
        next.llmCostUsd,
        next.consentAlertText,
        next.lastTier1Action ? JSON.stringify(next.lastTier1Action) : null,
        next.chainTampered ? 1 : 0,
        next.lastChainVerifiedAt,
        new Date().toISOString()
      )
      .run();
    return next;
  }

  async getPolicies(): Promise<{ active: PolicyVersion; history: PolicyVersion[] }> {
    const { results } = await this.db
      .prepare('SELECT * FROM policy_versions ORDER BY version_num DESC')
      .all<D1PolicyRow>();
    const history = (results ?? []).map(mapPolicyRow);
    const active = history.find((p) => p.status === 'Aktif') ?? history[0];
    if (!active) {
      throw new Error('Tidak ada policy_versions di D1.');
    }
    return { active, history };
  }

  async activatePolicy(input: ActivatePolicyInput): Promise<PolicyVersion> {
    const { active: prevActive } = await this.getPolicies();
    const maxRow = await this.db
      .prepare('SELECT COALESCE(MAX(version_num), 3) AS max_num FROM policy_versions')
      .first<{ max_num: number }>();
    const nextNum = (maxRow?.max_num ?? 3) + 1;
    const nextVersion = `v${nextNum}`;
    const now = new Date();
    const scoringConfig = normalizeScoringConfig(input.scoringConfig ?? prevActive.scoringConfig);
    const created: PolicyVersion = {
      version: nextVersion,
      actor: input.actor,
      activatedAtIso: now.toISOString(),
      timestampLabel: formatJakartaShortTimestamp(now),
      dateLabel: formatJakartaDate(now).toUpperCase(),
      ruleText: input.ruleText,
      tools: { ...input.tools },
      minStockTrigger: input.minStockTrigger,
      maxPoTier2Idr: input.maxPoTier2Idr,
      aggregationWindowDays: 7,
      requirePromoConsent: input.requirePromoConsent,
      forbidRawPiiToLlm: true,
      tier3TtlHours: input.tier3TtlHours,
      scoringConfig,
      status: 'Aktif',
    };
    await this.db.batch([
      this.db.prepare("UPDATE policy_versions SET status = 'Arsip' WHERE status = 'Aktif'"),
      this.db
        .prepare(
          `INSERT INTO policy_versions (
            version, version_num, actor, activated_at, timestamp_label, date_label,
            rule_text, tool_read_stock, tool_draft_po, tool_draft_customer_msg,
            min_stock_trigger, max_po_tier2_idr, aggregation_window_days,
            require_promo_consent, forbid_raw_pii_to_llm, tier3_ttl_hours, scoring_config_json, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')`
        )
        .bind(
          created.version,
          nextNum,
          created.actor,
          created.activatedAtIso,
          created.timestampLabel,
          created.dateLabel,
          created.ruleText,
          created.tools.readStock ? 1 : 0,
          created.tools.draftPO ? 1 : 0,
          created.tools.draftCustomerMsg ? 1 : 0,
          created.minStockTrigger,
          created.maxPoTier2Idr,
          created.aggregationWindowDays,
          created.requirePromoConsent ? 1 : 0,
          created.forbidRawPiiToLlm ? 1 : 0,
          created.tier3TtlHours,
          JSON.stringify(created.scoringConfig ?? normalizeScoringConfig(undefined))
        ),
    ]);
    return created;
  }

  async getSupplierRollingAggregate(
    supplier: string | null | undefined,
    windowDays: number,
    excludeId?: string
  ): Promise<number> {
    if (!supplier) return 0;
    const cutoffIso = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();
    const excludeClause = excludeId ? ' AND id != ?' : '';
    const sql = `SELECT COALESCE(SUM(COALESCE(qty,0) * COALESCE(unit_price,0)), 0) AS total
      FROM inbox_items
      WHERE kind = 'po' AND supplier = ? AND status IN ('pending','approved') AND datetime(updated_at) >= datetime(?)${excludeClause}`;
    const stmt = excludeId
      ? this.db.prepare(sql).bind(supplier, cutoffIso, excludeId)
      : this.db.prepare(sql).bind(supplier, cutoffIso);
    const row = await stmt.first<{ total: number }>();
    return Number(row?.total ?? 0);
  }

  async getInboxItems(): Promise<InboxItem[]> {
    const { active } = await this.getPolicies();
    const { results } = await this.db
      .prepare('SELECT * FROM inbox_items ORDER BY base_tier DESC, id ASC')
      .all<D1InboxRow>();
    const out: InboxItem[] = [];
    for (const r of results ?? []) {
      const mapped = mapInboxRow(r, active.maxPoTier2Idr);
      if (mapped.kind === 'po') {
        const prior = await this.getSupplierRollingAggregate(
          mapped.supplier,
          active.aggregationWindowDays,
          mapped.id
        );
        out.push(
          enrichInboxItem(
            { ...mapped, prior7DaySupplierIdr: prior, aggregatedIdr: mapped.subtotalIdr + prior },
            active.maxPoTier2Idr
          )
        );
      } else {
        out.push(mapped);
      }
    }
    return out;
  }

  async getInboxItemById(id: string): Promise<InboxItem | null> {
    const { active } = await this.getPolicies();
    const row = await this.db
      .prepare('SELECT * FROM inbox_items WHERE id = ? LIMIT 1')
      .bind(id)
      .first<D1InboxRow>();
    if (!row) return null;
    const mapped = mapInboxRow(row, active.maxPoTier2Idr);
    if (mapped.kind !== 'po') return mapped;
    const prior = await this.getSupplierRollingAggregate(
      mapped.supplier,
      active.aggregationWindowDays,
      mapped.id
    );
    return enrichInboxItem(
      { ...mapped, prior7DaySupplierIdr: prior, aggregatedIdr: mapped.subtotalIdr + prior },
      active.maxPoTier2Idr
    );
  }

  async getInboxItemByIdempotencyKey(key: string): Promise<InboxItem | null> {
    const row = await this.db
      .prepare('SELECT id FROM inbox_items WHERE idempotency_key = ? LIMIT 1')
      .bind(key)
      .first<{ id: string }>();
    if (!row) return null;
    return this.getInboxItemById(row.id);
  }

  async createInboxItem(item: InboxItem): Promise<InboxItem> {
    if (item.idempotencyKey) {
      const existing = await this.getInboxItemByIdempotencyKey(item.idempotencyKey);
      if (existing) return existing;
    }
    const nowIso = new Date().toISOString();
    if (item.kind === 'po') {
      await this.db
        .prepare(
          `INSERT INTO inbox_items (
            id, base_tier, kind, status, title, ttl, supplier, sku, qty, ai_qty,
            unit_label, unit_price, current_stock, prior_7day_supplier_idr, reason,
            reversibility, reversibility_note, expires_at, review_opened_at,
            idempotency_key, model_id, prompt_version, updated_at
          ) VALUES (?, ?, 'po', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          item.id,
          item.baseTier,
          item.status,
          item.title,
          item.ttl,
          item.supplier,
          item.sku,
          item.qty,
          item.aiQty,
          item.unitLabel,
          item.unitPrice,
          item.currentStock,
          item.prior7DaySupplierIdr,
          item.reason,
          item.reversibility,
          item.reversibilityNote,
          item.expiresAtIso ?? null,
          item.reviewOpenedAtIso ?? null,
          item.idempotencyKey ?? null,
          item.modelId ?? null,
          item.promptVersion ?? null,
          nowIso
        )
        .run();
    } else {
      await this.db
        .prepare(
          `INSERT INTO inbox_items (
            id, base_tier, kind, status, title, ttl, customer_id, order_id, channel,
            purpose, message_text, expires_at, review_opened_at, idempotency_key,
            model_id, prompt_version, updated_at
          ) VALUES (?, ?, 'message', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          item.id,
          item.baseTier,
          item.status,
          item.title,
          item.ttl,
          item.customerId,
          item.orderId,
          item.channel,
          item.purpose,
          item.messageText,
          item.expiresAtIso ?? null,
          item.reviewOpenedAtIso ?? null,
          item.idempotencyKey ?? null,
          item.modelId ?? null,
          item.promptVersion ?? null,
          nowIso
        )
        .run();
    }
    return (await this.getInboxItemById(item.id)) ?? item;
  }

  async getProducts(): Promise<ProductRecord[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM products ORDER BY id ASC')
      .all<D1ProductRow>();
    return (results ?? []).map((r) => ({
      id: r.id,
      sku: r.sku,
      name: r.name,
      stockQty: r.stock_qty,
      minStock: r.min_stock,
      supplierCostIdr: r.supplier_cost_idr,
      sellingPriceIdr: r.selling_price_idr,
      supplierId: r.supplier_id,
      avgDailySales: r.avg_daily_sales,
    }));
  }

  async updateProductStock(productId: string, stockQty: number): Promise<ProductRecord | null> {
    const res = await this.db
      .prepare('UPDATE products SET stock_qty = ? WHERE id = ?')
      .bind(stockQty, productId)
      .run();
    const changes = Number((res as { meta?: { changes?: number } }).meta?.changes ?? 0);
    if (changes !== 1) return null;
    const row = await this.db
      .prepare('SELECT * FROM products WHERE id = ? LIMIT 1')
      .bind(productId)
      .first<D1ProductRow>();
    if (!row) return null;
    return {
      id: row.id,
      sku: row.sku,
      name: row.name,
      stockQty: row.stock_qty,
      minStock: row.min_stock,
      supplierCostIdr: row.supplier_cost_idr,
      sellingPriceIdr: row.selling_price_idr,
      supplierId: row.supplier_id,
      avgDailySales: row.avg_daily_sales,
    };
  }

  async getSuppliers(): Promise<SupplierRecord[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM suppliers ORDER BY id ASC')
      .all<D1SupplierRow>();
    return (results ?? []).map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      contactInternal: r.contact_internal,
    }));
  }

  async getOpenTickets(): Promise<CustomerTicketRecord[]> {
    const { results } = await this.db
      .prepare("SELECT * FROM customer_tickets WHERE status = 'open' ORDER BY created_at ASC")
      .all<D1TicketRow>();
    return (results ?? []).map((r) => ({
      id: r.id,
      customerId: r.customer_id,
      channel: r.channel,
      purpose: r.purpose,
      messageText: r.message_text,
      status: r.status,
      createdAtIso: r.created_at,
    }));
  }

  async updateInboxQty(
    id: string,
    qty: number,
    expiresAtIso?: string | null
  ): Promise<InboxItem | null> {
    const nowIso = new Date().toISOString();
    if (expiresAtIso !== undefined) {
      await this.db
        .prepare(
          'UPDATE inbox_items SET qty = ?, expires_at = ?, review_opened_at = ?, updated_at = ? WHERE id = ? AND kind = ?'
        )
        .bind(qty, expiresAtIso, null, nowIso, id, 'po')
        .run();
    } else {
      await this.db
        .prepare('UPDATE inbox_items SET qty = ?, updated_at = ? WHERE id = ? AND kind = ?')
        .bind(qty, nowIso, id, 'po')
        .run();
    }
    return this.getInboxItemById(id);
  }

  async updateInboxResolution(
    id: string,
    status: 'approved' | 'rejected',
    opts?: { messageText?: string; rejectReason?: string }
  ): Promise<InboxItem | null> {
    const nowIso = new Date().toISOString();
    const res =
      opts?.messageText !== undefined
        ? await this.db
            .prepare(
              "UPDATE inbox_items SET status = ?, message_text = ?, reject_reason = ?, updated_at = ? WHERE id = ? AND status = 'pending'"
            )
            .bind(status, opts.messageText.trim(), opts.rejectReason ?? null, nowIso, id)
            .run()
        : await this.db
            .prepare(
              "UPDATE inbox_items SET status = ?, reject_reason = ?, updated_at = ? WHERE id = ? AND status = 'pending'"
            )
            .bind(status, opts?.rejectReason ?? null, nowIso, id)
            .run();
    const changes = Number((res as { meta?: { changes?: number } }).meta?.changes ?? 0);
    if (changes !== 1) return null;
    return this.getInboxItemById(id);
  }

    async markReviewOpened(id: string, atIso: string): Promise<void> {
    await this.db
      .prepare('UPDATE inbox_items SET review_opened_at = ?, updated_at = ? WHERE id = ?')
      .bind(atIso, new Date().toISOString(), id)
      .run();
  }

  async expireStaleTier3(now: Date): Promise<string[]> {
    const items = await this.getInboxItems();
    const expired: string[] = [];
    for (const item of items) {
      if (item.status === 'pending' && item.effectiveTier === 3 && item.expiresAtIso) {
        if (new Date(item.expiresAtIso).getTime() <= now.getTime()) {
          await this.db
            .prepare(
              "UPDATE inbox_items SET status = 'expired_safe', reject_reason = ?, updated_at = ? WHERE id = ?"
            )
            .bind('TTL Tier 3 berakhir (safe default).', new Date().toISOString(), item.id)
            .run();
          expired.push(item.id);
        }
      }
    }
    return expired;
  }

  async getConsents(): Promise<{ items: CustomerConsent[]; counts: ConsentCounts }> {
    const { results } = await this.db
      .prepare('SELECT * FROM customer_consents ORDER BY id DESC')
      .all<D1ConsentRow>();
    const items: CustomerConsent[] = (results ?? []).map((r) => ({
      id: r.id,
      promoStatus: r.promo_status,
      transactionalStatus: r.transactional_status,
      sourceAndValidity: r.source_and_validity,
      expiresAtIso: r.expires_at,
      updatedAtLabel: r.updated_at_label,
      redactedAt: r.redacted_at ?? null,
    }));
    return { items, counts: computeConsentCounts(items) };
  }

  async getConsentById(id: string): Promise<CustomerConsent | null> {
    const r = await this.db
      .prepare('SELECT * FROM customer_consents WHERE upper(id) = upper(?) LIMIT 1')
      .bind(id.trim())
      .first<D1ConsentRow>();
    if (!r) return null;
    return {
      id: r.id,
      promoStatus: r.promo_status,
      transactionalStatus: r.transactional_status,
      sourceAndValidity: r.source_and_validity,
      expiresAtIso: r.expires_at,
      updatedAtLabel: r.updated_at_label,
      redactedAt: r.redacted_at ?? null,
    };
  }

  async upsertConsent(consent: CustomerConsent): Promise<CustomerConsent> {
    const normalizedId = consent.id.trim().toUpperCase();
    await this.db
      .prepare(
        `INSERT INTO customer_consents (id, promo_status, transactional_status, source_and_validity, expires_at, updated_at_label, redacted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           promo_status = excluded.promo_status,
           transactional_status = excluded.transactional_status,
           source_and_validity = excluded.source_and_validity,
           expires_at = excluded.expires_at,
           updated_at_label = excluded.updated_at_label,
           redacted_at = excluded.redacted_at`
      )
      .bind(
        normalizedId,
        consent.promoStatus,
        consent.transactionalStatus,
        consent.sourceAndValidity,
        consent.expiresAtIso,
        consent.updatedAtLabel,
        consent.redactedAt ?? null
      )
      .run();
    return { ...consent, id: normalizedId };
  }

  async getLedgerEntries(filter?: {
    attr?: string;
    event?: string;
  }): Promise<{ entries: LedgerEntry[]; totalCount: number; chainHead: string }> {
    const countRow = await this.db
      .prepare('SELECT COUNT(*) AS cnt FROM ledger_entries')
      .first<{ cnt: number }>();
    const headRow = await this.db
      .prepare('SELECT entry_hash FROM ledger_entries ORDER BY row_no DESC LIMIT 1')
      .first<{ entry_hash: string }>();

    const clauses: string[] = [];
    const params: string[] = [];
    if (filter?.attr && filter.attr !== 'all') {
      clauses.push('attr_code = ?');
      params.push(filter.attr);
    }
    if (filter?.event && filter.event !== 'all') {
      clauses.push('event_type = ?');
      params.push(filter.event);
    }
    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const { results } = await this.db
      .prepare(`SELECT * FROM ledger_entries ${whereSql} ORDER BY row_no DESC`)
      .bind(...params)
      .all<D1LedgerRow>();

    return {
      entries: (results ?? []).map(mapLedgerRow),
      totalCount: countRow?.cnt ?? 0,
      chainHead: headRow?.entry_hash ?? GENESIS_HASH,
    };
  }

  async appendLedger(input: AppendLedgerInput): Promise<LedgerEntry> {
    const system = await this.getSystemState();
    const { active } = await this.getPolicies();
    const now = new Date();
    const timeWib = input.timeWib ?? formatWibTime(now);
    const createdAtIso = now.toISOString();

    // NEW-05: retry maks 2x bila terjadi benturan UNIQUE / PRIMARY KEY pada row_no
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const lastRow = await this.db
        .prepare('SELECT row_no, entry_hash FROM ledger_entries ORDER BY row_no DESC LIMIT 1')
        .first<{ row_no: number; entry_hash: string }>();

      const rowNo = lastRow ? lastRow.row_no + 1 : 139;
      const prevHash = lastRow ? lastRow.entry_hash : GENESIS_HASH;
      const meta: Record<string, string | number | boolean> = {
        model:
          typeof input.meta?.model_id === 'string'
            ? input.meta.model_id
            : system.modelName.toLowerCase().replace(/\s+/g, '-'),
        rule_version: active.version,
        prompt_version:
          typeof input.meta?.prompt_version === 'string' ? input.meta.prompt_version : 'n/a',
        ...(input.meta ?? {}),
      };
      const entryHash = await computeEntryHash({
        rowNo,
        timeWib,
        attribution: input.attribution,
        eventType: input.eventType,
        action: input.action,
        detailTitle: input.detailTitle,
        verdict: input.verdict,
        decision: input.decision ?? null,
        reason: input.reason ?? null,
        amountIdr: input.amountIdr ?? null,
        prevHash,
        diff: input.diff,
        meta,
      });
      const hmacSignature = await computeEntryHmac(entryHash, this.hmacSecret);

      try {
        await this.db
          .prepare(
            `INSERT INTO ledger_entries (
              row_no, time_wib, created_at, attribution, attr_code, event_type,
              action, detail_title, verdict, verdict_tone, diff_json, meta_json,
              action_id, rule_version_id, tier, tier_before, tier_after, decision,
              reason, amount_idr, payload_masked_json, model_id, prompt_version,
              prev_hash, entry_hash, hmac_signature
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            rowNo,
            timeWib,
            createdAtIso,
            input.attribution,
            input.attrCode,
            input.eventType,
            input.action,
            input.detailTitle,
            input.verdict,
            input.verdictTone,
            JSON.stringify(input.diff),
            JSON.stringify(meta),
            input.actionId ?? (typeof meta.item_id === 'string' ? meta.item_id : null),
            input.ruleVersionId ?? active.version,
            input.tier ?? null,
            input.tierBefore ?? null,
            input.tierAfter ?? null,
            input.decision ?? null,
            input.reason ?? null,
            input.amountIdr ?? null,
            input.payloadMaskedJson ?? JSON.stringify(input.diff),
            input.modelId ?? (typeof meta.model_id === 'string' ? meta.model_id : String(meta.model ?? '')),
            input.promptVersion ?? (typeof meta.prompt_version === 'string' ? meta.prompt_version : null),
            prevHash,
            entryHash,
            hmacSignature
          )
          .run();

        return {
          rowNo,
          timeWib,
          createdAtIso,
          attribution: input.attribution,
          attrCode: input.attrCode,
          eventType: input.eventType,
          action: input.action,
          detailTitle: input.detailTitle,
          verdict: input.verdict,
          verdictTone: input.verdictTone,
          diff: { ...input.diff },
          meta,
          prevHash,
          entryHash,
          hmacSignature,
          actionId: input.actionId ?? (typeof meta.item_id === 'string' ? meta.item_id : null),
          ruleVersionId: input.ruleVersionId ?? active.version,
          tier: input.tier ?? null,
          tierBefore: input.tierBefore ?? null,
          tierAfter: input.tierAfter ?? null,
          decision: input.decision ?? null,
          reason: input.reason ?? null,
          amountIdr: input.amountIdr ?? null,
          payloadMaskedJson: input.payloadMaskedJson ?? JSON.stringify(input.diff),
          modelId:
            input.modelId ??
            (typeof meta.model_id === 'string' ? meta.model_id : String(meta.model ?? '')),
          promptVersion:
            input.promptVersion ??
            (typeof meta.prompt_version === 'string' ? meta.prompt_version : null),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const isUniqueConflict = /UNIQUE|PRIMARY KEY|SQLITE_CONSTRAINT/i.test(msg);
        if (!isUniqueConflict || attempt === maxAttempts) {
          throw err;
        }
      }
    }
    throw new Error('Gagal menulis entri ledger setelah percobaan ulang.');
  }

  async verifyLedger(): Promise<LedgerVerifyResult> {
    const { results } = await this.db
      .prepare('SELECT * FROM ledger_entries ORDER BY row_no ASC')
      .all<D1LedgerRow>();
    const entries = (results ?? []).map(mapLedgerRow);
    const result = await verifyLedgerChain(entries, this.hmacSecret);
    await this.updateSystemState({
      chainTampered: !result.valid,
      lastChainVerifiedAt: result.verifiedAtLabel,
    });
    return result;
  }

  async logLlmCall(entry: LlmCallLog): Promise<void> {
    const id = `llm-${crypto.randomUUID().slice(0, 8)}`;
    await this.db
      .prepare(
        `INSERT INTO llm_calls (
          id, ts, gate, model_id, prompt_version, latency_ms, tokens_in, tokens_out,
          retry_count, status, error, provider, reasoning_effort
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        new Date().toISOString(),
        entry.gate,
        entry.model_id,
        entry.prompt_version,
        entry.latency_ms,
        entry.tokens_in,
        entry.tokens_out,
        entry.retry_count,
        entry.status,
        entry.error ?? null,
        entry.provider ?? null,
        entry.reasoning_effort ?? null
      )
      .run();
  }

  async getTelemetry(): Promise<TelemetrySnapshot> {
    const [system, { active }, countRow, callsRes, ledgerRes] = await Promise.all([
      this.getSystemState(),
      this.getPolicies(),
      this.db.prepare('SELECT COUNT(*) AS cnt FROM ledger_entries').first<{ cnt: number }>(),
      this.db.prepare('SELECT * FROM llm_calls ORDER BY ts ASC').all<D1LlmCallRow>(),
      this.db.prepare('SELECT * FROM ledger_entries ORDER BY row_no ASC').all<D1LedgerRow>(),
    ]);
    const llmCalls: LlmCallLog[] = (callsRes.results ?? []).map((r) => ({
      gate: r.gate,
      model_id: r.model_id,
      prompt_version: r.prompt_version,
      latency_ms: r.latency_ms,
      tokens_in: r.tokens_in,
      tokens_out: r.tokens_out,
      retry_count: r.retry_count,
      status: r.status,
      error: r.error,
      provider: r.provider,
      reasoning_effort: r.reasoning_effort,
    }));
    const ledger = (ledgerRes.results ?? []).map(mapLedgerRow);
    return buildTelemetrySnapshot(system, active.version, countRow?.cnt ?? 0, { llmCalls, ledger });
  }

  async getPublicSummary(): Promise<PublicSummary> {
    const [system, { active }, inbox, ledgerResp] = await Promise.all([
      this.getSystemState(),
      this.getPolicies(),
      this.getInboxItems(),
      this.getLedgerEntries(),
    ]);
    const ascending = [...ledgerResp.entries].reverse();
    return buildPublicSummarySnapshot(this.mode, system, active, inbox, ascending);
  }

  async resetDemo(): Promise<void> {
    const seed = await buildSeedDataset(this.hmacSecret);
    // NEW-03: reset_in_progress = 1 dimasukkan sebagai elemen pertama batch agar atomik
    const stmts: D1PreparedStatement[] = [
      this.db.prepare('UPDATE system_state SET reset_in_progress = 1 WHERE id = 1'),
      this.db.prepare('DELETE FROM ledger_entries'),
      this.db.prepare('DELETE FROM inbox_items'),
      this.db.prepare('DELETE FROM customer_tickets'),
      this.db.prepare('DELETE FROM products'),
      this.db.prepare('DELETE FROM customer_consents'),
      this.db.prepare('DELETE FROM policy_versions'),
      this.db.prepare('DELETE FROM suppliers'),
      this.db.prepare('DELETE FROM llm_calls'),
    ];
    for (const p of seed.policies) {
      const versionNum = parseInt(p.version.replace(/\D/g, ''), 10) || 1;
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO policy_versions (
              version, version_num, actor, activated_at, timestamp_label, date_label,
              rule_text, tool_read_stock, tool_draft_po, tool_draft_customer_msg,
              min_stock_trigger, max_po_tier2_idr, aggregation_window_days,
              require_promo_consent, forbid_raw_pii_to_llm, tier3_ttl_hours, scoring_config_json, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            p.version,
            versionNum,
            p.actor,
            p.activatedAtIso,
            p.timestampLabel,
            p.dateLabel,
            p.ruleText,
            p.tools.readStock ? 1 : 0,
            p.tools.draftPO ? 1 : 0,
            p.tools.draftCustomerMsg ? 1 : 0,
            p.minStockTrigger,
            p.maxPoTier2Idr,
            p.aggregationWindowDays,
            p.requirePromoConsent ? 1 : 0,
            p.forbidRawPiiToLlm ? 1 : 0,
            p.tier3TtlHours,
            JSON.stringify(normalizeScoringConfig(p.scoringConfig)),
            p.status
          )
      );
    }
    for (const item of seed.inbox) {
      const nowIso = new Date().toISOString();
      if (item.kind === 'po') {
        stmts.push(
          this.db
            .prepare(
              `INSERT INTO inbox_items (
                id, base_tier, kind, status, title, ttl, supplier, sku, qty, ai_qty,
                unit_label, unit_price, current_stock, prior_7day_supplier_idr, reason,
                reversibility, reversibility_note, expires_at, idempotency_key, updated_at
              ) VALUES (?, ?, 'po', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              item.id,
              item.baseTier,
              item.status,
              item.title,
              item.ttl,
              item.supplier,
              item.sku,
              item.qty,
              item.aiQty,
              item.unitLabel,
              item.unitPrice,
              item.currentStock,
              item.prior7DaySupplierIdr,
              item.reason,
              item.reversibility,
              item.reversibilityNote,
              item.expiresAtIso ?? null,
              `inbox:${item.id}`,
              nowIso
            )
        );
      } else {
        stmts.push(
          this.db
            .prepare(
              `INSERT INTO inbox_items (
                id, base_tier, kind, status, title, ttl, customer_id, order_id,
                channel, purpose, message_text, idempotency_key, updated_at
              ) VALUES (?, ?, 'message', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              item.id,
              item.baseTier,
              item.status,
              item.title,
              item.ttl,
              item.customerId,
              item.orderId,
              item.channel,
              item.purpose,
              item.messageText,
              `inbox:${item.id}`,
              nowIso
            )
        );
      }
    }
    for (const c of seed.consents) {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO customer_consents (id, promo_status, transactional_status, source_and_validity, expires_at, updated_at_label)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(
            c.id,
            c.promoStatus,
            c.transactionalStatus,
            c.sourceAndValidity,
            c.expiresAtIso,
            c.updatedAtLabel
          )
      );
    }
    for (const s of seed.suppliers) {
      stmts.push(
        this.db
          .prepare('INSERT INTO suppliers (id, code, name, contact_internal) VALUES (?, ?, ?, ?)')
          .bind(s.id, s.code, s.name, s.contactInternal)
      );
    }
    for (const p of seed.products) {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO products (id, sku, name, stock_qty, min_stock, supplier_cost_idr, selling_price_idr, supplier_id, avg_daily_sales)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(p.id, p.sku, p.name, p.stockQty, p.minStock, p.supplierCostIdr, p.sellingPriceIdr, p.supplierId, p.avgDailySales)
      );
    }
    for (const tk of seed.tickets) {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO customer_tickets (id, customer_id, channel, purpose, message_text, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(tk.id, tk.customerId, tk.channel, tk.purpose, tk.messageText, tk.status, tk.createdAtIso)
      );
    }
    for (const e of seed.ledger) {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO ledger_entries (
              row_no, time_wib, created_at, attribution, attr_code, event_type,
              action, detail_title, verdict, verdict_tone, diff_json, meta_json,
              prev_hash, entry_hash, hmac_signature
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            e.rowNo,
            e.timeWib,
            e.createdAtIso,
            e.attribution,
            e.attrCode,
            e.eventType,
            e.action,
            e.detailTitle,
            e.verdict,
            e.verdictTone,
            JSON.stringify(e.diff),
            JSON.stringify(e.meta),
            e.prevHash,
            e.entryHash,
            e.hmacSignature
          )
      );
    }
    stmts.push(
      this.db
        .prepare(
          `UPDATE system_state SET
            kill_switch_active = 0,
            kill_switch_reason = '',
            auto_paused = 0,
            consecutive_blocks = ?,
            tier1_count = ?,
            tier2_count = ?,
            tier3_count = ?,
            blocked_consent_count = ?,
            blocked_tool_count = ?,
            gate_latency_p50 = ?,
            gate_latency_p95 = ?,
            tokens_in = ?,
            tokens_out = ?,
            llm_errors = 0,
            llm_cost_usd = ?,
            consent_alert_text = ?,
            last_tier1_json = NULL,
            chain_tampered = 0,
            last_chain_verified_at = ?,
            reset_in_progress = 0,
            updated_at = ?
           WHERE id = 1`
        )
        .bind(
          seed.system.consecutiveBlocks,
          seed.system.tier1Count,
          seed.system.tier2Count,
          seed.system.tier3Count,
          seed.system.blockedConsentCount,
          seed.system.blockedToolCount,
          seed.system.gateLatencyP50,
          seed.system.gateLatencyP95,
          seed.system.tokensIn,
          seed.system.tokensOut,
          seed.system.llmCostUsd,
          seed.system.consentAlertText,
          seed.system.lastChainVerifiedAt,
          new Date().toISOString()
        )
    );
    await this.db.batch(stmts);
  }
}

let sharedMemoryStore: MemoryEdgeStore | null = null;

export function createIsolatedMemoryStore(hmacSecret = 'lumina-gate-demo-hmac-key'): MemoryEdgeStore {
  return new MemoryEdgeStore(hmacSecret);
}

export function getStore(env: Env): EdgeStore {
  const mode = resolveRuntimeMode(env);
  const hmacSecret = resolveHmacSecret(env);
  if (mode === 'cloudflare-d1' && env.DB) {
    return new D1EdgeStore(env.DB, hmacSecret, env.KV);
  }
  if (env.APP_ENV === 'production') {
    throw new Error('Binding Cloudflare D1 (DB) wajib tersedia pada lingkungan produksi.');
  }
  if (!sharedMemoryStore || sharedMemoryStore.hmacSecret !== hmacSecret) {
    sharedMemoryStore = new MemoryEdgeStore(hmacSecret);
  }
  return sharedMemoryStore;
}
