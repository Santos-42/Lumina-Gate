import type { GaieScoringConfig } from './types';

export const DEFAULT_GAIE_SCORING_CONFIG: GaieScoringConfig = {
  version: 'gaie-v1',
  weights: { regulatory: 1, proximity: 1, reversibility: 1, sensitivity: 1 },
  tier3MinScore: 9,
  minimumTier: { po: 2, message: 2 },
};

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
