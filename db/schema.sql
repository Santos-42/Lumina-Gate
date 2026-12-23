-- Skema gabungan Lumina Gate (basis Frontend + penambahan MD)
-- Semua kolom waktu menyimpan ISO-8601 UTC atau label zona Asia/Jakarta.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Owner', 'Staf')),
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  store_name TEXT NOT NULL DEFAULT 'Toko Sumber Pangan Jaya',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Owner', 'Staf')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS policy_versions (
  version TEXT PRIMARY KEY,
  version_num INTEGER NOT NULL UNIQUE,
  actor TEXT NOT NULL CHECK (actor IN ('Owner', 'Staf')),
  activated_at TEXT NOT NULL,
  timestamp_label TEXT NOT NULL,
  date_label TEXT NOT NULL,
  rule_text TEXT NOT NULL,
  tool_read_stock INTEGER NOT NULL DEFAULT 1,
  tool_draft_po INTEGER NOT NULL DEFAULT 1,
  tool_draft_customer_msg INTEGER NOT NULL DEFAULT 1,
  min_stock_trigger INTEGER NOT NULL,
  max_po_tier2_idr INTEGER NOT NULL,
  aggregation_window_days INTEGER NOT NULL DEFAULT 7,
  require_promo_consent INTEGER NOT NULL DEFAULT 1,
  forbid_raw_pii_to_llm INTEGER NOT NULL DEFAULT 1,
  tier3_ttl_hours INTEGER NOT NULL DEFAULT 24,
  scoring_config_json TEXT,
  status TEXT NOT NULL CHECK (status IN ('Aktif', 'Arsip'))
);

CREATE INDEX IF NOT EXISTS idx_policy_versions_status ON policy_versions (status);

CREATE TABLE IF NOT EXISTS inbox_items (
  id TEXT PRIMARY KEY,
  base_tier INTEGER NOT NULL CHECK (base_tier IN (2, 3)),
  kind TEXT NOT NULL CHECK (kind IN ('po', 'message')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'expired_safe', 'rolled_back')),
  title TEXT NOT NULL,
  ttl TEXT NOT NULL,
  supplier TEXT,
  sku TEXT,
  qty INTEGER,
  ai_qty INTEGER,
  unit_label TEXT,
  unit_price INTEGER,
  current_stock INTEGER,
  prior_7day_supplier_idr INTEGER DEFAULT 0,
  reason TEXT,
  reversibility TEXT,
  reversibility_note TEXT,
  customer_id TEXT,
  order_id TEXT,
  channel TEXT,
  purpose TEXT,
  message_text TEXT,
  reject_reason TEXT,
  updated_at TEXT NOT NULL,
  review_opened_at TEXT,
  expires_at TEXT,
  idempotency_key TEXT UNIQUE,
  model_id TEXT,
  prompt_version TEXT
);

CREATE INDEX IF NOT EXISTS idx_inbox_items_status ON inbox_items (status);

CREATE TABLE IF NOT EXISTS customer_consents (
  id TEXT PRIMARY KEY,
  promo_status TEXT NOT NULL CHECK (promo_status IN ('aktif', 'opt-out', 'kedaluwarsa', 'tanpa-izin')),
  transactional_status TEXT NOT NULL CHECK (transactional_status IN ('aktif', 'nonaktif')),
  source_and_validity TEXT NOT NULL,
  expires_at TEXT,
  updated_at_label TEXT NOT NULL,
  consent_source TEXT,
  consent_granted_at TEXT,
  consent_expires_at TEXT,
  opted_out_at TEXT,
  redacted_at TEXT
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  row_no INTEGER PRIMARY KEY,
  time_wib TEXT NOT NULL,
  created_at TEXT NOT NULL,
  attribution TEXT NOT NULL,
  attr_code TEXT NOT NULL CHECK (attr_code IN ('owner', 'staff', 'ai', 'system')),
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'intent_activated',
      'pre_action_check',
      'blocked',
      'consent_revoked',
      'consent_renewed',
      'kill_switch',
      'user_registered',
      'oauth_login'
    )
  ),
  action TEXT NOT NULL,
  detail_title TEXT NOT NULL,
  verdict TEXT NOT NULL,
  verdict_tone TEXT NOT NULL CHECK (verdict_tone IN ('tier1', 'tier2', 'tier3', 'primary')),
  diff_json TEXT NOT NULL,
  meta_json TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  hmac_signature TEXT NOT NULL,
  action_id TEXT,
  rule_version_id TEXT,
  tier INTEGER,
  tier_before INTEGER,
  tier_after INTEGER,
  decision TEXT,
  reason TEXT,
  amount_idr INTEGER,
  payload_masked_json TEXT,
  model_id TEXT,
  prompt_version TEXT
);

CREATE INDEX IF NOT EXISTS idx_ledger_event_attr ON ledger_entries (event_type, attr_code);

CREATE TABLE IF NOT EXISTS system_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  store_name TEXT NOT NULL,
  model_name TEXT NOT NULL,
  model_status TEXT NOT NULL CHECK (model_status IN ('OK', 'DEGRADED')),
  kill_switch_active INTEGER NOT NULL DEFAULT 0,
  kill_switch_reason TEXT NOT NULL DEFAULT '',
  auto_paused INTEGER NOT NULL DEFAULT 0,
  consecutive_blocks INTEGER NOT NULL DEFAULT 1,
  max_consecutive_blocks INTEGER NOT NULL DEFAULT 3,
  tier1_count INTEGER NOT NULL DEFAULT 97,
  tier2_count INTEGER NOT NULL DEFAULT 30,
  tier3_count INTEGER NOT NULL DEFAULT 9,
  blocked_consent_count INTEGER NOT NULL DEFAULT 4,
  blocked_tool_count INTEGER NOT NULL DEFAULT 2,
  gate_latency_p50 INTEGER NOT NULL DEFAULT 14,
  gate_latency_p95 INTEGER NOT NULL DEFAULT 38,
  tokens_in INTEGER NOT NULL DEFAULT 48200,
  tokens_out INTEGER NOT NULL DEFAULT 12450,
  llm_errors INTEGER NOT NULL DEFAULT 0,
  llm_cost_usd REAL NOT NULL DEFAULT 0.042,
  consent_alert_text TEXT NOT NULL,
  last_tier1_json TEXT,
  chain_tampered INTEGER NOT NULL DEFAULT 0,
  last_chain_verified_at TEXT NOT NULL,
  reset_in_progress INTEGER NOT NULL DEFAULT 0,
  pause_reason TEXT,
  updated_by TEXT,
  updated_at TEXT
);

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

CREATE TABLE IF NOT EXISTS customer_tickets (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customer_consents(id),
  channel TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('promo', 'transactional')),
  message_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'processed')),
  created_at TEXT NOT NULL
);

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
  error TEXT,
  provider TEXT,
  reasoning_effort TEXT
);

CREATE INDEX IF NOT EXISTS idx_llm_calls_ts ON llm_calls(ts);

-- Jaminan append-only untuk ledger_entries (reset demo melewati trigger via reset_in_progress)
CREATE TRIGGER IF NOT EXISTS trg_ledger_no_update
BEFORE UPDATE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger_entries bersifat append-only dan tidak dapat diubah');
END;

CREATE TRIGGER IF NOT EXISTS trg_ledger_no_delete
BEFORE DELETE ON ledger_entries
WHEN COALESCE((SELECT reset_in_progress FROM system_state WHERE id = 1), 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'ledger_entries bersifat append-only dan tidak dapat dihapus');
END;
