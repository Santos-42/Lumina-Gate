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
