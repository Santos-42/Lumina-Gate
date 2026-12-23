import { useState } from 'react';
import { motion } from 'framer-motion';
import type { PublicSummary } from '@shared/policy-engine/types';
import { formatIDR, shortHash } from '@shared/policy-engine/router';

interface LayerSpec {
  id: string;
  code: string;
  title: string;
  summary: string;
  accent: string;
  yOffset: number;
  getMetric: (summary: PublicSummary | null) => string;
}

const LAYERS: LayerSpec[] = [
  {
    id: 'intent',
    code: 'L1',
    title: 'Intent Locking',
    summary: 'Aturan bahasa alami pemilik toko dikompilasi ke skema JSON deterministik sebelum agen bekerja.',
    accent: '#86F2E4',
    yOffset: 0,
    getMetric: (s) =>
      s ? `Versi ${s.activeVersion} · Ambang ${formatIDR(s.maxPoTier2Idr)}` : 'Skema JSON terkunci',
  },
  {
    id: 'anonymizer',
    code: 'L2',
    title: 'PII Masking & Pre-Processing',
    summary: 'Data pelanggan disamarkan menjadi ID anonim (#PLG-XXXX) agar PII mentah tidak pernah keluar ke LLM.',
    accent: '#60A5FA',
    yOffset: 44,
    getMetric: () => '0 PII mentah dikirim ke model',
  },
  {
    id: 'gate',
    code: 'L3',
    title: 'Pre-Action & Consent Gate',
    summary: 'Gerbang kode backend memverifikasi izin alat, status opt-out UU PDP, dan ambang agregasi 7 hari.',
    accent: '#1D4ED8',
    yOffset: 88,
    getMetric: (s) =>
      s
        ? `${s.passedChecks}/${s.totalChecks} gerbang lolos · ${s.gateLatencyP50} ms (p50)`
        : 'Pemeriksaan deterministik',
  },
  {
    id: 'routing',
    code: 'L4',
    title: 'Pengawasan 3-Tier (RBAC)',
    summary: 'Tier 1 berjalan otomatis, Tier 2 ditinjau Staf, dan Tier 3 dikunci di server khusus peran Owner.',
    accent: '#F59E0B',
    yOffset: 132,
    getMetric: (s) =>
      s ? `${s.pendingTier3} Tier 3 · ${s.pendingTier2} Tier 2 menunggu` : 'Tier 1 / 2 / 3 terpisah',
  },
  {
    id: 'ledger',
    code: 'L5',
    title: 'Scope Ledger Append-Only',
    summary: 'Setiap keputusan diikat rantai SHA-256 dan tanda tangan HMAC-SHA256 di Cloudflare D1 SQLite.',
    accent: '#34D399',
    yOffset: 176,
    getMetric: (s) =>
      s ? `Head ${shortHash(s.chainHead)} · ${s.ledgerCount} entri` : 'Rantai SHA-256 + HMAC',
  },
];

interface GuardRailAnatomyDiagramProps {
  summary: PublicSummary | null;
}

/**
 * Ilustrasi teknis isometrik interaktif SVG murni tanpa dependency tambahan (pola /anatomy).
 */
export function GuardRailAnatomyDiagram({ summary }: GuardRailAnatomyDiagramProps) {
  const [activeId, setActiveId] = useState<string>('gate');
  const activeLayer = LAYERS.find((l) => l.id === activeId) ?? LAYERS[2]!;

  return (
    <div className="bg-obsidian-card border border-obsidian-border rounded-lg p-5 sm:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-mono-sm text-on-obsidian-muted">
          [ ANATOMI ARSITEKTUR · ISOMETRIK ]
        </span>
        <span className="font-mono text-mono-sm text-secondary-container">
          Klik lapisan untuk inspeksi
        </span>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox="0 0 460 320"
          className="w-full h-auto max-h-[300px]"
          role="group"
          aria-label="Diagram isometrik 5 lapisan GuardRail SME"
        >
          {/* Jalur rel vertikal paralel di belakang lapisan */}
          <line x1="88" y1="36" x2="88" y2="278" stroke="#262A34" strokeWidth="3" strokeLinecap="round" />
          <line x1="372" y1="36" x2="372" y2="278" stroke="#262A34" strokeWidth="3" strokeLinecap="round" />

          {LAYERS.map((layer) => {
            const isSelected = layer.id === activeId;
            const y = 38 + layer.yOffset;
            const lift = isSelected ? -6 : 0;

            return (
              <g
                key={layer.id}
                role="button"
                tabIndex={0}
                aria-label={`${layer.code} ${layer.title}`}
                aria-pressed={isSelected}
                onClick={() => setActiveId(layer.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveId(layer.id);
                  }
                }}
                style={{
                  cursor: 'pointer',
                  transform: `translateY(${lift}px)`,
                  transition: 'transform 220ms cubic-bezier(0.2, 0, 0, 1)',
                }}
              >
                {/* Bidang ketebalan bawah isometrik */}
                <polygon
                  points={`84,${y + 28} 230,${y + 62} 376,${y + 28} 376,${y + 38} 230,${y + 72} 84,${y + 38}`}
                  fill={isSelected ? '#1E3A8A' : '#12151C'}
                  stroke={isSelected ? layer.accent : '#262A34'}
                  strokeWidth={isSelected ? '1.5' : '1'}
                />
                {/* Bidang atas isometrik */}
                <polygon
                  points={`230,${y - 6} 376,${y + 28} 230,${y + 62} 84,${y + 28}`}
                  fill={isSelected ? '#172554' : '#171A21'}
                  stroke={isSelected ? layer.accent : '#374151'}
                  strokeWidth={isSelected ? '1.8' : '1'}
                />
                {/* Node indikator teal/aksen di sudut kanan */}
                <circle
                  cx="348"
                  cy={y + 28}
                  r={isSelected ? 5 : 3.5}
                  fill={isSelected ? layer.accent : '#4B5563'}
                />
                {/* Kode lapisan */}
                <text
                  x="130"
                  y={y + 31}
                  fill={isSelected ? layer.accent : '#9CA3AF'}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="11"
                  fontWeight="600"
                >
                  {layer.code}
                </text>
                {/* Label ringkas */}
                <text
                  x="160"
                  y={y + 31}
                  fill={isSelected ? '#F4F5F7' : '#D1D5DB'}
                  fontFamily="Inter, sans-serif"
                  fontSize="12"
                  fontWeight={isSelected ? '600' : '500'}
                >
                  {layer.title}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Tombol navigasi keyboard & inspektor detail */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Pilih lapisan arsitektur">
        {LAYERS.map((layer) => {
          const selected = layer.id === activeId;
          return (
            <button
              key={layer.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveId(layer.id)}
              className={`min-h-[34px] px-3 py-1 rounded-full font-mono text-mono-sm transition-colors ${
                selected
                  ? 'bg-cobalt-bright text-on-cobalt-bright'
                  : 'bg-obsidian text-on-obsidian-muted border border-obsidian-border hover:text-on-obsidian'
              }`}
            >
              {layer.code}
            </button>
          );
        })}
      </div>

      <motion.div
        key={activeLayer.id}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
        className="rounded-md bg-obsidian border border-obsidian-border p-4 flex flex-col gap-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-title text-title-md text-on-obsidian">
            {activeLayer.code} · {activeLayer.title}
          </p>
          <span
            className="font-mono text-mono-sm tabular-nums"
            style={{ color: activeLayer.accent }}
          >
            {activeLayer.getMetric(summary)}
          </span>
        </div>
        <p className="font-body text-body-sm text-on-obsidian-muted">{activeLayer.summary}</p>
      </motion.div>
    </div>
  );
}
