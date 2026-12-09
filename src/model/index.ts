import { PHASE_RULES } from './config';
/**
 * Ponto de entrada do modelo: snapshot bruto -> saída completa para o app.
 */
import type { Snapshot } from '../data/types';
import { LIQUIDITY_LAG_DAYS } from './config';
import { buildFrame, type WeeklyRow } from './indicators';
import { generateNarrative, type Narrative } from './narrative';
import { applyHysteresis, rawPhase, type PhasePoint } from './phases';
import { cycleContext, cycleReport } from './cycles';
import { runBacktest, type BacktestResult } from './backtest';
import { invalidationRules, keyLevels, posture, type InvalidationRule, type KeyLevels, type Posture } from './risk';
import { scoreBand, scoreRow, type ScoreResult } from './scoring';
import { addDays } from './series';

export interface LiquidityOutlook {
  /** direção do GLI nas últimas 13 semanas = o que tende a chegar ao preço nos próximos ~91 dias */
  direction: 'expansao' | 'contracao' | 'lateral';
  mom13: number | null;
  /** data em que a mínima recente do GLI "chega" ao preço (mínima + 91 dias) */
  projectedLowDate: string | null;
  /** se a mínima é o último dado, o fundo da liquidez ainda não apareceu */
  lowIsLatest: boolean;
  horizonDate: string;
}

export interface ModelOutput {
  asOf: string;
  rows: WeeklyRow[];
  scores: ScoreResult[];
  phases: PhasePoint[];
  latest: { row: WeeklyRow; score: ScoreResult; phase: PhasePoint; band: { label: string; tone: string } };
  previousWeek: { row: WeeklyRow; score: ScoreResult } | null;
  levels: KeyLevels;
  posture: Posture;
  invalidation: InvalidationRule[];
  liquidity: LiquidityOutlook;
  narrative: Narrative;
  backtest: BacktestResult;
  /** mesmo teste sem o filtro pós-topo, para mostrar o efeito da correção */
  backtestNoFilter: BacktestResult;
}

export function liquidityOutlook(rows: WeeklyRow[]): LiquidityOutlook {
  const last = rows[rows.length - 1];
  const recent = rows.slice(-14).filter((r) => r.gli != null);
  const mom = last.gliMom13;
  let lowIdx = 0;
  recent.forEach((r, i) => {
    if ((r.gli as number) < (recent[lowIdx].gli as number)) lowIdx = i;
  });
  const low = recent[lowIdx];
  return {
    direction: mom == null ? 'lateral' : mom > 0.75 ? 'expansao' : mom < -0.75 ? 'contracao' : 'lateral',
    mom13: mom,
    projectedLowDate: low ? addDays(low.date, LIQUIDITY_LAG_DAYS) : null,
    lowIsLatest: lowIdx >= recent.length - 2,
    horizonDate: addDays(last.date, LIQUIDITY_LAG_DAYS),
  };
}

export function runModel(snapshot: Snapshot): ModelOutput {
  const rows = buildFrame(snapshot);
  const scores = rows.map((r) => scoreRow(r));
  const cycleCtx = cycleContext(rows, cycleReport(snapshot));
  const checks = rows.map((r, i) => rawPhase(r, scores[i], { cycle: cycleCtx[i], clock: 'fixed' }));
  const phases = applyHysteresis(rows, checks);
  const phasesNoFilter = applyHysteresis(rows, checks, { postTopFilter: false });
  const n = rows.length - 1;
  const row = rows[n];
  const score = scores[n];
  const phase = phases[n];
  const levels = keyLevels(row);
  const post = posture(phase, score, row);
  const prevTopNow = cycleCtx[cycleCtx.length - 1].prevTopMvrv;
  const distLimit = prevTopNow != null ? Math.min(PHASE_RULES.mvrvDistribution, PHASE_RULES.mvrvTopFactor * prevTopNow) : PHASE_RULES.mvrvDistribution;
  const invalidation = invalidationRules(phase, score, row, levels, distLimit);
  const liquidity = liquidityOutlook(rows);
  const band = scoreBand(score.total);
  // comparação com o fechamento de ~7 dias antes (a última linha pode ser uma semana parcial)
  const prevIdx = rows.findLastIndex((r) => r.date <= addDays(row.date, -7));
  const base = {
    asOf: row.date,
    rows,
    scores,
    phases,
    latest: { row, score, phase, band },
    previousWeek: prevIdx >= 0 ? { row: rows[prevIdx], score: scores[prevIdx] } : null,
    levels,
    posture: post,
    invalidation,
    liquidity,
    distLimit,
  };
  return {
    ...base,
    narrative: generateNarrative(base),
    backtest: runBacktest(rows, scores, phases),
    backtestNoFilter: runBacktest(rows, scores, phasesNoFilter),
  };
}

export type { WeeklyRow, ScoreResult, PhasePoint };
