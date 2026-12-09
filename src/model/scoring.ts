/**
 * Notas 0–100 por métrica, por bloco e total.
 */
import { BLOCKS, CYCLE, METRICS, SCORE_BANDS, STRUCTURE, type BlockId, type MetricDef } from './config';
import type { WeeklyRow } from './indicators';
import { t } from '../i18n';
import { linScore, weightedMean } from './series';

export interface MetricScore {
  key: string;
  label: string;
  block: BlockId;
  value: number | null;
  score: number | null;
  weight: number;
  unit?: string;
  help: string;
}

export interface ScoreResult {
  metrics: MetricScore[];
  blocks: Record<BlockId, number | null>;
  total: number | null;
}

/** Nota da estrutura detectada (ver detectStructure) */
export function structureScore(row: WeeklyRow): number | null {
  switch (row.structure) {
    case 'spring':
      return 90; // perfurou o suporte e voltou: padrão clássico de fim de acumulação
    case 'rompimento':
      return 80; // sign of strength: saiu do range por cima
    case 'abaixo-do-range':
      return 45; // markdown ou spring ainda em formação: indefinido, levemente negativo
    case 'dentro-do-range': {
      if (row.rangeLow == null || row.rangeHigh == null) return null;
      const pos = (row.price - row.rangeLow) / Math.max(1e-9, row.rangeHigh - row.rangeLow);
      return 75 - 30 * Math.max(0, Math.min(1, pos)); // parte baixa do range = melhor relação risco/retorno
    }
    default:
      return null;
  }
}

/** Nota do ciclo: tempo desde a máxima (janela típica de fundo) + tamanho da queda */
export function cycleScores(row: WeeklyRow): { months: number; drawdown: number | null } {
  const m = row.monthsSinceAth;
  const [a, b] = CYCLE.bottomWindowMonths;
  let months: number;
  if (m <= a) months = (100 * m) / a;
  else if (m <= b) months = 100;
  else if (m <= 30) months = 100 - (50 * (m - b)) / (30 - b);
  else months = 50;
  return { months, drawdown: linScore(row.drawdown, CYCLE.drawdownFull, CYCLE.drawdownZero) };
}

/** Configuração do score: permite recalibrar limites e pesos (usado na validação fora da amostra) */
export interface ScoringConfig {
  metrics: MetricDef[];
  blockWeights: Record<BlockId, number>;
}
export const DEFAULT_SCORING: ScoringConfig = {
  metrics: METRICS,
  blockWeights: Object.fromEntries(BLOCKS.map((b) => [b.id, b.weight])) as Record<BlockId, number>,
};

export function scoreRow(row: WeeklyRow, cfg: ScoringConfig = DEFAULT_SCORING): ScoreResult {
  const values = row as unknown as Record<string, number | null>;
  const metrics: MetricScore[] = cfg.metrics.map((m) => {
    const v = values[m.key] ?? null;
    return {
      key: m.key,
      label: m.label,
      block: m.block,
      value: v,
      score: linScore(v, m.x100 as number, m.x0 as number),
      weight: m.weight,
      unit: m.unit,
      help: m.help,
    };
  });

  // métricas por regra
  metrics.push({
    key: 'structure',
    label: t('Estrutura (range Wyckoff)', 'Structure (Wyckoff range)'),
    block: 'estrutura',
    value: null,
    score: structureScore(row),
    weight: STRUCTURE.weightInBlock,
    help: t(
      'Range definido pelas semanas anteriores; spring = perfura o suporte e volta; rompimento = fecha acima do topo.',
      'Range defined by previous weeks; spring = breaks below support and comes back; breakout = closes above the top.',
    ),
  });
  const cyc = cycleScores(row);
  metrics.push(
    {
      key: 'monthsSinceAth',
      label: t('Meses desde a máxima histórica', 'Months since the all-time high'),
      block: 'ciclo',
      value: row.monthsSinceAth,
      score: cyc.months,
      weight: 0.5,
      help: t('Nos ciclos anteriores, o fundo veio 11–16 meses após o topo.', 'In previous cycles, the bottom came 11–16 months after the top.'),
    },
    {
      key: 'drawdown',
      label: t('Queda desde a máxima', 'Drawdown from the high'),
      block: 'ciclo',
      value: row.drawdown * 100,
      score: cyc.drawdown,
      weight: 0.5,
      unit: '%',
      help: t(
        'Quedas de 75–85% marcaram fundos anteriores; com ETFs e mais liquidez, quedas menores são plausíveis.',
        'Drawdowns of 75–85% marked previous bottoms; with ETFs and more liquidity, smaller drawdowns are plausible.',
      ),
    },
  );

  const blocks = Object.fromEntries(
    BLOCKS.map((b) => [
      b.id,
      weightedMean(metrics.filter((m) => m.block === b.id).map((m) => ({ value: m.score, weight: m.weight }))),
    ]),
  ) as Record<BlockId, number | null>;
  const total = weightedMean(BLOCKS.map((b) => ({ value: blocks[b.id], weight: cfg.blockWeights[b.id] })));
  return { metrics, blocks, total };
}

export function scoreBand(total: number | null) {
  if (total == null) return { label: t('Sem dados', 'No data'), tone: 'neutral' as const };
  return SCORE_BANDS.find((b) => total >= b.min) ?? SCORE_BANDS[SCORE_BANDS.length - 1];
}
