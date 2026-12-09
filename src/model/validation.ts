/**
 * Validação fora da amostra.
 *
 * 1) Calibra o modelo usando SÓ dados até 31/12/2020:
 *    - corredor Power Law reajustado com preços até 2020;
 *    - limites de cada métrica = percentis 10% e 90% dos valores de 2014–2020
 *      (a direção — se valor alto é bom ou ruim — é a mesma do modelo, pois vem da teoria, não dos dados);
 *    - peso de cada bloco proporcional à correlação (Spearman) entre a nota do bloco e o retorno
 *      do BTC nos 12 meses seguintes, medida só em semanas cujo resultado terminou até 2020;
 *    - limites de MVRV das fases = percentis do MVRV de 2014–2020.
 *    Métricas sem dados antes de 2021 (custo LTH/STH, ETFs, funding, recompras) ficam de fora.
 *    O filtro pós-topo também fica de fora, porque foi criado depois de olhar 2026.
 * 2) Roda esse modelo calibrado em 2021–2026 e compara com o modelo atual no mesmo período.
 */
import type { Snapshot } from '../data/types';
import { runBacktest, type BacktestResult } from './backtest';
import { BLOCKS, METRICS, PHASE_RULES, type BlockId, type MetricDef } from './config';
import { buildFrame, type WeeklyRow } from './indicators';
import { applyHysteresis, rawPhase, type PhaseId, type PhasePoint, type PhaseRules } from './phases';
import { cycleContext, cycleReport } from './cycles';
import { scoreRow, type ScoreResult, type ScoringConfig } from './scoring';
import { DAY, toTime } from './series';
import { t } from '../i18n';

export const TRAIN_END = '2020-12-31';
export const TEST_FROM = '2021-01-01';
/** métricas que não tinham dados antes de 2021 */
const NO_HISTORY = ['priceToLth', 'priceToSth', 'etf30', 'funding30', 'buybacks13'];

export interface CalibratedMetric {
  key: string;
  label: string;
  current: [number, number];
  calibrated: [number, number] | null; // null = fora (sem dados no treino)
}

export interface ValidationResult {
  trainEnd: string;
  testFrom: string;
  metrics: CalibratedMetric[];
  weights: { id: BlockId; label: string; current: number; calibrated: number; corr: number | null }[];
  rules: { label: string; current: number; calibrated: number }[];
  powerLaw: { currentFair: number; calibratedFair: number; date: string };
  corr: { train: number | null; testCalibrated: number | null; testCurrent: number | null };
  oos: BacktestResult;
  ref: BacktestResult;
  oosSegments: { phase: PhaseId; start: string; end: string }[];
  today: { total: number | null; phase: PhaseId; since: string };
  dataGaps: string[];
  refSegments: { phase: PhaseId; start: string; end: string }[];
}

// ------------------------------------------------------------------ utilidades
const quantile = (a: number[], q: number) => {
  const s = [...a].sort((x, y) => x - y);
  if (!s.length) return NaN;
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
};

const ranks = (a: number[]) => {
  const idx = a.map((v, i) => [v, i] as const).sort((x, y) => x[0] - y[0]);
  const r = new Array(a.length);
  for (let k = 0; k < idx.length; ) {
    let j = k;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[k][0]) j++;
    for (let t = k; t <= j; t++) r[idx[t][1]] = (k + j) / 2;
    k = j + 1;
  }
  return r as number[];
};

/** Correlação de Spearman (por postos), robusta a valores extremos */
export function spearman(x: number[], y: number[]): number | null {
  if (x.length < 10) return null;
  const rx = ranks(x);
  const ry = ranks(y);
  const n = x.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (rx[i] - mx) * (ry[i] - my);
    sxx += (rx[i] - mx) ** 2;
    syy += (ry[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}

/** Mesmo ajuste do script de coleta, restrito a uma data final */
function fitPowerLaw(snap: Snapshot, until: string) {
  const genesis = Date.UTC(2009, 0, 3);
  const pts = snap.btc.rows.filter((r) => r[0] <= until && r[1] > 0);
  const xs = pts.map((r) => Math.log10((toTime(r[0]) - genesis) / DAY));
  const ys = pts.map((r) => Math.log10(r[1]));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  const b = sxy / sxx;
  const a = my - b * mx;
  const res = xs.map((x, i) => ys[i] - (a + b * x));
  return { a, b, resLow: quantile(res, 0.025), resHigh: quantile(res, 0.975), fittedFrom: snap.powerLaw.fittedFrom };
}

/** Retorno do preço semanal 52 semanas à frente (%), ou null */
const fwd52 = (rows: WeeklyRow[], i: number) => (i + 52 < rows.length ? (rows[i + 52].price / rows[i].price - 1) * 100 : null);

function segments(rows: WeeklyRow[], phases: PhasePoint[], from: string) {
  const out: { phase: PhaseId; start: string; end: string }[] = [];
  phases.forEach((p, i) => {
    if (rows[i].date < from) return;
    const last = out[out.length - 1];
    if (last && last.phase === p.phase) last.end = rows[i].date;
    else out.push({ phase: p.phase, start: rows[i].date, end: rows[i].date });
  });
  return out;
}

// ------------------------------------------------------------------ validação
export function runValidation(snap: Snapshot, current: { rows: WeeklyRow[]; scores: ScoreResult[]; phases: PhasePoint[] }): ValidationResult {
  // 1) Power Law só com dados até 2020
  const pl = fitPowerLaw(snap, TRAIN_END);
  const rows = buildFrame({ ...snap, powerLaw: pl });
  const train = rows.filter((r) => r.date <= TRAIN_END && r.date >= '2014-01-01');

  // 2) limites por percentis do período de treino
  const values = (key: string) =>
    train.map((r) => (r as unknown as Record<string, number | null>)[key]).filter((v): v is number => v != null && Number.isFinite(v));
  const metricsCal: MetricDef[] = [];
  const metricsTable: CalibratedMetric[] = [];
  for (const m of METRICS) {
    const cur: [number, number] = [m.x100 as number, m.x0 as number];
    const v = values(m.key);
    if (NO_HISTORY.includes(m.key) || v.length < 52) {
      metricsCal.push({ ...m, weight: 0 });
      metricsTable.push({ key: m.key, label: m.label, current: cur, calibrated: null });
      continue;
    }
    const lowIsGood = cur[0] < cur[1];
    const p10 = quantile(v, 0.1);
    const p90 = quantile(v, 0.9);
    const cal: [number, number] = lowIsGood ? [p10, p90] : [p90, p10];
    metricsCal.push({ ...m, x100: cal[0], x0: cal[1] });
    metricsTable.push({ key: m.key, label: m.label, current: cur, calibrated: cal });
  }

  // 3) pesos dos blocos pela correlação com o retorno de 12 meses, só com resultados conhecidos até 2020
  const equal = Object.fromEntries(BLOCKS.map((b) => [b.id, 1 / BLOCKS.length])) as Record<BlockId, number>;
  const provisional: ScoringConfig = { metrics: metricsCal, blockWeights: equal };
  const provScores = rows.map((r) => scoreRow(r, provisional));
  const labelIdx = rows
    .map((_, i) => i)
    .filter((i) => rows[i].date >= '2015-01-01' && rows[i + 52] && rows[i + 52].date <= TRAIN_END);
  const corrOf = (get: (s: ScoreResult) => number | null) => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const i of labelIdx) {
      const x = get(provScores[i]);
      const y = fwd52(rows, i);
      if (x != null && y != null) {
        xs.push(x);
        ys.push(y);
      }
    }
    return spearman(xs, ys);
  };
  const corr = Object.fromEntries(BLOCKS.map((b) => [b.id, corrOf((s) => s.blocks[b.id])])) as Record<BlockId, number | null>;
  const pos = BLOCKS.map((b) => Math.max(0, corr[b.id] ?? 0));
  const sum = pos.reduce((a, b) => a + b, 0);
  const blockWeights = Object.fromEntries(BLOCKS.map((b, k) => [b.id, sum > 0 ? pos[k] / sum : 1 / BLOCKS.length])) as Record<BlockId, number>;
  const cfg: ScoringConfig = { metrics: metricsCal, blockWeights };
  const scores = rows.map((r) => scoreRow(r, cfg));

  // 4) limites de MVRV das fases por percentis do treino
  const mv = values('mvrv');
  const rules: PhaseRules = {
    ...PHASE_RULES,
    mvrvDistribution: quantile(mv, 0.92),
    mvrvDistributionImmediate: quantile(mv, 0.97),
    mvrvAccumulation: quantile(mv, 0.3),
    mvrvAccumulationImmediate: quantile(mv, 0.1),
  };
  const cycleCtx = cycleContext(rows, cycleReport(snap));
  const checks = rows.map((r, i) => rawPhase(r, scores[i], { rules, useHolderCost: false, cycle: cycleCtx[i], clock: 'honest' }));
  const phases = applyHysteresis(rows, checks, { rules, postTopFilter: false });

  // 5) teste em 2021–2026
  const oos = runBacktest(rows, scores, phases, TEST_FROM);
  const ref = runBacktest(current.rows, current.scores, current.phases, TEST_FROM);
  const testCorr = (rs: WeeklyRow[], ss: ScoreResult[]) => {
    const xs: number[] = [];
    const ys: number[] = [];
    rs.forEach((r, i) => {
      const y = fwd52(rs, i);
      if (r.date >= TEST_FROM && y != null && ss[i].total != null) {
        xs.push(ss[i].total as number);
        ys.push(y);
      }
    });
    return spearman(xs, ys);
  };
  const trainCorr = (() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const i of labelIdx) {
      const y = fwd52(rows, i);
      if (y != null && scores[i].total != null) {
        xs.push(scores[i].total as number);
        ys.push(y);
      }
    }
    return spearman(xs, ys);
  })();

  const last = rows[rows.length - 1];
  const genesisDays = (toTime(last.date) - Date.UTC(2009, 0, 3)) / DAY;
  return {
    trainEnd: TRAIN_END,
    testFrom: TEST_FROM,
    metrics: metricsTable,
    weights: BLOCKS.map((b) => ({ id: b.id, label: b.label, current: b.weight, calibrated: blockWeights[b.id], corr: corr[b.id] })),
    rules: [
      { label: t('MVRV que leva a Distribuição', 'MVRV that triggers Distribution'), current: PHASE_RULES.mvrvDistribution, calibrated: rules.mvrvDistribution },
      { label: t('MVRV que leva a Distribuição na hora', 'MVRV that triggers Distribution immediately'), current: PHASE_RULES.mvrvDistributionImmediate, calibrated: rules.mvrvDistributionImmediate },
      { label: t('MVRV que leva a Acumulação', 'MVRV that triggers Accumulation'), current: PHASE_RULES.mvrvAccumulation, calibrated: rules.mvrvAccumulation },
      { label: t('MVRV que leva a Acumulação na hora', 'MVRV that triggers Accumulation immediately'), current: PHASE_RULES.mvrvAccumulationImmediate, calibrated: rules.mvrvAccumulationImmediate },
    ],
    powerLaw: {
      currentFair: 10 ** (snap.powerLaw.a + snap.powerLaw.b * Math.log10(genesisDays)),
      calibratedFair: 10 ** (pl.a + pl.b * Math.log10(genesisDays)),
      date: last.date,
    },
    corr: { train: trainCorr, testCalibrated: testCorr(rows, scores), testCurrent: testCorr(current.rows, current.scores) },
    oos,
    ref,
    oosSegments: segments(rows, phases, TEST_FROM),
    today: { total: scores[scores.length - 1].total, phase: phases[phases.length - 1].phase, since: phases[phases.length - 1].since },
    dataGaps: metricsTable.filter((x) => !x.calibrated).map((x) => x.label),
    refSegments: segments(current.rows, current.phases, TEST_FROM),
  };
}
