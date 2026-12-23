const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export function toWibIso(date: Date = new Date()): string {
  return new Date(date.getTime() + WIB_OFFSET_MS)
    .toISOString()
    .replace(/\.\d{3}Z$/, '+07:00');
}

export function nowWibIso(): string {
  return toWibIso(new Date());
}

export function addHoursWibIso(baseIso: string, hours: number): string {
  const baseMs = Date.parse(baseIso);
  return toWibIso(new Date(baseMs + hours * 60 * 60 * 1000));
}

export function addDaysWibIso(baseIso: string, days: number): string {
  return addHoursWibIso(baseIso, days * 24);
}

export function wibDayBucket(baseIso: string = nowWibIso()): string {
  return baseIso.slice(0, 10);
}

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  return 'Rp' + new Intl.NumberFormat('id-ID').format(rounded);
}

export function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}