CREATE TABLE IF NOT EXISTS demo_users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'staff'))
);

CREATE TABLE IF NOT EXISTS system_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  kill_switch_on INTEGER NOT NULL DEFAULT 0 CHECK (kill_switch_on IN (0, 1)),
  auto_paused INTEGER NOT NULL DEFAULT 0 CHECK (auto_paused IN (0, 1)),
  consecutive_blocks INTEGER NOT NULL DEFAULT 0,
  pause_reason TEXT,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS intent_versions (
  id TEXT PRIMARY KEY,
  version_no INTEGER NOT NULL UNIQUE,
  raw_text TEXT NOT NULL,
  structured_json TEXT NOT NULL,
  thresholds_json TEXT NOT NULL,
  tool_permissions_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'archived')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  activated_at TEXT,
  activated_by TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_intent_single_active
  ON intent_versions(status)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  contact_internal TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  stock_qty INTEGER NOT NULL,
  min_stock INTEGER NOT NULL,
  supplier_cost_idr INTEGER NOT NULL,
  selling_price_idr INTEGER NOT NULL,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  avg_daily_sales REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name_internal TEXT NOT NULL,
  phone_internal TEXT NOT NULL,
  email_internal TEXT NOT NULL,
  consent_promo INTEGER NOT NULL DEFAULT 0 CHECK (consent_promo IN (0, 1)),
  consent_txn INTEGER NOT NULL DEFAULT 0 CHECK (consent_txn IN (0, 1)),
  consent_source TEXT,
  consent_granted_at TEXT,
  consent_expires_at TEXT,
  opted_out_at TEXT,
  redacted_at TEXT
);

CREATE TABLE IF NOT EXISTS customer_tickets (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  channel TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('promo', 'txn')),
  message_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'processed')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('recap', 'po', 'message')),
  supplier_id TEXT REFERENCES suppliers(id),
  customer_id TEXT REFERENCES customers(id),
  payload_json TEXT NOT NULL,
  amount_idr INTEGER NOT NULL DEFAULT 0,
  tier INTEGER NOT NULL CHECK (tier IN (1, 2, 3)),
  status TEXT NOT NULL CHECK (status IN (
    'DRAFT',
    'CHECKING',
    'BLOCKED',
    'TIER1_EXECUTED',
    'TIER2_PENDING',
    'TIER3_PENDING',
    'APPROVED',
    'EXECUTED',
    'REJECTED',
    'EXPIRED_SAFE',
    'ROLLED_BACK'
  )),
  risk_json TEXT NOT NULL,
  explanation TEXT NOT NULL,
  rule_version_id TEXT NOT NULL REFERENCES intent_versions(id),
  model_id TEXT,
  prompt_version TEXT,
  base_version_id TEXT,
  idempotency_key TEXT NOT NULL,
  review_opened_at TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_actions_idempotency
  ON actions(idempotency_key);

CREATE INDEX IF NOT EXISTS idx_actions_queue
  ON actions(tier, status);

CREATE INDEX IF NOT EXISTS idx_actions_supplier_time
  ON actions(supplier_id, created_at);

CREATE TABLE IF NOT EXISTS ledger_entries (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('ai', 'staff', 'owner', 'system')),
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  action_id TEXT,
  rule_version_id TEXT,
  tier INTEGER,
  tier_before INTEGER,
  tier_after INTEGER,
  decision TEXT NOT NULL,
  reason TEXT NOT NULL,
  amount_idr INTEGER,
  payload_masked_json TEXT NOT NULL,
  diff_json TEXT,
  model_id TEXT,
  prompt_version TEXT,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ledger_filter
  ON ledger_entries(actor_type, event_type, ts);

CREATE TABLE IF NOT EXISTS llm_calls (
  id TEXT PRIMARY KEY,
  ts TEXT NOT NULL,
  gate TEXT NOT NULL CHECK (gate IN ('intent', 'agent')),
  model_id TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  latency_ms INTEGER NOT NULL,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  retry_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('ok', 'error', 'timeout', 'skipped')),
  error TEXT
);

CREATE INDEX IF NOT EXISTS idx_llm_calls_ts
  ON llm_calls(ts);

CREATE TRIGGER IF NOT EXISTS trg_ledger_no_update
BEFORE UPDATE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger_entries is append-only: UPDATE forbidden');
END;

CREATE TRIGGER IF NOT EXISTS trg_ledger_no_delete
BEFORE DELETE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger_entries is append-only: DELETE forbidden');
END;