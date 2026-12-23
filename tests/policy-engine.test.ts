import { describe, expect, it } from 'vitest';
import { parseNaturalRule } from '../shared/policy-engine/parser';
import {
  computeHamiltonPercentages,
  computeRenewalExpiryDate,
  formatJakartaDate,
  formatWibTime,
  getEffectiveTier,
  resolveEditAttribution,
  validateTier2QtyUpdate,
} from '../shared/policy-engine/router';

describe('Policy Engine Parser (BUG-01)', () => {
  it('menghormati penonaktifan izin promosi secara eksplisit tanpa || true', () => {
    const result = parseNaturalRule(
      'Pantau stok di bawah 10 unit maksimal Rp5.000.000; nonaktifkan izin promosi untuk kampanye uji.'
    );
    expect(result.requirePromoConsent).toBe(false);
    expect(result.explicitPromoConsentDirective).toBe('disable');
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.conflicts).toHaveLength(0);
  });

  it('mendeteksi konflik kontradiktif saat teks mewajibkan sekaligus menonaktifkan consent', () => {
    const result = parseNaturalRule(
      'Wajib izin promosi aktif namun nonaktifkan consent saat akhir pekan.'
    );
    expect(result.conflicts.length).toBeGreaterThan(0);
  });

  it('mendeteksi konflik nominal teks dengan ambang manual', () => {
    const result = parseNaturalRule('Order ulang maksimal Rp4 juta bila stok < 8 unit.', {
      manualThresholdIdr: 5000000,
    });
    expect(result.parsedRupiah).toBe(4000000);
    expect(result.parsedStock).toBe(8);
    expect(result.conflicts.length).toBe(1);
  });
});

describe('Router, Timezone & Atribusi (BUG-02..BUG-06)', () => {
  it('memformat waktu tepat dalam zona Asia/Jakarta tanpa bergantung timezone mesin', () => {
    const sample = new Date('2025-06-15T07:30:00.000Z'); // 14:30 WIB
    expect(formatWibTime(sample)).toBe('14:30 WIB');
    expect(formatJakartaDate(sample)).toContain('2025');
  });

  it('menghitung tanggal pembaruan izin secara dinamis +1 tahun', () => {
    const base = new Date('2028-02-10T00:00:00.000Z');
    const expiry = computeRenewalExpiryDate(base);
    expect(expiry.getUTCFullYear()).toBe(2029);
  });

  it('menghasilkan atribusi edit Tier 2 mengikuti role aktual (BUG-03)', () => {
    expect(resolveEditAttribution('Owner', 2, true)).toEqual({
      label: 'AI + Edit Owner',
      attrCode: 'owner',
    });
    expect(resolveEditAttribution('Staf', 2, true)).toEqual({
      label: 'AI + Edit Staf',
      attrCode: 'staff',
    });
    expect(resolveEditAttribution('Owner', 3, true)).toEqual({
      label: 'Owner + Edit',
      attrCode: 'owner',
    });
  });

  it('memvalidasi status pending, freeze, bilangan bulat, dan batas maksimum qty (BUG-05)', () => {
    expect(validateTier2QtyUpdate({ kind: 'po', status: 'pending' }, 90, false).ok).toBe(true);
    expect(validateTier2QtyUpdate({ kind: 'po', status: 'approved' }, 90, false).ok).toBe(false);
    expect(validateTier2QtyUpdate({ kind: 'po', status: 'pending' }, 90, true).ok).toBe(false);
    expect(validateTier2QtyUpdate({ kind: 'po', status: 'pending' }, 0, false).ok).toBe(false);
    expect(validateTier2QtyUpdate({ kind: 'po', status: 'pending' }, 501, false).ok).toBe(false);
    expect(validateTier2QtyUpdate({ kind: 'po', status: 'pending' }, 12.5, false).ok).toBe(false);
  });

  it('menaikkan Tier 2 ke Tier 3 bila agregasi 7 hari melewati ambang', () => {
    const tier = getEffectiveTier(
      { kind: 'po', baseTier: 2, qty: 90, unitPrice: 57500, prior7DaySupplierIdr: 0 },
      5000000
    );
    expect(tier).toBe(3); // 90 * 57500 = 5.175.000 > 5.000.000
  });

  it('membulatkan persentase Observabilitas tepat 100% dengan metode Hamilton (BUG-06)', () => {
    const sets = [
      [1, 1, 1],
      [97, 30, 9, 6],
      [101, 31, 9, 7],
      [2, 3, 5, 7],
    ];
    for (const s of sets) {
      const pct = computeHamiltonPercentages(s);
      const total = pct.reduce((acc, v) => acc + v, 0);
      expect(total).toBe(100);
    }
    expect(computeHamiltonPercentages([0, 0, 0, 0])).toEqual([0, 0, 0, 0]);
  });
});
