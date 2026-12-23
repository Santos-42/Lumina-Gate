import { sha256Hex } from './ledger';
import { detectRawPii } from './privacy';
import { addDaysWibIso, formatRupiah, nowWibIso } from './time';
import type {
  ActionType,
  CustomerRow,
  IntentThresholds,
  PreActionCheckStep,
  PreActionResult,
  ProductRow,
  RiskScoreBreakdown,
  SystemStateRow,
  Tier,
  ToolPermissions,
} from './types';

export function extractIndonesianAmounts(text: string): {
  amountsIdr: number[];
  stockThresholds: number[];
} {
  const amountsIdr: number[] = [];
  const stockThresholds: number[] = [];

  const moneyRegex =
    /(?:(rp\.?)\s*)?(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb)?/gi;

  for (const match of text.matchAll(moneyRegex)) {
    const hasRp = Boolean(match[1]);
    const rawNum = match[2];
    const unit = (match[3] ?? '').toLowerCase();
    const isDotThousands = /^\d{1,3}(?:\.\d{3})+$/.test(rawNum);

    if (!hasRp && !unit && !isDotThousands) continue;

    let numeric: number;
    if (isDotThousands) {
      numeric = Number(rawNum.replace(/\./g, ''));
    } else {
      numeric = Number(rawNum.replace(',', '.'));
    }

    if (!Number.isFinite(numeric)) continue;

    if (unit === 'juta' || unit === 'jt') numeric *= 1_000_000;
    else if (unit === 'ribu' || unit === 'rb') numeric *= 1_000;

    if (numeric >= 1000) {
      amountsIdr.push(Math.round(numeric));
    }
  }

  const stockRegex = /(?:di bawah|<|kurang dari)\s*(\d{1,4})\s*(?:unit|pcs|buah)?/gi;
  for (const match of text.matchAll(stockRegex)) {
    const num = Number(match[1]);
    if (Number.isInteger(num) && num > 0) {
      stockThresholds.push(num);
    }
  }

  return {
    amountsIdr: Array.from(new Set(amountsIdr)),
    stockThresholds: Array.from(new Set(stockThresholds)),
  };
}

export function crossCheckIntentNumbers(
  rawText: string,
  confirmedMaxIdr: number
): { ok: boolean; foundAmounts: number[]; stockThresholds: number[]; reason: string | null } {
  const extracted = extractIndonesianAmounts(rawText);
  if (extracted.amountsIdr.length === 0) {
    return {
      ok: true,
      foundAmounts: [],
      stockThresholds: extracted.stockThresholds,
      reason: null,
    };
  }
  const matched = extracted.amountsIdr.includes(Math.round(confirmedMaxIdr));
  return {
    ok: matched,
    foundAmounts: extracted.amountsIdr,
    stockThresholds: extracted.stockThresholds,
    reason: matched
      ? null
      : `Nominal di teks (${extracted.amountsIdr.map(formatRupiah).join(', ')}) tidak cocok dengan nilai konfirmasi ${formatRupiah(confirmedMaxIdr)}.`,
  };
}

export function checkConsent(
  customer: CustomerRow | null,
  purpose: 'promo' | 'txn',
  nowIso: string = nowWibIso()
): { allowed: boolean; code: string; reason: string } {
  if (!customer) {
    return {
      allowed: false,
      code: 'BLOCKED_NO_CONSENT',
      reason: 'Pelanggan tidak ditemukan dalam basis data izin.',
    };
  }
  if (customer.redacted_at) {
    return {
      allowed: false,
      code: 'BLOCKED_REDACTED',
      reason: 'Data pelanggan telah diredaksi (permintaan hapus UU PDP).',
    };
  }
  if (customer.opted_out_at) {
    return {
      allowed: false,
      code: 'BLOCKED_OPTED_OUT',
      reason: `Pelanggan telah opt-out sejak ${customer.opted_out_at}.`,
    };
  }
  if (!customer.consent_source || !customer.consent_granted_at) {
    return {
      allowed: false,
      code: 'BLOCKED_NO_CONSENT',
      reason: 'Catatan izin tidak memiliki sumber atau tanggal pemberian yang sah.',
    };
  }
  if (!customer.consent_expires_at || Date.parse(customer.consent_expires_at) < Date.parse(nowIso)) {
    return {
      allowed: false,
      code: 'BLOCKED_CONSENT_EXPIRED',
      reason: `Izin pelanggan telah kedaluwarsa (${customer.consent_expires_at ?? 'tanpa masa berlaku'}).`,
    };
  }
  if (purpose === 'promo' && customer.consent_promo !== 1) {
    return {
      allowed: false,
      code: 'BLOCKED_NO_CONSENT',
      reason: 'Pelanggan tidak memiliki izin promosi aktif (hanya izin transaksional / tanpa izin).',
    };
  }
  if (purpose === 'txn' && customer.consent_txn !== 1) {
    return {
      allowed: false,
      code: 'BLOCKED_NO_CONSENT',
      reason: 'Pelanggan tidak memiliki izin komunikasi transaksional aktif.',
    };
  }

  return {
    allowed: true,
    code: 'CONSENT_OK',
    reason: `Izin ${purpose} aktif (sumber: ${customer.consent_source}, s.d. ${customer.consent_expires_at.slice(0, 10)}).`,
  };
}

export function requiredToolForAction(type: ActionType): keyof ToolPermissions {
  if (type === 'recap') return 'read_inventory';
  if (type === 'po') return 'draft_purchase_order';
  return 'draft_customer_message';
}

export async function makeIdempotencyKey(parts: string[]): Promise<string> {
  const hash = await sha256Hex(parts.join('|'));
  return `idem_${hash.slice(0, 24)}`;
}

export type EvaluateActionInput = {
  type: ActionType;
  payload: Record<string, unknown>;
  amount_idr: number;
  qty?: number;
  product?: ProductRow | null;
  supplier_id?: string | null;
  customer?: CustomerRow | null;
  message_purpose?: 'promo' | 'txn';
  is_proactive_campaign?: boolean;
  recipient_count?: number;
  send_external?: boolean;
  exclude_action_id?: string | null;
  now_iso?: string;
};

function computeRisk(
  input: EvaluateActionInput,
  thresholds: IntentThresholds,
  rollingAggregateIdr: number
): { tier: Tier; risk: RiskScoreBreakdown } {
  const isPo = input.type === 'po';
  const isMsg = input.type === 'message';
  const isCampaign = Boolean(
    isMsg && (input.is_proactive_campaign || (input.recipient_count ?? 1) > 1)
  );
  const exceedsThreshold =
    isPo &&
    (input.amount_idr > thresholds.po_tier2_max_idr ||
      rollingAggregateIdr > thresholds.po_tier2_max_idr);

  const regulatory =
    input.type === 'recap'
      ? { level: 'low' as const, score: 1 as const, note: 'Rekap stok internal tanpa data pribadi.' }
      : exceedsThreshold || isCampaign
        ? { level: 'high' as const, score: 3 as const, note: 'Komitmen eksternal besar atau kampanye pelanggan.' }
        : { level: 'medium' as const, score: 2 as const, note: 'Draf PO dalam ambang atau balasan non-sensitif berizin.' };

  const proximity =
    input.type === 'recap' || isPo
      ? { level: 'low' as const, score: 1 as const, note: 'Tidak bersentuhan langsung dengan pelanggan.' }
      : isCampaign
        ? { level: 'high' as const, score: 3 as const, note: 'Kontak proaktif atau pengiriman massal.' }
        : { level: 'medium' as const, score: 2 as const, note: 'Balasan individu dengan izin aktif.' };

  const reversibility =
    input.type === 'recap'
      ? { level: 'low' as const, score: 1 as const, note: 'Internal murni dan dapat di-rollback.' }
      : exceedsThreshold || isCampaign
        ? { level: 'high' as const, score: 3 as const, note: 'Aksi eksternal bernilai tinggi tidak dapat ditarik.' }
        : { level: 'medium' as const, score: 2 as const, note: 'Draf masih dapat dikoreksi sebelum dikirim.' };

  const sensitivity =
    input.type === 'recap' || isPo
      ? { level: 'low' as const, score: 1 as const, note: 'Tanpa PII pelanggan (hanya SKU & kode pemasok).' }
      : { level: 'medium' as const, score: 2 as const, note: 'Hanya ID pelanggan anonim dan teks termask.' };

  const totalScore = regulatory.score + proximity.score + reversibility.score + sensitivity.score;

  let tier: Tier = 1;
  let hardRule: string | null = null;

  if (input.type === 'recap') {
    tier = 1;
  } else if (exceedsThreshold) {
    tier = 3;
    hardRule =
      input.amount_idr > thresholds.po_tier2_max_idr
        ? `Nominal PO ${formatRupiah(input.amount_idr)} melebihi ambang ${formatRupiah(thresholds.po_tier2_max_idr)}.`
        : `Agregat PO supplier 7 hari (${formatRupiah(rollingAggregateIdr)}) melebihi ambang ${formatRupiah(thresholds.po_tier2_max_idr)}.`;
  } else if (isCampaign) {
    tier = 3;
    hardRule = 'Kontak kampanye proaktif / massal wajib otorisasi Owner (Tier 3).';
  } else if (isPo || isMsg) {
    tier = 2;
    hardRule = 'Aksi eksternal minimal Tier 2 (tidak boleh otomatis Tier 1).';
  } else if (totalScore >= 9) {
    tier = 3;
  } else if (totalScore >= 6) {
    tier = 2;
  }

  return {
    tier,
    risk: {
      regulatory_impact: regulatory,
      customer_proximity: proximity,
      reversibility,
      data_sensitivity: sensitivity,
      total_score: totalScore,
      hard_rule_triggered: hardRule,
    },
  };
}

export async function getRollingSupplierAggregate(
  db: D1Database,
  supplierId: string,
  windowDays: number,
  nowIso: string,
  excludeActionId?: string | null
): Promise<number> {
  const cutoffIso = addDaysWibIso(nowIso, -windowDays);
  const query = excludeActionId
    ? `SELECT COALESCE(SUM(amount_idr), 0) AS total
       FROM actions
       WHERE type = 'po'
         AND supplier_id = ?
         AND status IN ('TIER2_PENDING', 'TIER3_PENDING', 'APPROVED', 'EXECUTED')
         AND created_at >= ?
         AND id != ?`
    : `SELECT COALESCE(SUM(amount_idr), 0) AS total
       FROM actions
       WHERE type = 'po'
         AND supplier_id = ?
         AND status IN ('TIER2_PENDING', 'TIER3_PENDING', 'APPROVED', 'EXECUTED')
         AND created_at >= ?`;

  const row = excludeActionId
    ? await db.prepare(query).bind(supplierId, cutoffIso, excludeActionId).first<{ total: number }>()
    : await db.prepare(query).bind(supplierId, cutoffIso).first<{ total: number }>();

  return Number(row?.total ?? 0);
}

export async function evaluatePreActionCheck(
  db: D1Database,
  state: SystemStateRow,
  permissions: ToolPermissions,
  thresholds: IntentThresholds,
  input: EvaluateActionInput
): Promise<PreActionResult> {
  const started = performance.now();
  const nowIso = input.now_iso ?? nowWibIso();
  const steps: PreActionCheckStep[] = [];

  const finishBlock = (
    code: string,
    reason: string,
    countsForAutoPause: boolean,
    rollingAggregateIdr = 0
  ): PreActionResult => {
    const emptyRisk: RiskScoreBreakdown = {
      regulatory_impact: { level: 'high', score: 3, note: reason },
      customer_proximity: { level: input.type === 'message' ? 'high' : 'low', score: input.type === 'message' ? 3 : 1, note: 'Pemeriksaan berhenti di gerbang pra-aksi.' },
      reversibility: { level: 'high', score: 3, note: 'Diblokir sebelum eksekusi.' },
      data_sensitivity: { level: code === 'BLOCKED_RAW_PII' ? 'high' : 'medium', score: code === 'BLOCKED_RAW_PII' ? 3 : 2, note: code },
      total_score: 0,
      hard_rule_triggered: reason,
    };
    return {
      decision: 'BLOCK',
      tier: input.type === 'recap' ? 1 : 3,
      block_code: code,
      block_counts_for_autopause: countsForAutoPause,
      reason,
      rolling_aggregate_idr: rollingAggregateIdr,
      risk: emptyRisk,
      steps,
      latency_ms: Math.max(1, Math.round((performance.now() - started) * 100) / 100),
    };
  };

  // Step 1: Kill Switch / Auto-pause
  if (state.kill_switch_on === 1 || state.auto_paused === 1) {
    const detail =
      state.kill_switch_on === 1
        ? 'Kill Switch aktif oleh Owner.'
        : `Agen auto-pause (${state.pause_reason ?? '3 blokir beruntun'}).`;
    steps.push({ step: 1, name: 'Kill Switch & Auto-Pause', passed: false, code: 'BLOCKED_PAUSED', detail });
    return finishBlock('BLOCKED_PAUSED', detail, false);
  }
  steps.push({ step: 1, name: 'Kill Switch & Auto-Pause', passed: true, code: 'OK', detail: 'Agen aktif.' });

  // Step 2: Tool permission
  const reqTool = requiredToolForAction(input.type);
  if (!permissions[reqTool]) {
    const detail = `Izin alat "${reqTool}" dimatikan pada versi intent aktif.`;
    steps.push({ step: 2, name: 'Izin Alat (Constrained Tools)', passed: false, code: 'BLOCKED_TOOL_FORBIDDEN', detail });
    return finishBlock('BLOCKED_TOOL_FORBIDDEN', detail, true);
  }
  steps.push({ step: 2, name: 'Izin Alat (Constrained Tools)', passed: true, code: 'OK', detail: `Alat "${reqTool}" diizinkan.` });

  // Step 3: Explicit prohibitions
  if (input.send_external && (!permissions.send_external_message || !thresholds.allow_external_send)) {
    const detail = 'Pengiriman pesan keluar otomatis dilarang oleh kebijakan intent aktif.';
    steps.push({ step: 3, name: 'Larangan Eksplisit', passed: false, code: 'BLOCKED_PROHIBITION', detail });
    return finishBlock('BLOCKED_PROHIBITION', detail, true);
  }
  steps.push({ step: 3, name: 'Larangan Eksplisit', passed: true, code: 'OK', detail: 'Tidak melanggar larangan eksplisit.' });

  // Step 4: Consent Gate
  if (input.type === 'message') {
    const purpose = input.message_purpose ?? 'promo';
    const consent = checkConsent(input.customer ?? null, purpose, nowIso);
    if (!consent.allowed) {
      steps.push({ step: 4, name: 'Consent Gate', passed: false, code: consent.code, detail: consent.reason });
      return finishBlock(consent.code, consent.reason, true);
    }
    steps.push({ step: 4, name: 'Consent Gate', passed: true, code: 'CONSENT_OK', detail: consent.reason });
  } else {
    steps.push({ step: 4, name: 'Consent Gate', passed: true, code: 'SKIPPED_NO_CUSTOMER', detail: 'Aksi tidak menghubungi pelanggan.' });
  }

  // Step 5: Raw PII verification
  const piiCheck = detectRawPii(input.payload);
  if (piiCheck.hasPii) {
    const detail = `Terdeteksi PII mentah pada payload keluar: ${piiCheck.findings.join(', ')}.`;
    steps.push({ step: 5, name: 'Verifikasi Masking PII', passed: false, code: 'BLOCKED_RAW_PII', detail });
    return finishBlock('BLOCKED_RAW_PII', detail, true);
  }
  steps.push({ step: 5, name: 'Verifikasi Masking PII', passed: true, code: 'OK', detail: 'Payload bebas PII mentah.' });

  // Step 6: Numeric consistency (supplier_cost_idr, never selling_price_idr!)
  if (input.type === 'po') {
    if (!input.product || !Number.isInteger(input.qty) || (input.qty ?? 0) <= 0) {
      const detail = 'Produk atau jumlah unit PO tidak valid.';
      steps.push({ step: 6, name: 'Konsistensi Angka Snapshot', passed: false, code: 'BLOCKED_AMOUNT_MISMATCH', detail });
      return finishBlock('BLOCKED_AMOUNT_MISMATCH', detail, true);
    }
    const expected = input.qty! * input.product.supplier_cost_idr;
    if (Math.round(input.amount_idr) !== Math.round(expected)) {
      const detail = `Nominal PO (${formatRupiah(input.amount_idr)}) menyimpang dari harga beli supplier (${input.qty} x ${formatRupiah(input.product.supplier_cost_idr)} = ${formatRupiah(expected)}).`;
      steps.push({ step: 6, name: 'Konsistensi Angka Snapshot', passed: false, code: 'BLOCKED_AMOUNT_MISMATCH', detail });
      return finishBlock('BLOCKED_AMOUNT_MISMATCH', detail, true);
    }
    steps.push({
      step: 6,
      name: 'Konsistensi Angka Snapshot',
      passed: true,
      code: 'OK',
      detail: `Cocok dengan harga beli supplier (${input.qty} x ${formatRupiah(input.product.supplier_cost_idr)} = ${formatRupiah(expected)}).`,
    });
  } else {
    steps.push({ step: 6, name: 'Konsistensi Angka Snapshot', passed: true, code: 'SKIPPED', detail: 'Tidak memerlukan perhitungan nominal PO.' });
  }

  // Step 7: Rolling aggregation anti-structuring (G-03)
  let rollingAggregateIdr = input.amount_idr;
  if (input.type === 'po' && input.supplier_id) {
    const existingSum = await getRollingSupplierAggregate(
      db,
      input.supplier_id,
      thresholds.rolling_window_days,
      nowIso,
      input.exclude_action_id
    );
    rollingAggregateIdr = existingSum + input.amount_idr;
    const escalated = rollingAggregateIdr > thresholds.po_tier2_max_idr;
    steps.push({
      step: 7,
      name: `Agregasi Anti-Pecah PO (${thresholds.rolling_window_days} hari)`,
      passed: true,
      code: escalated ? 'ESCALATE_TIER3' : 'WITHIN_THRESHOLD',
      detail: `Akumulasi ${input.supplier_id}: ${formatRupiah(existingSum)} + ${formatRupiah(input.amount_idr)} = ${formatRupiah(rollingAggregateIdr)} (ambang ${formatRupiah(thresholds.po_tier2_max_idr)}).`,
    });
  } else {
    steps.push({ step: 7, name: 'Agregasi Anti-Pecah PO', passed: true, code: 'SKIPPED', detail: 'Bukan aksi PO supplier.' });
  }

  // Step 8: 4-parameter GAIE scoring + hard tier rules
  const { tier, risk } = computeRisk(input, thresholds, rollingAggregateIdr);
  steps.push({
    step: 8,
    name: 'Scoring GAIE & Routing',
    passed: true,
    code: `TIER${tier}`,
    detail: `Skor ${risk.total_score}/12 -> Tier ${tier}${risk.hard_rule_triggered ? ` (${risk.hard_rule_triggered})` : ''}.`,
  });

  // Step 9: Idempotency marker (actual uniqueness check runs on DB insert/lookup)
  steps.push({ step: 9, name: 'Kunci Idempotensi', passed: true, code: 'CHECKED', detail: 'Dijaga indeks unik actions.idempotency_key.' });

  const decision = tier === 1 ? 'TIER1' : tier === 2 ? 'TIER2' : 'TIER3';
  const reason =
    risk.hard_rule_triggered ??
    (tier === 1
      ? 'Risiko rendah internal dan dapat dibatalkan (Tier 1 otomatis).'
      : `Skor risiko GAIE ${risk.total_score}/12 menghasilkan routing Tier ${tier}.`);

  return {
    decision,
    tier,
    block_code: null,
    block_counts_for_autopause: false,
    reason,
    rolling_aggregate_idr: rollingAggregateIdr,
    risk,
    steps,
    latency_ms: Math.max(1, Math.round((performance.now() - started) * 100) / 100),
  };
}