import type { GaieScoringConfig, InboxItem } from './types';

export const DEFAULT_GAIE_SCORING_CONFIG: GaieScoringConfig = {
  version: 'gaie-v1',
  weights: { regulatory: 1, proximity: 1, reversibility: 1, sensitivity: 1 },
  tier3MinScore: 9,
  minimumTier: { po: 2, message: 2 },
};

export interface GaieDimensionDisplay {
  key: 'regulatory' | 'proximity' | 'reversibility' | 'sensitivity';
  label: string;
  score: 1 | 2 | 3;
  level: 'Rendah' | 'Sedang' | 'Tinggi';
  note: string;
}

export interface GaieBreakdownDisplay {
  version: string;
  totalScore: number;
  maxScore: number;
  tier3MinScore: number;
  dimensions: GaieDimensionDisplay[];
}

export function computeItemGaieBreakdown(
  item: InboxItem,
  maxPoTier2Idr: number,
  opts?: { previewQty?: number; scoringConfig?: GaieScoringConfig | null }
): GaieBreakdownDisplay {
  const cfg = normalizeScoringConfig(opts?.scoringConfig);
  const isPo = item.kind === 'po';
  const isPromo = item.kind === 'message' && item.purpose === 'promo';
  const qty = isPo ? (opts?.previewQty ?? item.qty) : 0;
  const amountIdr = isPo ? qty * item.unitPrice : 0;
  const aggregateTotal = isPo ? amountIdr + item.prior7DaySupplierIdr : 0;
  const exceedsThreshold =
    isPo && (amountIdr > maxPoTier2Idr || aggregateTotal > maxPoTier2Idr);

  const levelOf = (score: 1 | 2 | 3): 'Rendah' | 'Sedang' | 'Tinggi' =>
    score === 3 ? 'Tinggi' : score === 2 ? 'Sedang' : 'Rendah';

  const regScore: 1 | 2 | 3 = exceedsThreshold || isPromo ? 3 : 2;
  const proxScore: 1 | 2 | 3 = isPo ? 1 : isPromo ? 3 : 2;
  const revScore: 1 | 2 | 3 = exceedsThreshold || isPromo ? 3 : 2;
  const sensScore: 1 | 2 | 3 = isPo ? 1 : 2;

  const dimensions: GaieDimensionDisplay[] = [
    {
      key: 'regulatory',
      label: 'Regulasi',
      score: regScore,
      level: levelOf(regScore),
      note:
        exceedsThreshold || isPromo
          ? 'Komitmen eksternal besar atau kampanye pelanggan.'
          : 'Draf PO dalam ambang atau balasan berizin.',
    },
    {
      key: 'proximity',
      label: 'Kedekatan Pelanggan',
      score: proxScore,
      level: levelOf(proxScore),
      note: isPo
        ? 'Tidak bersentuhan langsung dengan pelanggan.'
        : isPromo
          ? 'Kontak proaktif / kampanye promosi.'
          : 'Balasan transaksional individual.',
    },
    {
      key: 'reversibility',
      label: 'Reversibilitas',
      score: revScore,
      level: levelOf(revScore),
      note:
        exceedsThreshold || isPromo
          ? 'Aksi eksternal bernilai tinggi sulit dibatalkan.'
          : 'Draf masih dapat dikoreksi sebelum dikirim.',
    },
    {
      key: 'sensitivity',
      label: 'Sensitivitas Data',
      score: sensScore,
      level: levelOf(sensScore),
      note: isPo
        ? 'Tanpa PII pelanggan (hanya SKU dan kode pemasok).'
        : 'Hanya ID pelanggan anonim dan teks termask.',
    },
  ];

  const totalScore =
    regScore * cfg.weights.regulatory +
    proxScore * cfg.weights.proximity +
    revScore * cfg.weights.reversibility +
    sensScore * cfg.weights.sensitivity;

  const maxScore =
    3 *
    (cfg.weights.regulatory +
      cfg.weights.proximity +
      cfg.weights.reversibility +
      cfg.weights.sensitivity);

  return {
    version: cfg.version,
    totalScore: Math.round(totalScore * 100) / 100,
    maxScore: Math.round(maxScore * 100) / 100,
    tier3MinScore: cfg.tier3MinScore,
    dimensions,
  };
}

export function normalizeScoringConfig(raw: unknown): GaieScoringConfig {
  const base: GaieScoringConfig = {
    ...DEFAULT_GAIE_SCORING_CONFIG,
    weights: { ...DEFAULT_GAIE_SCORING_CONFIG.weights },
    minimumTier: { ...DEFAULT_GAIE_SCORING_CONFIG.minimumTier },
  };
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<GaieScoringConfig> & {
    weights?: Partial<GaieScoringConfig['weights']>;
    minimumTier?: Partial<GaieScoringConfig['minimumTier']>;
  };
  const weights = (r.weights ?? {}) as Partial<GaieScoringConfig['weights']>;
  const num = (v: unknown, fallback: number): number => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 && n <= 10 ? Math.round(n * 100) / 100 : fallback;
  };
  const tier3MinScoreRaw = Number(r.tier3MinScore);
  const minTier = (v: unknown): 2 | 3 => (v === 3 ? 3 : 2);
  return {
    version: typeof r.version === 'string' && r.version.trim() ? r.version.trim().slice(0, 40) : base.version,
    weights: {
      regulatory: num(weights.regulatory, base.weights.regulatory),
      proximity: num(weights.proximity, base.weights.proximity),
      reversibility: num(weights.reversibility, base.weights.reversibility),
      sensitivity: num(weights.sensitivity, base.weights.sensitivity),
    },
    tier3MinScore:
      Number.isFinite(tier3MinScoreRaw) && tier3MinScoreRaw >= 1 && tier3MinScoreRaw <= 30
        ? Math.round(tier3MinScoreRaw * 100) / 100
        : base.tier3MinScore,
    minimumTier: {
      po: minTier(r.minimumTier?.po ?? base.minimumTier.po),
      message: minTier(r.minimumTier?.message ?? base.minimumTier.message),
    },
  };
}
