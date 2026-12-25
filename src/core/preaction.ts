// pre-action check deterministik untuk jalur /api/v1 — memadukan MD §9
// (9 langkah berurutan + empat parameter GAIE) dengan bentuk data gabungan
// (policy_versions / inbox_items / customer_consents). Murni fungsi, tanpa IO.

import { detectPromptInjection, maskFreeText } from '../../shared/policy-engine/privacy';
import { formatIDR } from '../../shared/policy-engine/router';
import { normalizeScoringConfig } from '../../shared/policy-engine/scoring';
import type {
  CustomerConsent,
  InboxItem,
  PolicyVersion,
  SystemState,
} from '../../shared/policy-engine/types';

export type GaieLevel = 'low' | 'medium' | 'high';
export interface GaieParam {
  level: GaieLevel;
  score: 1 | 2 | 3;
  note: string;
}
export interface GaieRisk {
  regulatory_impact: GaieParam;
  customer_proximity: GaieParam;
  reversibility: GaieParam;
  data_sensitivity: GaieParam;
  total_score: number;
  hard_rule_triggered: string | null;
  scoring_version: string;
}

export interface PreActionStep {
  step: number;
  name: string;
  passed: boolean;
  code: string;
  detail: string;
}

export interface PreActionInput {
  kind: 'po' | 'message' | 'recap';
  policy: PolicyVersion;
  system: SystemState;
  item?: InboxItem | null;
  baseTier?: 2 | 3;
  qty?: number;
  unitPrice?: number;
  amountIdr?: number;
  purpose?: 'transactional' | 'promo';
  draftText?: string;
  supplier?: string | null;
  consent?: CustomerConsent | null;
  rollingAggregateIdr?: number;
  snapshotUnitPrice?: number | null;
  now?: Date;
}

export interface PreActionOutcome {
  decision: 'BLOCK' | 'TIER1' | 'TIER2' | 'TIER3';
  tier: 1 | 2 | 3;
  blockCode: string | null;
  blockCountsForAutopause: boolean;
  reason: string;
  risk: GaieRisk;
  steps: PreActionStep[];
  latencyMs: number;
}

export type EffectiveConsent = {
  promo: 'aktif' | 'opt-out' | 'kedaluwarsa' | 'tanpa-izin';
  transactional: 'aktif' | 'nonaktif';
};

/**
 * G-04: consent dinamis — kedaluwarsa dihitung dari expiresAtIso dan
 * consent tanpa sumber/tanggal yang sah dianggap tidak ada izin.
 */
export function effectiveConsentState(
  consent: CustomerConsent | null | undefined,
  now: Date = new Date(),
): EffectiveConsent {
  if (!consent) {
    return { promo: 'tanpa-izin', transactional: 'nonaktif' };
  }
  let promo = consent.promoStatus;
  const source = (consent.sourceAndValidity ?? '').trim();
  const missingSource = source === '' || source === '-' || /tidak tercatat/i.test(source);
  if (promo === 'aktif') {
    if (missingSource) promo = 'tanpa-izin';
    else if (consent.expiresAtIso && Date.parse(consent.expiresAtIso) <= now.getTime()) {
      promo = 'kedaluwarsa';
    }
  }
  return {
    promo,
    transactional: consent.transactionalStatus === 'aktif' ? 'aktif' : 'nonaktif',
  };
}

function emptyRisk(note: string): GaieRisk {
  return {
    regulatory_impact: { level: 'high', score: 3, note },
    customer_proximity: { level: 'low', score: 1, note: 'Pemeriksaan berhenti di gerbang pra-aksi.' },
    reversibility: { level: 'high', score: 3, note: 'Diblokir sebelum eksekusi.' },
    data_sensitivity: { level: 'medium', score: 2, note },
    total_score: 0,
    hard_rule_triggered: note,
    scoring_version: 'blocked',
  };
}

function evaluateExplicitProhibition(
  policy: PolicyVersion,
  kind: 'po' | 'message' | 'recap',
  purpose: 'transactional' | 'promo',
  consent: CustomerConsent | null | undefined,
  now: Date,
): { violated: boolean; detail: string; clause: string } {
  const clauses = (policy.ruleText || '')
    .split(/[.;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const clause of clauses) {
    if (!/\b(dilarang|jangan)\b/i.test(clause)) continue;
    if (kind === 'message' && /(hubungi|kontak|kirim|pesan|promosi|whatsapp|pelanggan)/i.test(clause)) {
      const promoOnly = /promosi|promo/i.test(clause);
      if (promoOnly && purpose === 'transactional') continue;
      if (/(tanpa|belum)\s+(izin|persetujuan|consent)/i.test(clause)) {
        if (purpose === 'promo') {
          const eff = effectiveConsentState(consent ?? null, now);
          if (eff.promo !== 'aktif') {
            return {
              violated: true,
              clause,
              detail: 'Larangan eksplisit aturan aktif: dilarang menghubungi pelanggan tanpa izin promosi aktif.',
            };
          }
        }
        continue;
      }
      if (/(otomatis|langsung|semua)/i.test(clause)) {
        return { violated: true, clause, detail: 'Larangan eksplisit aturan aktif: kontak otomatis tidak diizinkan.' };
      }
      continue;
    }
    if (kind === 'po' && /(\bpo\b|purchase order|restock|order ulang|beli|pemasok)/i.test(clause)) {
      if (/(tanpa|belum)\s+(persetujuan|izin|consent)/i.test(clause)) continue;
      return { violated: true, clause, detail: 'Larangan eksplisit aturan aktif melarang pembuatan PO.' };
    }
  }
  return { violated: false, clause: '', detail: 'Tidak ada larangan eksplisit yang dilanggar.' };
}

export function evaluatePreAction(input: PreActionInput): PreActionOutcome {
  const started = performance.now();
  const now = input.now ?? new Date();
  const steps: PreActionStep[] = [];
  const latency = () => Math.max(1, Math.round((performance.now() - started) * 100) / 100);

  const finishBlock = (
    code: string,
    detail: string,
    countsForAutoPause: boolean,
    tier: 1 | 2 | 3 = input.kind === 'recap' ? 1 : 3,
  ): PreActionOutcome => ({
    decision: 'BLOCK',
    tier,
    blockCode: code,
    blockCountsForAutopause: countsForAutoPause,
    reason: detail,
    risk: emptyRisk(detail),
    steps,
    latencyMs: latency(),
  });

  // Step 1 — Kill Switch / Auto-Pause
  if (input.system.killSwitchActive || input.system.autoPaused) {
    const detail = input.system.killSwitchActive
      ? 'Kill Switch aktif oleh Owner.'
      : `Agen auto-pause (${input.system.killSwitchReason || '3 blokir beruntun'}).`;
    steps.push({ step: 1, name: 'Kill Switch & Auto-Pause', passed: false, code: 'BLOCKED_PAUSED', detail });
    return finishBlock('BLOCKED_PAUSED', detail, false);
  }
  steps.push({ step: 1, name: 'Kill Switch & Auto-Pause', passed: true, code: 'OK', detail: 'Agen aktif.' });

  // Step 2 — Izin alat (constrained tools)
  const toolName = input.kind === 'recap' ? 'readStock' : input.kind === 'po' ? 'draftPO' : 'draftCustomerMsg';
  const allowed =
    input.kind === 'recap'
      ? input.policy.tools.readStock
      : input.kind === 'po'
        ? input.policy.tools.draftPO
        : input.policy.tools.draftCustomerMsg;
  if (!allowed) {
    const detail = `Izin alat "${toolName}" dimatikan pada versi intent aktif (${input.policy.version}).`;
    steps.push({ step: 2, name: 'Izin Alat (Constrained Tools)', passed: false, code: 'BLOCKED_TOOL_FORBIDDEN', detail });
    return finishBlock('BLOCKED_TOOL_FORBIDDEN', detail, true);
  }
  steps.push({
    step: 2,
    name: 'Izin Alat (Constrained Tools)',
    passed: true,
    code: 'OK',
    detail: `Alat "${toolName}" diizinkan pada ${input.policy.version}.`,
  });

  // Step 3 — Larangan eksplisit dari teks aturan aktif (dievaluasi deterministik)
  const step3Purpose =
    input.purpose ?? (input.item && input.item.kind === 'message' ? input.item.purpose : 'transactional');
  const prohibition = evaluateExplicitProhibition(
    input.policy,
    input.kind,
    step3Purpose,
    input.consent,
    now,
  );
  if (prohibition.violated) {
    steps.push({
      step: 3,
      name: 'Larangan Eksplisit',
      passed: false,
      code: 'BLOCKED_EXPLICIT_PROHIBITION',
      detail: prohibition.detail,
    });
    return finishBlock('BLOCKED_EXPLICIT_PROHIBITION', prohibition.detail, true);
  }
  steps.push({
    step: 3,
    name: 'Larangan Eksplisit',
    passed: true,
    code: 'OK',
    detail: prohibition.detail,
  });

  // Step 4 — Consent Gate (per tujuan, dinamis kedaluwarsa)
  const purpose =
    input.purpose ?? (input.item && input.item.kind === 'message' ? input.item.purpose : 'transactional');
  if (input.kind === 'message') {
    if (purpose === 'promo' && !input.policy.requirePromoConsent) {
      steps.push({
        step: 4,
        name: 'Consent Gate',
        passed: true,
        code: 'CONSENT_WAIVED',
        detail: 'Owner menonaktifkan cek izin promosi pada intent aktif (tercatat di kebijakan).',
      });
    } else {
      const eff = effectiveConsentState(input.consent ?? null, now);
      if (purpose === 'promo') {
        if (eff.promo !== 'aktif') {
          const code =
            eff.promo === 'opt-out'
              ? 'BLOCKED_OPTED_OUT'
              : eff.promo === 'kedaluwarsa'
                ? 'BLOCKED_CONSENT_EXPIRED'
                : 'BLOCKED_NO_CONSENT';
          const detail =
            eff.promo === 'opt-out'
              ? 'Pelanggan telah opt-out (STOP) — kontak promosi diblokir.'
              : eff.promo === 'kedaluwarsa'
                ? `Izin promosi kedaluwarsa (${input.consent?.expiresAtIso ?? 'tanpa masa berlaku'}).`
                : 'Pelanggan tidak memiliki izin promosi aktif.';
          steps.push({ step: 4, name: 'Consent Gate', passed: false, code, detail });
          return finishBlock(code, detail, true);
        }
      } else if (eff.transactional !== 'aktif') {
        const detail = 'Izin transaksional pelanggan tidak aktif.';
        steps.push({ step: 4, name: 'Consent Gate', passed: false, code: 'BLOCKED_NO_CONSENT', detail });
        return finishBlock('BLOCKED_NO_CONSENT', detail, true);
      }
      steps.push({
        step: 4,
        name: 'Consent Gate',
        passed: true,
        code: 'CONSENT_OK',
        detail: `Izin ${purpose} aktif${input.consent?.expiresAtIso ? ` s.d. ${input.consent.expiresAtIso.slice(0, 10)}` : ''}.`,
      });
    }
  } else {
    steps.push({
      step: 4,
      name: 'Consent Gate',
      passed: true,
      code: 'SKIPPED_NO_CUSTOMER',
      detail: 'Aksi tidak menghubungi pelanggan.',
    });
  }

  // Step 5 — Verifikasi masking PII mentah
  const draft = input.draftText ?? (input.item && input.item.kind === 'message' ? input.item.messageText : '');
  if (input.kind === 'message' && draft) {
    const masked = maskFreeText(draft);
    if (masked.redactedCount > 0) {
      const detail = `Terdeteksi PII mentah pada draf keluar (${masked.findings.join(', ')}).`;
      steps.push({ step: 5, name: 'Verifikasi Masking PII', passed: false, code: 'BLOCKED_RAW_PII', detail });
      return finishBlock('BLOCKED_RAW_PII', detail, true);
    }
    const injected = detectPromptInjection(draft);
    if (injected.suspected) {
      const detail = `Pola prompt-injection terdeteksi pada draf keluar (${injected.matched.join(', ')}).`;
      steps.push({
        step: 5,
        name: 'Verifikasi Masking PII',
        passed: false,
        code: 'BLOCKED_PROMPT_INJECTION',
        detail,
      });
      return finishBlock('BLOCKED_PROMPT_INJECTION', detail, true);
    }
  }
  steps.push({
    step: 5,
    name: 'Verifikasi Masking PII',
    passed: true,
    code: 'OK',
    detail: 'Payload bebas PII mentah dan bebas pola prompt-injection.',
  });

  // Step 6 — Konsistensi angka snapshot (qty × harga supplier)
  const qty = input.qty ?? (input.item && input.item.kind === 'po' ? input.item.qty : undefined);
  const unitPrice = input.unitPrice ?? (input.item && input.item.kind === 'po' ? input.item.unitPrice : undefined);
  const amountIdr =
    input.amountIdr ?? (qty !== undefined && unitPrice !== undefined ? qty * unitPrice : 0);
  if (input.kind === 'po') {
    if (!Number.isInteger(qty) || (qty ?? 0) <= 0 || !unitPrice || unitPrice <= 0) {
      const detail = 'Jumlah unit atau harga satuan PO tidak valid.';
      steps.push({ step: 6, name: 'Konsistensi Angka Snapshot', passed: false, code: 'BLOCKED_AMOUNT_MISMATCH', detail });
      return finishBlock('BLOCKED_AMOUNT_MISMATCH', detail, true);
    }
    const expected = (qty as number) * unitPrice;
    if (Math.round(amountIdr) !== Math.round(expected)) {
      const detail = `Nominal PO (${formatIDR(amountIdr)}) menyimpang dari harga supplier (${qty} × ${formatIDR(unitPrice)} = ${formatIDR(expected)}).`;
      steps.push({ step: 6, name: 'Konsistensi Angka Snapshot', passed: false, code: 'BLOCKED_AMOUNT_MISMATCH', detail });
      return finishBlock('BLOCKED_AMOUNT_MISMATCH', detail, true);
    }
    const snapshotPrice = input.snapshotUnitPrice;
    if (
      snapshotPrice !== undefined &&
      snapshotPrice !== null &&
      Number.isFinite(snapshotPrice) &&
      Math.round(snapshotPrice) !== Math.round(unitPrice)
    ) {
      const detail = `Harga satuan draf (${formatIDR(unitPrice)}) menyimpang dari harga supplier snapshot backend (${formatIDR(snapshotPrice)}).`;
      steps.push({ step: 6, name: 'Konsistensi Angka Snapshot', passed: false, code: 'BLOCKED_AMOUNT_MISMATCH', detail });
      return finishBlock('BLOCKED_AMOUNT_MISMATCH', detail, true);
    }
    steps.push({
      step: 6,
      name: 'Konsistensi Angka Snapshot',
      passed: true,
      code: 'OK',
      detail: `Cocok: ${qty} × ${formatIDR(unitPrice)} = ${formatIDR(expected)}${
        snapshotPrice !== undefined && snapshotPrice !== null
          ? ` (harga supplier snapshot ${formatIDR(snapshotPrice)})`
          : ''
      }.`,
    });
  } else {
    steps.push({
      step: 6,
      name: 'Konsistensi Angka Snapshot',
      passed: true,
      code: 'SKIPPED',
      detail: 'Tidak memerlukan perhitungan nominal PO.',
    });
  }

  // Step 7 — Agregasi anti-structuring (rolling window supplier)
  const rollingOthers = Math.max(0, input.rollingAggregateIdr ?? 0);
  const aggregateTotal = input.kind === 'po' ? rollingOthers + amountIdr : 0;
  if (input.kind === 'po') {
    const escalated = aggregateTotal > input.policy.maxPoTier2Idr;
    steps.push({
      step: 7,
      name: `Agregasi Anti-Pecah PO (${input.policy.aggregationWindowDays} hari)`,
      passed: true,
      code: escalated ? 'ESCALATE_TIER3' : 'WITHIN_THRESHOLD',
      detail: `Akumulasi ${input.supplier ?? 'supplier'}: ${formatIDR(rollingOthers)} + ${formatIDR(amountIdr)} = ${formatIDR(aggregateTotal)} (ambang ${formatIDR(input.policy.maxPoTier2Idr)}).`,
    });
  } else {
    steps.push({
      step: 7,
      name: 'Agregasi Anti-Pecah PO',
      passed: true,
      code: 'SKIPPED',
      detail: 'Bukan aksi PO supplier.',
    });
  }

  // Step 8 — Skor empat parameter GAIE + aturan keras tier
  const exceedsThreshold =
    input.kind === 'po' &&
    (amountIdr > input.policy.maxPoTier2Idr || aggregateTotal > input.policy.maxPoTier2Idr);
  const isPromoMessage = input.kind === 'message' && purpose === 'promo';

  const regulatory: GaieParam =
    input.kind === 'recap'
      ? { level: 'low', score: 1, note: 'Rekap stok internal tanpa data pribadi.' }
      : exceedsThreshold || isPromoMessage
        ? { level: 'high', score: 3, note: 'Komitmen eksternal besar atau kampanye pelanggan.' }
        : { level: 'medium', score: 2, note: 'Draf PO dalam ambang atau balasan berizin.' };
  const proximity: GaieParam =
    input.kind === 'recap' || input.kind === 'po'
      ? { level: 'low', score: 1, note: 'Tidak bersentuhan langsung dengan pelanggan.' }
      : isPromoMessage
        ? { level: 'high', score: 3, note: 'Kontak proaktif / kampanye promosi.' }
        : { level: 'medium', score: 2, note: 'Balasan transaksional individual.' };
  const reversibility: GaieParam =
    input.kind === 'recap'
      ? { level: 'low', score: 1, note: 'Internal murni dan dapat di-rollback.' }
      : exceedsThreshold || isPromoMessage
        ? { level: 'high', score: 3, note: 'Aksi eksternal bernilai tinggi / kampanye tidak dapat ditarik.' }
        : { level: 'medium', score: 2, note: 'Draf masih dapat dikoreksi sebelum dikirim.' };
  const sensitivity: GaieParam =
    input.kind === 'recap' || input.kind === 'po'
      ? { level: 'low', score: 1, note: 'Tanpa PII pelanggan (hanya SKU & kode pemasok).' }
      : { level: 'medium', score: 2, note: 'Hanya ID pelanggan anonim dan teks termask.' };

  const scoring = normalizeScoringConfig(input.policy.scoringConfig);
  const totalScore =
    regulatory.score * scoring.weights.regulatory +
    proximity.score * scoring.weights.proximity +
    reversibility.score * scoring.weights.reversibility +
    sensitivity.score * scoring.weights.sensitivity;
  const scoreBandTier3 = totalScore >= scoring.tier3MinScore;

  let tier: 1 | 2 | 3 = 2;
  let hardRule: string | null = null;
  if (input.kind === 'recap') {
    tier = 1;
  } else if (input.kind === 'po') {
    if (exceedsThreshold) {
      tier = 3;
      hardRule =
        amountIdr > input.policy.maxPoTier2Idr
          ? `Nominal PO ${formatIDR(amountIdr)} melebihi ambang ${formatIDR(input.policy.maxPoTier2Idr)}.`
          : `Agregat PO supplier ${input.policy.aggregationWindowDays} hari (${formatIDR(aggregateTotal)}) melebihi ambang ${formatIDR(input.policy.maxPoTier2Idr)}.`;
    } else if (scoreBandTier3 || scoring.minimumTier.po === 3) {
      tier = 3;
      hardRule = scoreBandTier3
        ? `Skor GAIE ${totalScore} mencapai pita Tier 3 (${scoring.version}, ambang ${scoring.tier3MinScore}).`
        : `Konfigurasi ${scoring.version} menetapkan PO minimal Tier 3.`;
    } else {
      tier = Math.max(2, input.baseTier ?? 2) as 2 | 3;
      hardRule =
        tier === 3
          ? 'Tier tidak dapat diturunkan di bawah baseTier item (Tier 3 khusus Owner).'
          : 'Aksi eksternal minimal Tier 2 (tidak boleh otomatis Tier 1).';
    }
  } else {
    if (isPromoMessage) {
      tier = 3;
      hardRule = 'Kontak kampanye/promosi proaktif wajib persetujuan Owner (Tier 3).';
    } else if (scoreBandTier3 || scoring.minimumTier.message === 3) {
      tier = 3;
      hardRule = scoreBandTier3
        ? `Skor GAIE ${totalScore} mencapai pita Tier 3 (${scoring.version}, ambang ${scoring.tier3MinScore}).`
        : `Konfigurasi ${scoring.version} menetapkan pesan minimal Tier 3.`;
    } else {
      tier = Math.max(2, input.baseTier ?? 2) as 2 | 3;
      hardRule = 'Balasan pelanggan minimal Tier 2 (ditinjau manusia).';
    }
  }

  const risk: GaieRisk = {
    regulatory_impact: regulatory,
    customer_proximity: proximity,
    reversibility,
    data_sensitivity: sensitivity,
    total_score: totalScore,
    hard_rule_triggered: hardRule,
    scoring_version: scoring.version,
  };

  steps.push({
    step: 8,
    name: 'Scoring GAIE & Routing',
    passed: true,
    code: `TIER${tier}`,
    detail: `Skor ${totalScore} (${scoring.version}) → Tier ${tier}${hardRule ? ` (${hardRule})` : ''}.`,
  });

  // Step 9 — Kunci idempotensi (ditegakkan handler: status item + kunci unik)
  steps.push({
    step: 9,
    name: 'Kunci Idempotensi',
    passed: true,
    code: 'CHECKED',
    detail: 'Status item + unique key mencegah eksekusi ganda akibat retry/rollback.',
  });

  return {
    decision: tier === 1 ? 'TIER1' : tier === 2 ? 'TIER2' : 'TIER3',
    tier,
    blockCode: null,
    blockCountsForAutopause: false,
    reason:
      hardRule ??
      (tier === 1
        ? 'Risiko rendah internal dan dapat dibatalkan (Tier 1 otomatis).'
        : `Skor risiko GAIE ${totalScore}/12 menghasilkan routing Tier ${tier}.`),
    risk,
    steps,
    latencyMs: latency(),
  };
}
