export type UserRole = 'Owner' | 'Staf';

export type ConsentStatus = 'aktif' | 'opt-out' | 'kedaluwarsa' | 'tanpa-izin';

export type InboxKind = 'po' | 'message';

export type InboxStatus = 'pending' | 'approved' | 'rejected' | 'expired_safe' | 'rolled_back';

export type LedgerAttrCode = 'owner' | 'staff' | 'ai' | 'system';

export type LedgerEventType =
  | 'intent_activated'
  | 'pre_action_check'
  | 'blocked'
  | 'consent_revoked'
  | 'consent_renewed'
  | 'kill_switch'
  | 'user_registered'
  | 'oauth_login';

export type LedgerVerdictTone = 'tier1' | 'tier2' | 'tier3' | 'primary';

export type RuntimeMode = 'cloudflare-d1' | 'mock-edge';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  storeName: string;
}

export interface ToolPermissions {
  readStock: boolean;
  draftPO: boolean;
  draftCustomerMsg: boolean;
}

export interface GaieScoringConfig {
  version: string;
  weights: { regulatory: number; proximity: number; reversibility: number; sensitivity: number };
  tier3MinScore: number;
  minimumTier: { po: 2 | 3; message: 2 | 3 };
}

export interface ProductRecord {
  id: string;
  sku: string;
  name: string;
  stockQty: number;
  minStock: number;
  supplierCostIdr: number;
  sellingPriceIdr: number;
  supplierId: string;
  avgDailySales: number;
}

export interface CatalogProduct extends ProductRecord {
  supplierName: string;
  supplierCode: string;
}

export interface SupplierRecord {
  id: string;
  code: string;
  name: string;
  contactInternal: string;
}

export interface CustomerTicketRecord {
  id: string;
  customerId: string;
  channel: string;
  purpose: 'transactional' | 'promo';
  messageText: string;
  status: 'open' | 'processed';
  createdAtIso: string;
}

export interface PolicyVersion {
  version: string;
  actor: UserRole;
  activatedAtIso: string;
  timestampLabel: string;
  dateLabel: string;
  ruleText: string;
  tools: ToolPermissions;
  minStockTrigger: number;
  maxPoTier2Idr: number;
  aggregationWindowDays: number;
  requirePromoConsent: boolean;
  forbidRawPiiToLlm: boolean;
  tier3TtlHours: number;
  scoringConfig?: GaieScoringConfig;
  status: 'Aktif' | 'Arsip';
}

export interface ParsedRuleResult {
  parsedRupiah: number | null;
  parsedStock: number | null;
  minStockTrigger: number;
  maxPoTier2Idr: number;
  tier3TtlHours: number;
  requirePromoConsent: boolean;
  explicitPromoConsentDirective: 'require' | 'disable' | 'unspecified';
  conflicts: string[];
  warnings: string[];
  hasNumericMatch: boolean;
}

export interface BaseInboxItem {
  id: string;
  baseTier: 2 | 3;
  effectiveTier: 2 | 3;
  kind: InboxKind;
  status: InboxStatus;
  title: string;
  ttl: string;
  rejectReason?: string;
  reviewOpenedAtIso?: string | null;
  expiresAtIso?: string | null;
  idempotencyKey?: string;
  modelId?: string | null;
  promptVersion?: string | null;
  updatedAtIso?: string;
}

export interface PoInboxItem extends BaseInboxItem {
  kind: 'po';
  supplier: string;
  sku: string;
  qty: number;
  aiQty: number;
  unitLabel: string;
  unitPrice: number;
  currentStock: number;
  prior7DaySupplierIdr: number;
  subtotalIdr: number;
  aggregatedIdr: number;
  reason: string;
  reversibility: string;
  reversibilityNote: string;
}

export interface MessageInboxItem extends BaseInboxItem {
  kind: 'message';
  customerId: string;
  orderId: string;
  channel: string;
  purpose: 'transactional' | 'promo';
  messageText: string;
}

export type InboxItem = PoInboxItem | MessageInboxItem;

export interface CustomerConsent {
  id: string;
  promoStatus: ConsentStatus;
  transactionalStatus: 'aktif' | 'nonaktif';
  sourceAndValidity: string;
  expiresAtIso: string | null;
  updatedAtLabel: string;
  redactedAt?: string | null;
}

export interface ConsentCounts {
  all: number;
  aktif: number;
  kedaluwarsa: number;
  optOut: number;
  tanpaIzin: number;
}

export interface LedgerDiff {
  removed: string;
  added: string;
}

export interface LedgerEntry {
  rowNo: number;
  timeWib: string;
  createdAtIso: string;
  attribution: string;
  attrCode: LedgerAttrCode;
  eventType: LedgerEventType;
  action: string;
  detailTitle: string;
  verdict: string;
  verdictTone: LedgerVerdictTone;
  diff: LedgerDiff;
  meta: Record<string, string | number | boolean>;
  prevHash: string;
  entryHash: string;
  hmacSignature: string;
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

export interface LedgerVerifyResult {
  valid: boolean;
  code?: 'EMPTY_CHAIN' | 'BROKEN_PREV_HASH' | 'HASH_MISMATCH' | 'HMAC_INVALID' | null;
  count: number;
  chainHead: string;
  hmacVerified: boolean;
  brokenAt: number | null;
  reason: string | null;
  verifiedAtLabel: string;
}

export interface LastTier1Action {
  rowNo: number;
  timeWib: string;
  summary: string;
}

export interface SystemState {
  storeName: string;
  modelName: string;
  modelStatus: 'OK' | 'DEGRADED';
  killSwitchActive: boolean;
  killSwitchReason: string;
  autoPaused: boolean;
  consecutiveBlocks: number;
  maxConsecutiveBlocks: number;
  tier1Count: number;
  tier2Count: number;
  tier3Count: number;
  blockedConsentCount: number;
  blockedToolCount: number;
  gateLatencyP50: number;
  gateLatencyP95: number;
  tokensIn: number;
  tokensOut: number;
  llmErrors: number;
  llmCostUsd: number;
  consentAlertText: string;
  lastTier1Action: LastTier1Action | null;
  chainTampered: boolean;
  lastChainVerifiedAt: string;
}

export interface TelemetrySnapshot {
  total: number;
  tier1Count: number;
  tier2Count: number;
  tier3Count: number;
  blockedTotal: number;
  blockedConsentCount: number;
  blockedToolCount: number;
  p1: number;
  p2: number;
  p3: number;
  p4: number;
  gateLatencyP50: number;
  gateLatencyP95: number;
  tokensIn: number;
  tokensOut: number;
  llmErrors: number;
  llmCostUsd: number;
  consecutiveBlocks: number;
  maxConsecutiveBlocks: number;
  activeVersion: string;
  ledgerEntryCount: number;
  modelName: string;
  killSwitchActive: boolean;
  autoPaused: boolean;
  llmRetries: number;
  llmCallsByModel: Array<{
    modelId: string;
    calls: number;
    errors: number;
    retries: number;
    tokensIn: number;
    tokensOut: number;
    costUsd: number;
    provider: string;
    reasoningEffort: string;
  }>;
  recentIncidents: Array<{ timeWib: string; action: string; verdict: string }>;
}

export interface HeroTaskPreview {
  id: string;
  tier: 2 | 3;
  label: string;
  title: string;
  nominalLabel: string;
}

export interface PublicSummary {
  runtimeMode: RuntimeMode;
  storeName: string;
  modelName: string;
  modelStatus: 'OK' | 'DEGRADED';
  activeVersion: string;
  maxPoTier2Idr: number;
  requirePromoConsent: boolean;
  readStockEnabled: boolean;
  /** Hanya dikirim ke sesi terautentikasi; client publik tidak menerima status operasional. */
  operationalStatus?: 'operasional' | 'beku' | 'auto_pause';
  passedChecks?: number;
  totalChecks: number;
  gateLatencyP50: number;
  tier1Pct: number;
  pendingTotal: number;
  pendingTier2: number;
  pendingTier3: number;
  heroTasks: HeroTaskPreview[];
  /** Hanya singkatan head (12 char pertama) untuk tampilan publik; head penuh khusus Owner via ledger API. */
  chainHeadShort: string;
  chainValid: boolean;
  /** Hanya dikirim ke sesi terautentikasi. */
  lastBlockedLabel?: string;
  serverTimeWib: string;
  // Legacy fields dipertahankan opsional agar komponen lama yang sudah terpasang
  // tidak pecah; server tidak lagi mengisinya untuk client unauthenticated.
  killSwitchActive?: boolean;
  autoPaused?: boolean;
  consecutiveBlocks?: number;
  maxConsecutiveBlocks?: number;
  chainHead?: string;
  ledgerCount?: number;
}

export interface ApiErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}
