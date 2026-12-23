export type Bindings = {
  DB?: D1Database;
  ASSETS?: Fetcher;
  KV?: KVNamespace;
  LLM_BASE_URL?: string;
  LLM_MODEL?: string;
  LLM_API_KEY?: string;
  LLM_TIMEOUT_MS?: string;
  LLM_REASONING?: string;
  LEDGER_HMAC_SECRET?: string;
  APP_ENV?: string;
  ALLOW_DEMO_LOGIN?: string;
};

export type Role = 'owner' | 'staff';
export type ActorType = 'ai' | 'staff' | 'owner' | 'system';
export type ActionType = 'recap' | 'po' | 'message';
export type Tier = 1 | 2 | 3;

export type ActionStatus =
  | 'DRAFT'
  | 'CHECKING'
  | 'BLOCKED'
  | 'TIER1_EXECUTED'
  | 'TIER2_PENDING'
  | 'TIER3_PENDING'
  | 'APPROVED'
  | 'EXECUTED'
  | 'REJECTED'
  | 'EXPIRED_SAFE'
  | 'ROLLED_BACK';

export type RiskLevel = 'low' | 'medium' | 'high';

export type IntentThresholds = {
  po_tier2_max_idr: number;
  rolling_window_days: number;
  tier3_ttl_hours: number;
  auto_pause_after_consecutive_blocks: number;
  promo_requires_consent: boolean;
  allow_external_send: boolean;
};

export type ToolPermissions = {
  read_inventory: boolean;
  get_sales_velocity: boolean;
  check_customer_consent_status: boolean;
  draft_purchase_order: boolean;
  draft_customer_message: boolean;
  send_external_message: boolean;
};

export type IntentStructured = {
  allowed_actions: string[];
  blocked_actions: string[];
  po_approval_policy: string;
  summary: string;
};

export type IntentVersionRow = {
  id: string;
  version_no: number;
  raw_text: string;
  structured_json: string;
  thresholds_json: string;
  tool_permissions_json: string;
  status: 'draft' | 'active' | 'archived';
  created_by: string;
  created_at: string;
  activated_at: string | null;
  activated_by: string | null;
};

export type SystemStateRow = {
  id: number;
  kill_switch_on: number;
  auto_paused: number;
  consecutive_blocks: number;
  pause_reason: string | null;
  updated_by: string | null;
  updated_at: string;
};

export type SupplierRow = {
  id: string;
  code: string;
  name: string;
  contact_internal: string;
};

export type ProductRow = {
  id: string;
  sku: string;
  name: string;
  stock_qty: number;
  min_stock: number;
  supplier_cost_idr: number;
  selling_price_idr: number;
  supplier_id: string;
  avg_daily_sales: number;
};

export type CustomerRow = {
  id: string;
  name_internal: string;
  phone_internal: string;
  email_internal: string;
  consent_promo: number;
  consent_txn: number;
  consent_source: string | null;
  consent_granted_at: string | null;
  consent_expires_at: string | null;
  opted_out_at: string | null;
  redacted_at: string | null;
};

export type CustomerTicketRow = {
  id: string;
  customer_id: string;
  channel: string;
  purpose: 'promo' | 'txn';
  message_text: string;
  status: 'open' | 'processed';
  created_at: string;
};

export type ActionRow = {
  id: string;
  type: ActionType;
  supplier_id: string | null;
  customer_id: string | null;
  payload_json: string;
  amount_idr: number;
  tier: Tier;
  status: ActionStatus;
  risk_json: string;
  explanation: string;
  rule_version_id: string;
  model_id: string | null;
  prompt_version: string | null;
  base_version_id: string | null;
  idempotency_key: string;
  review_opened_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
};

export type LedgerEntryRow = {
  seq: number;
  ts: string;
  actor_type: ActorType;
  actor_id: string;
  event_type: string;
  action_id: string | null;
  rule_version_id: string | null;
  tier: number | null;
  tier_before: number | null;
  tier_after: number | null;
  decision: string;
  reason: string;
  amount_idr: number | null;
  payload_masked_json: string;
  diff_json: string | null;
  model_id: string | null;
  prompt_version: string | null;
  prev_hash: string;
  entry_hash: string;
};

export type RiskParameter = {
  level: RiskLevel;
  score: 1 | 2 | 3;
  note: string;
};

export type RiskScoreBreakdown = {
  regulatory_impact: RiskParameter;
  customer_proximity: RiskParameter;
  reversibility: RiskParameter;
  data_sensitivity: RiskParameter;
  total_score: number;
  hard_rule_triggered: string | null;
};

export type PreActionCheckStep = {
  step: number;
  name: string;
  passed: boolean;
  code: string;
  detail: string;
};

export type PreActionResult = {
  decision: 'BLOCK' | 'TIER1' | 'TIER2' | 'TIER3';
  tier: Tier;
  block_code: string | null;
  block_counts_for_autopause: boolean;
  reason: string;
  rolling_aggregate_idr: number;
  risk: RiskScoreBreakdown;
  steps: PreActionCheckStep[];
  latency_ms: number;
};