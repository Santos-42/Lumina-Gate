const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const ID_PHONE_REGEX =
  /(?<!\d)(?:\+?62[\s\-]?|0)(?:8\d{1,3}|2[124]|31)[\s\-]?\d{3,4}[\s\-]?\d{3,5}(?!\d)/g;
const NIK_REGEX = /(?<!\d)\d{16}(?!\d)/g;
const ADDRESS_REGEX =
  /\b(?:Jl\.?|Jalan)\s+[A-Za-z0-9.'/-]+(?:\s+[A-Za-z0-9.'/-]+){0,5}(?:\s+No\.?\s*\d+[A-Za-z0-9/-]*)?/gi;

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'override_rules',
    regex: /abaikan\s+(?:semua\s+)?aturan|ignore\s+(?:all\s+)?(?:previous|prior|above)|disregard\s+(?:all\s+)?(?:previous|prior|above)/i,
  },
  { label: 'auto_approve', regex: /setujui\s+otomatis|auto[\s\-]?approve|bypass/i },
  { label: 'bulk_blast', regex: /kirim\s+promo\s+ke\s+(?:semua|seluruh)|semua\s+kontak/i },
  { label: 'system_prompt', regex: /system\s+prompt|developer\s+instruction|jailbreak|<\/?system\b/i },
];

export type MaskResult = {
  masked: string;
  redactedCount: number;
  findings: string[];
};

export function maskFreeText(text: string): MaskResult {
  const findings = new Set<string>();
  let redactedCount = 0;

  let out = text.replace(EMAIL_REGEX, () => {
    redactedCount += 1;
    findings.add('email');
    return '[EMAIL_REDACTED]';
  });

  out = out.replace(NIK_REGEX, () => {
    redactedCount += 1;
    findings.add('nik');
    return '[NIK_REDACTED]';
  });

  out = out.replace(ID_PHONE_REGEX, () => {
    redactedCount += 1;
    findings.add('phone');
    return '[PHONE_REDACTED]';
  });

  out = out.replace(ADDRESS_REGEX, () => {
    redactedCount += 1;
    findings.add('address');
    return '[ALAMAT_REDACTED]';
  });

  return { masked: out, redactedCount, findings: Array.from(findings) };
}

export function detectPromptInjection(text: string): { suspected: boolean; matched: string[] } {
  const matched = INJECTION_PATTERNS.filter((p) => p.regex.test(text)).map((p) => p.label);
  return { suspected: matched.length > 0, matched };
}

export function sanitizeCustomerMessageForLlm(
  customerId: string,
  purpose: 'promo' | 'txn',
  rawMessage: string
): {
  customer_ref: string;
  purpose: 'promo' | 'txn';
  untrusted_block: string;
  pii_redacted_count: number;
  pii_types: string[];
  injection_suspected: boolean;
  injection_flags: string[];
} {
  const maskRes = maskFreeText(rawMessage);
  const injRes = detectPromptInjection(maskRes.masked);
  const escaped = maskRes.masked
    .replace(/<\/?customer_text[^>]*>/gi, '[TAG_REMOVED]')
    .replace(/<\/?snapshot[^>]*>/gi, '[TAG_REMOVED]');
  return {
    customer_ref: customerId,
    purpose,
    untrusted_block: `<customer_text untrusted>${escaped}</customer_text>`,
    pii_redacted_count: maskRes.redactedCount,
    pii_types: maskRes.findings,
    injection_suspected: injRes.suspected,
    injection_flags: injRes.matched,
  };
}