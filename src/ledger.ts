import { maskObjectStrings } from './privacy';
import { nowWibIso } from './time';
import type { ActorType, LedgerEntryRow } from './types';

export const GENESIS_HASH = '0'.repeat(64);

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort();
  return (
    '{' +
    keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`).join(',') +
    '}'
  );
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export type HashableLedgerFields = {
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
};

export async function computeEntryHash(
  prevHash: string,
  fields: HashableLedgerFields
): Promise<string> {
  return sha256Hex(prevHash + canonicalJson(fields));
}

export type AppendLedgerInput = {
  ts?: string;
  actor_type: ActorType;
  actor_id: string;
  event_type: string;
  action_id?: string | null;
  rule_version_id?: string | null;
  tier?: number | null;
  tier_before?: number | null;
  tier_after?: number | null;
  decision: string;
  reason: string;
  amount_idr?: number | null;
  payload?: unknown;
  diff?: unknown;
  model_id?: string | null;
  prompt_version?: string | null;
};

export async function appendLedger(
  db: D1Database,
  input: AppendLedgerInput
): Promise<LedgerEntryRow> {
  const latest = await db
    .prepare('SELECT entry_hash FROM ledger_entries ORDER BY seq DESC LIMIT 1')
    .first<{ entry_hash: string }>();

  const prevHash = latest?.entry_hash ?? GENESIS_HASH;
  const maskedPayload = maskObjectStrings(input.payload ?? {});
  const maskedDiff = input.diff !== undefined && input.diff !== null
    ? maskObjectStrings(input.diff)
    : null;

  const fields: HashableLedgerFields = {
    ts: input.ts ?? nowWibIso(),
    actor_type: input.actor_type,
    actor_id: input.actor_id,
    event_type: input.event_type,
    action_id: input.action_id ?? null,
    rule_version_id: input.rule_version_id ?? null,
    tier: input.tier ?? null,
    tier_before: input.tier_before ?? null,
    tier_after: input.tier_after ?? null,
    decision: input.decision,
    reason: maskObjectStrings(input.reason),
    amount_idr: input.amount_idr ?? null,
    payload_masked_json: canonicalJson(maskedPayload),
    diff_json: maskedDiff === null ? null : canonicalJson(maskedDiff),
    model_id: input.model_id ?? null,
    prompt_version: input.prompt_version ?? null,
  };

  const entryHash = await computeEntryHash(prevHash, fields);

  const inserted = await db
    .prepare(
      `INSERT INTO ledger_entries (
        ts, actor_type, actor_id, event_type, action_id, rule_version_id,
        tier, tier_before, tier_after, decision, reason, amount_idr,
        payload_masked_json, diff_json, model_id, prompt_version, prev_hash, entry_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING *`
    )
    .bind(
      fields.ts,
      fields.actor_type,
      fields.actor_id,
      fields.event_type,
      fields.action_id,
      fields.rule_version_id,
      fields.tier,
      fields.tier_before,
      fields.tier_after,
      fields.decision,
      fields.reason,
      fields.amount_idr,
      fields.payload_masked_json,
      fields.diff_json,
      fields.model_id,
      fields.prompt_version,
      prevHash,
      entryHash
    )
    .first<LedgerEntryRow>();

  if (!inserted) {
    throw new Error('Gagal menulis baris baru ke Scope Ledger');
  }

  return inserted;
}

export type VerifyChainResult = {
  valid: boolean;
  total_entries: number;
  chain_head: string;
  broken_at_seq: number | null;
  broken_reason: string | null;
};

export async function verifyLedgerEntries(entries: LedgerEntryRow[]): Promise<VerifyChainResult> {
  let expectedPrev = GENESIS_HASH;

  for (const row of entries) {
    if (row.prev_hash !== expectedPrev) {
      return {
        valid: false,
        total_entries: entries.length,
        chain_head: expectedPrev,
        broken_at_seq: row.seq,
        broken_reason: 'prev_hash tidak cocok dengan entry_hash baris sebelumnya',
      };
    }

    const fields: HashableLedgerFields = {
      ts: row.ts,
      actor_type: row.actor_type,
      actor_id: row.actor_id,
      event_type: row.event_type,
      action_id: row.action_id,
      rule_version_id: row.rule_version_id,
      tier: row.tier,
      tier_before: row.tier_before,
      tier_after: row.tier_after,
      decision: row.decision,
      reason: row.reason,
      amount_idr: row.amount_idr,
      payload_masked_json: row.payload_masked_json,
      diff_json: row.diff_json,
      model_id: row.model_id,
      prompt_version: row.prompt_version,
    };

    const recomputed = await computeEntryHash(row.prev_hash, fields);
    if (recomputed !== row.entry_hash) {
      return {
        valid: false,
        total_entries: entries.length,
        chain_head: expectedPrev,
        broken_at_seq: row.seq,
        broken_reason: 'entry_hash tidak cocok (isi baris terindikasi berubah)',
      };
    }

    expectedPrev = row.entry_hash;
  }

  return {
    valid: true,
    total_entries: entries.length,
    chain_head: expectedPrev,
    broken_at_seq: null,
    broken_reason: null,
  };
}

export async function verifyLedgerChain(db: D1Database): Promise<VerifyChainResult> {
  const { results } = await db
    .prepare('SELECT * FROM ledger_entries ORDER BY seq ASC')
    .all<LedgerEntryRow>();
  return verifyLedgerEntries(results ?? []);
}