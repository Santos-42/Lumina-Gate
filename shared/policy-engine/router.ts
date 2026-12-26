import type { InboxItem, UserRole } from './types';

export const JAKARTA_TIMEZONE = 'Asia/Jakarta';

export function formatIDR(num: number): string {
  const n = Math.round(Number(num) || 0);
  const abs = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return n < 0 ? `-Rp${abs}` : `Rp${abs}`;
}

export function formatNum(num: number): string {
  return (Number(num) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function shortHash(hash: string): string {
  if (!hash || hash.length < 12) return hash || '-';
  return `${hash.slice(0, 6)}...${hash.slice(-4)}`;
}

// BUG-02 & BUG-04 fix: seluruh format waktu menggunakan Intl.DateTimeFormat zona Asia/Jakarta
export function formatWibTime(input: Date | string = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hh}:${mm} WIB`;
}

export function formatJakartaDate(input: Date | string = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatJakartaIsoDate(input: Date | string = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatJakartaDateTime(input: Date | string = new Date()): string {
  return `${formatJakartaDate(input)}, ${formatWibTime(input)}`;
}

export function formatJakartaShortTimestamp(input: Date | string = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TIMEZONE,
    day: 'numeric',
    month: 'short',
  }).format(date);
  const timePart = formatWibTime(date).replace(' WIB', '');
  return `${datePart}, ${timePart}`;
}

export function computeRenewalExpiryDate(baseDate: Date = new Date()): Date {
  const next = new Date(baseDate.getTime());
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
}

export function getEffectiveTier(
  item: Pick<InboxItem, 'kind' | 'baseTier'> & {
    qty?: number;
    unitPrice?: number;
    prior7DaySupplierIdr?: number;
  },
  maxPoTier2Idr: number
): 2 | 3 {
  if (item.kind !== 'po') {
    return item.baseTier;
  }
  const qty = Number(item.qty) || 0;
  const unitPrice = Number(item.unitPrice) || 0;
  const prior = Number(item.prior7DaySupplierIdr) || 0;
  const aggregated = qty * unitPrice + prior;
  const computed: 2 | 3 = aggregated > maxPoTier2Idr ? 3 : 2;
  return Math.max(item.baseTier, computed) as 2 | 3;
}

export interface QtyValidationResult {
  ok: boolean;
  qty?: number;
  error?: string;
}

// BUG-05 fix: validasi status pending, freeze state, bilangan bulat positif, dan batas maksimum
export function validateTier2QtyUpdate(
  item: { kind: string; status: string },
  rawQty: unknown,
  isFrozen: boolean,
  maxQty = 500
): QtyValidationResult {
  if (isFrozen) {
    return {
      ok: false,
      error: 'Sistem sedang dibekukan. Perubahan jumlah unit ditolak sementara.',
    };
  }
  if (item.kind !== 'po') {
    return { ok: false, error: 'Item ini bukan draf Purchase Order.' };
  }
  if (item.status !== 'pending') {
    return {
      ok: false,
      error: 'Jumlah unit hanya dapat diubah selama item masih berstatus menunggu tinjauan.',
    };
  }
  const num = typeof rawQty === 'number' ? rawQty : Number(String(rawQty ?? '').trim());
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return { ok: false, error: 'Jumlah unit harus berupa bilangan bulat yang valid.' };
  }
  if (num < 1) {
    return { ok: false, error: 'Jumlah unit minimal adalah 1.' };
  }
  if (num > maxQty) {
    return { ok: false, error: `Jumlah unit melebihi batas maksimum ${maxQty} per draf PO.` };
  }
  return { ok: true, qty: num };
}

// BUG-03 fix: atribusi edit Tier 2 mengikuti peran aktual (Owner vs Staf)
export function resolveEditAttribution(
  role: UserRole,
  effectiveTier: 2 | 3,
  isEdited: boolean
): { label: string; attrCode: 'owner' | 'staff' } {
  if (effectiveTier === 3) {
    return {
      label: isEdited ? 'Owner + Edit' : 'Owner',
      attrCode: 'owner',
    };
  }
  if (isEdited) {
    return {
      label: role === 'Owner' ? 'AI + Edit Owner' : 'AI + Edit Staf',
      attrCode: role === 'Owner' ? 'owner' : 'staff',
    };
  }
  return {
    label: role,
    attrCode: role === 'Owner' ? 'owner' : 'staff',
  };
}

// BUG-06 fix: pembulatan Hamilton (Largest Remainder) agar total tepat 100%
export function computeHamiltonPercentages(counts: number[]): number[] {
  const safe = counts.map((c) => Math.max(0, Number(c) || 0));
  const total = safe.reduce((acc, v) => acc + v, 0);
  if (total === 0) {
    return safe.map(() => 0);
  }
  const exact = safe.map((c) => (c / total) * 100);
  const floored = exact.map((v) => Math.floor(v));
  const remainderToDistribute = 100 - floored.reduce((acc, v) => acc + v, 0);

  const ranked = exact
    .map((v, index) => ({ index, frac: v - (floored[index] ?? 0) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);

  for (let i = 0; i < remainderToDistribute; i++) {
    const slot = ranked[i];
    if (slot) {
      floored[slot.index] = (floored[slot.index] ?? 0) + 1;
    }
  }
  return floored;
}

export const SAFE_INTERNAL_PATHS = new Set<string>([
  '/',
  '/intent-studio',
  '/inbox',
  '/observabilitas',
  '/ledger',
  '/consent',
]);

/**
 * Validasi parameter `next` terhadap Open Redirect (CWE-601).
 * Hanya menerima path internal SPA pada allowlist tanpa karakter kontrol,
 * backslash, skema URL, authority `@`, atau traversal `..`.
 */
export function resolveSafeNextPath(search: string, fallback: string): string {
  const raw = new URLSearchParams(search).get('next')?.trim() ?? '';
  if (!raw) return fallback;
  if (/[\u0000-\u001F\u007F]/.test(raw)) return fallback;
  if (raw.includes('\\')) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;
  if (/^\/+@/.test(raw)) return fallback;
  if (/^\/+[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) return fallback;
  if (/%2f|%5c|%00|%0a|%0d/i.test(raw)) return fallback;
  if (raw.includes('..')) return fallback;

  try {
    const parsed = new URL(raw, 'https://lumina.internal');
    if (parsed.origin !== 'https://lumina.internal') return fallback;
    if (parsed.username !== '' || parsed.password !== '') return fallback;
    if (!SAFE_INTERNAL_PATHS.has(parsed.pathname)) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
