#!/usr/bin/env node
// Generate a production-safe D1 seed for Lumina Gate.
// No demo users, no demo ledger, no LLM configuration. Owner credentials and
// LEDGER_HMAC_SECRET are supplied through environment variables and never written
// in plaintext to the generated SQL.
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GENESIS_HASH = '0'.repeat(64);
const LEDGER_CANONICAL_VERSION = 'ledger-v3';
const PBKDF2_ITERATIONS = 100000;

function fail(message) {
  console.error(`[production-seed] ${message}`);
  process.exit(1);
}

function sql(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sha256(input) {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function hmacSha256(message, secret) {
  return createHmac('sha256', secret).update(message, 'utf8').digest('hex');
}

function formatWibTime(date) {
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hh}:${mm} WIB`;
}

function formatJakartaDate(date) {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatJakartaShortTimestamp(date) {
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('day')}/${get('month')}, ${get('hour')}:${get('minute')}`;
}

function canonicalizeLedgerPayload(entry) {
  const canonicalMeta = Object.keys(entry.meta)
    .sort()
    .filter((key) => entry.meta[key] !== undefined)
    .map((key) => [key, entry.meta[key]]);
  const nullable = (value) => (value === undefined ? null : value);
  return JSON.stringify([
    LEDGER_CANONICAL_VERSION,
    entry.rowNo,
    nullable(entry.timeWib),
    nullable(entry.createdAtIso),
    nullable(entry.attribution),
    nullable(entry.attrCode),
    nullable(entry.eventType),
    nullable(entry.action),
    nullable(entry.detailTitle),
    nullable(entry.verdict),
    nullable(entry.verdictTone),
    nullable(entry.decision),
    nullable(entry.reason),
    nullable(entry.amountIdr),
    nullable(entry.prevHash),
    [entry.diff.removed, entry.diff.added],
    canonicalMeta,
    nullable(entry.actionId),
    nullable(entry.ruleVersionId),
    nullable(entry.tier),
    nullable(entry.tierBefore),
    nullable(entry.tierAfter),
    nullable(entry.payloadMaskedJson),
    nullable(entry.modelId),
    nullable(entry.promptVersion),
  ]);
}

async function main() {
  const ownerEmail = process.env.PROD_OWNER_EMAIL?.trim().toLowerCase();
  const ownerName = process.env.PROD_OWNER_NAME?.trim();
  const ownerPassword = process.env.PROD_OWNER_PASSWORD ?? '';
  const storeName = process.env.PROD_STORE_NAME?.trim() || 'Toko Sumber Pangan Jaya';
  const ownerId = process.env.PROD_OWNER_ID?.trim() || 'usr-owner-01';
  const hmacSecret = process.env.LEDGER_HMAC_SECRET?.trim() || '';
  const modelName = process.env.MODEL_NAME?.trim() || 'Muse Ember 1.1';
  const outPath = path.resolve(root, process.env.PROD_SEED_OUT?.trim() || 'db/seed.production.sql');

  if (!ownerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    fail('PROD_OWNER_EMAIL wajib diisi dengan email valid.');
  }
  if (!ownerName) fail('PROD_OWNER_NAME wajib diisi.');
  if (ownerPassword.length < 12) fail('PROD_OWNER_PASSWORD minimal 12 karakter.');
  if (hmacSecret.length < 32) fail('LEDGER_HMAC_SECRET wajib minimal 32 karakter acak.');
  if (!/^[a-z0-9._-]+$/i.test(ownerId)) fail('PROD_OWNER_ID hanya boleh huruf, angka, titik, underscore, strip.');

  const now = new Date();
  const nowIso = now.toISOString();
  const timeWib = formatWibTime(now);
  const dateLabel = formatJakartaDate(now).toUpperCase();
  const timestampLabel = formatJakartaShortTimestamp(now);
  const saltHex = randomBytes(16).toString('hex');
  const hashHex = pbkdf2Sync(ownerPassword, Buffer.from(saltHex, 'hex'), PBKDF2_ITERATIONS, 32, 'sha256').toString('hex');

  const scoringConfig = {
    version: 'gaie-v1',
    weights: { regulatory: 1, proximity: 1, reversibility: 1, sensitivity: 1 },
    tier3MinScore: 9,
    minimumTier: { po: 2, message: 2 },
  };

  const ruleText =
    'Pantau stok dan siapkan draf order ulang maksimal Rp5.000.000 bila stok di bawah 10 unit; dilarang menghubungi pelanggan tanpa izin promosi yang masih berlaku.';

  const ledgerMeta = {
    model: modelName.toLowerCase().replace(/\s+/g, '-'),
    rule_version: 'v1',
    prompt_version: 'n/a',
  };
  const ledgerDiff = {
    removed: 'intent_awal: belum ada',
    added: 'max_po_tier2_idr: 5000000 (v1)',
  };
  const ledgerBase = {
    rowNo: 139,
    timeWib,
    createdAtIso: nowIso,
    attribution: 'Owner',
    attrCode: 'owner',
    eventType: 'intent_activated',
    action: 'INTENT_ACTIVATED (v1)',
    detailTitle: 'Aktivasi Aturan Bisnis Awal v1',
    verdict: 'Aturan Aktif',
    verdictTone: 'primary',
    decision: 'POLICY_ACTIVATED',
    reason: 'Provisioning production awal.',
    amountIdr: null,
    prevHash: GENESIS_HASH,
    diff: ledgerDiff,
    meta: ledgerMeta,
    actionId: null,
    ruleVersionId: 'v1',
    tier: null,
    tierBefore: null,
    tierAfter: null,
    payloadMaskedJson: null,
    modelId: null,
    promptVersion: null,
  };
  const entryHash = sha256(canonicalizeLedgerPayload(ledgerBase));
  const hmacSignature = hmacSha256(entryHash, hmacSecret);

  const lines = [
    '-- Production seed Lumina Gate — dihasilkan oleh scripts/prepare-production-seed.mjs',
    '-- Tidak berisi akun demo, data pelanggan demo, atau ledger demo.',
    '-- File ini berisi hash kata sandi Owner dan tanda tangan HMAC; jangan di-commit.',
    '',
    'INSERT OR IGNORE INTO users (id, email, name, role, password_salt, password_hash, store_name, created_at)',
    `VALUES (${sql(ownerId)}, ${sql(ownerEmail)}, ${sql(ownerName)}, 'Owner', ${sql(saltHex)}, ${sql(hashHex)}, ${sql(storeName)}, ${sql(nowIso)});`,
    '',
    'INSERT OR IGNORE INTO policy_versions (',
    '  version, version_num, actor, activated_at, timestamp_label, date_label,',
    '  rule_text, tool_read_stock, tool_draft_po, tool_draft_customer_msg,',
    '  min_stock_trigger, max_po_tier2_idr, aggregation_window_days,',
    '  require_promo_consent, forbid_raw_pii_to_llm, tier3_ttl_hours, scoring_config_json, status',
    ')',
    'VALUES (',
    `  'v1', 1, 'Owner', ${sql(nowIso)}, ${sql(timestampLabel)}, ${sql(dateLabel)},`,
    `  ${sql(ruleText)},`,
    `  1, 1, 1, 10, 5000000, 7, 1, 1, 24, ${sql(JSON.stringify(scoringConfig))}, 'Aktif'`,
    ');',
    '',
    'INSERT OR IGNORE INTO system_state (',
    '  id, store_name, model_name, model_status,',
    '  kill_switch_active, kill_switch_reason, auto_paused,',
    '  consecutive_blocks, max_consecutive_blocks,',
    '  tier1_count, tier2_count, tier3_count,',
    '  blocked_consent_count, blocked_tool_count,',
    '  gate_latency_p50, gate_latency_p95,',
    '  tokens_in, tokens_out, llm_errors, llm_cost_usd,',
    '  consent_alert_text, last_tier1_json, chain_tampered,',
    '  last_chain_verified_at, reset_in_progress',
    ')',
    'VALUES (',
    `  1, ${sql(storeName)}, ${sql(modelName)}, 'OK',`,
    "  0, '', 0, 0, 3,",
    '  0, 0, 0, 0, 0, 14, 38, 0, 0, 0, 0,',
    `  'Belum ada peringatan consent.', NULL, 0, ${sql(timestampLabel + ' WIB')}, 0`,
    ');',
    '',
    '-- Katalog awal (tanpa data pelanggan).',
    'INSERT OR IGNORE INTO suppliers (id, code, name, contact_internal) VALUES',
    "  ('SUP-001','KN','PT Karya Nabati Nusantara','supplier.internal@lumina.local'),",
    "  ('SUP-002','BN','PT Beras Nusantara Sejahtera','supplier.internal@lumina.local'),",
    "  ('SUP-003','DJ','PT Distribusi Nusantara','supplier.internal@lumina.local');",
    '',
    'INSERT OR IGNORE INTO products (id, sku, name, stock_qty, min_stock, supplier_cost_idr, selling_price_idr, supplier_id, avg_daily_sales) VALUES',
    "  ('PRD-A','SKU-001','Produk A Tabungan',6,10,80000,120000,'SUP-003',3),",
    "  ('PRD-B','SKU-002','Produk B Premium',4,10,150000,210000,'SUP-001',2),",
    "  ('PRD-C','SKU-003','Produk C Reguler',42,10,95000,135000,'SUP-001',2),",
    "  ('PRD-MGR','MGR-2L-04','Minyak Goreng Kemasan 2L',4,10,48000,55000,'SUP-001',12),",
    "  ('PRD-BRS','BRS-PW-05','Beras Pandan Wangi 5kg',6,10,57500,68000,'SUP-002',5),",
    "  ('PRD-HIGH','HIGH-MARGIN-01','Produk Margin Tinggi (uji D-3)',4,10,70000,6000000,'SUP-003',2);",
    '',
    '-- Ledger genesis production (row #139), ditandatangani LEDGER_HMAC_SECRET produksi.',
    'INSERT OR IGNORE INTO ledger_entries (',
    '  row_no, time_wib, created_at, attribution, attr_code, event_type,',
    '  action, detail_title, verdict, verdict_tone, diff_json, meta_json,',
    '  prev_hash, entry_hash, hmac_signature,',
    '  action_id, rule_version_id, tier, tier_before, tier_after, decision,',
    '  reason, amount_idr, payload_masked_json, model_id, prompt_version',
    ')',
    'VALUES (',
    `  139, ${sql(timeWib)}, ${sql(nowIso)}, 'Owner', 'owner', 'intent_activated',`,
    `  'INTENT_ACTIVATED (v1)', 'Aktivasi Aturan Bisnis Awal v1', 'Aturan Aktif', 'primary',`,
    `  ${sql(JSON.stringify(ledgerDiff))}, ${sql(JSON.stringify(ledgerMeta))},`,
    `  ${sql(GENESIS_HASH)}, ${sql(entryHash)}, ${sql(hmacSignature)},`,
    "  NULL, 'v1', NULL, NULL, NULL, 'POLICY_ACTIVATED',",
    "  'Provisioning production awal.', NULL, NULL, NULL, NULL",
    ');',
    '',
  ];

  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, lines.join('\n'), { encoding: 'utf8', mode: 0o600 });
  console.log(`[production-seed] Ditulis: ${outPath}`);
  console.log(`[production-seed] Owner: ${ownerEmail} (${ownerId}); ledger genesis row #139 siap diverifikasi.`);
  console.log('[production-seed] Jangan commit file ini. Jalankan schema.sql lalu file ini ke D1 --remote.');
  console.log('[production-seed] LLM tidak dikonfigurasi; jangan set LLM_API_KEY untuk tahap ini.');
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
