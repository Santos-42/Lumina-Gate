import type { ParsedRuleResult } from './types';

export interface ParseRuleOptions {
  manualThresholdIdr?: number | null;
  manualTtlHours?: number | null;
  defaultThresholdIdr?: number;
  defaultMinStock?: number;
  defaultTtlHours?: number;
  defaultRequirePromoConsent?: boolean;
}

function formatIdrInline(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return 'Rp' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseNaturalRule(
  text: string,
  options: ParseRuleOptions = {}
): ParsedRuleResult {
  const clean = String(text ?? '');
  const defaultThreshold = options.defaultThresholdIdr ?? 5000000;
  const defaultMinStock = options.defaultMinStock ?? 10;
  const defaultTtl = options.defaultTtlHours ?? 24;
  const defaultRequireConsent = options.defaultRequirePromoConsent ?? true;

  // Parse nominal Rupiah (mis. "Rp5.000.000", "Rp 3,5 juta", "4 jt")
  let parsedRupiah: number | null = null;
  const jtMatch = clean.match(/(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(?:juta|jt)\b/i);
  const rpMatch = clean.match(/rp\.?\s*([\d.]+)(?:,\d+)?/i);
  if (jtMatch?.[1]) {
    parsedRupiah = Math.round(parseFloat(jtMatch[1].replace(',', '.')) * 1000000);
  } else if (rpMatch?.[1]) {
    const parsed = parseInt(rpMatch[1].replace(/\./g, ''), 10);
    if (Number.isFinite(parsed)) {
      parsedRupiah = parsed;
    }
  }

  // Parse ambang stok minimum (mis. "di bawah 10 unit", "< 15 sak")
  let parsedStock: number | null = null;
  const stockMatch = clean.match(
    /(?:bawah|<|kurang\s+dari)\s*(\d+)\s*(?:unit|sak|karton|pcs|stok)?/i
  );
  if (stockMatch?.[1]) {
    const parsed = parseInt(stockMatch[1], 10);
    if (Number.isFinite(parsed)) {
      parsedStock = parsed;
    }
  }

  // Parse TTL dalam jam
  let parsedTtl = options.manualTtlHours ?? defaultTtl;
  const ttlMatch = clean.match(/(\d+)\s*jam/i);
  if (ttlMatch?.[1] && (options.manualTtlHours === undefined || options.manualTtlHours === null)) {
    const parsed = parseInt(ttlMatch[1], 10);
    if (Number.isFinite(parsed)) {
      parsedTtl = parsed;
    }
  }

  // BUG-01 fix: tanpa `forbidPromo || true`, evaluasi direktif secara akurat
  const disableConsentRegex =
    /(?:nonaktifkan|matikan|abaikan|tanpa\s+cek|bebaskan)\s+(?:izin\s+promosi|consent|persetujuan\s+promosi)/i;
  const requireConsentRegex =
    /(?:dilarang\s+menghubungi|tanpa\s+izin|wajib\s+izin|harus\s+ada\s+izin|consent\s+aktif|opt-out)/i;

  const explicitlyDisabled = disableConsentRegex.test(clean);
  const explicitlyRequired = requireConsentRegex.test(clean);

  let explicitPromoConsentDirective: 'require' | 'disable' | 'unspecified' = 'unspecified';
  let requirePromoConsent = defaultRequireConsent;

  const conflicts: string[] = [];
  const warnings: string[] = [];

  if (explicitlyDisabled && explicitlyRequired) {
    explicitPromoConsentDirective = 'require';
    requirePromoConsent = true;
    conflicts.push(
      'Teks aturan memuat perintah kontradiktif terkait izin promosi (mewajibkan sekaligus menonaktifkan). Perjelas salah satu.'
    );
  } else if (explicitlyDisabled) {
    explicitPromoConsentDirective = 'disable';
    requirePromoConsent = false;
    warnings.push(
      'Peringatan UU PDP: menonaktifkan cek izin promosi berisiko melanggar ketentuan persetujuan eksplisit.'
    );
  } else if (explicitlyRequired) {
    explicitPromoConsentDirective = 'require';
    requirePromoConsent = true;
  }

  const hasManualThreshold =
    options.manualThresholdIdr !== undefined && options.manualThresholdIdr !== null;
  const threshold = hasManualThreshold
    ? Number(options.manualThresholdIdr)
    : parsedRupiah !== null
      ? parsedRupiah
      : defaultThreshold;

  const minStock = parsedStock !== null ? parsedStock : defaultMinStock;

  if (parsedRupiah !== null && hasManualThreshold && parsedRupiah !== threshold) {
    conflicts.push(
      `Nominal di teks (${formatIdrInline(parsedRupiah)}) berbeda dengan kolom Ambang Tier 3 (${formatIdrInline(threshold)}).`
    );
  }
  if (!Number.isFinite(threshold) || threshold <= 0) {
    conflicts.push('Ambang Tier 3 harus berupa nominal Rupiah lebih dari Rp0.');
  }
  if (!Number.isFinite(minStock) || minStock < 1) {
    conflicts.push('Ambang stok minimum harus minimal 1 unit.');
  }
  if (!Number.isFinite(parsedTtl) || parsedTtl < 1 || parsedTtl > 168) {
    conflicts.push('Batas waktu TTL Tier 3 harus antara 1 hingga 168 jam.');
  }

  return {
    parsedRupiah,
    parsedStock,
    minStockTrigger: minStock,
    maxPoTier2Idr: threshold,
    tier3TtlHours: parsedTtl,
    requirePromoConsent,
    explicitPromoConsentDirective,
    conflicts,
    warnings,
    hasNumericMatch: parsedRupiah === null || parsedRupiah === threshold,
  };
}
