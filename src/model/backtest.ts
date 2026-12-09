/**
 * Teste histórico (backtest) do modelo, semana a semana.
 *
 * Para cada semana, olha o que o BTC fez DEPOIS (3, 6 e 12 meses) e agrupa pelo que o modelo
 * dizia naquela semana (faixa de nota e fase). Também simula duas formas de investir o mesmo
 * aporte semanal: compra fixa (DCA) e a postura sugerida pelo modelo.
 *
 * Limitações (mostradas no app): os limites do modelo foram escolhidos olhando este mesmo período
 * (teste "dentro da amostra"); janelas semanais se sobrepõem, então as amostras não são
 * independentes; há poucos ciclos completos; sem custos nem impostos.
 */
import type { WeeklyRow } from './indicators';
import type { PhaseId, PhasePoint } from './phases';
import { posture } from './risk';
import type { ScoreResult } from './scoring';
import { t } from '../i18n';

export const HORIZONS = [
  { key: 'r13', weeks: 13, get label() { return t('3 meses', '3 months'); } },
  { key: 'r26', weeks: 26, get label() { return t('6 meses', '6 months'); } },
  { key: 'r52', weeks: 52, get label() { return t('12 meses', '12 months'); } },
] as const;

export const BANDS = [
  { id: '0-30', min: 0, max: 30, get label() { return t('0–30 (risco elevado)', '0–30 (high risk)'); } },
  { id: '30-45', min: 30, max: 45, get label() { return t('30–45 (cautela)', '30–45 (caution)'); } },
  { id: '45-60', min: 45, max: 60, get label() { return t('45–60 (neutro)', '45–60 (neutral)'); } },
  { id: '60-75', min: 60, max: 75, get label() { return t('60–75 (acumulação gradual)', '60–75 (gradual accumulation)'); } },
  { id: '75-100', min: 75, max: 101, get label() { return t('75–100 (acumulação forte)', '75–100 (strong accumulation)'); } },
];

export interface GroupStats {
  id: string;
  label: string;
  weeks: number;
  share: number; // % das semanas
  median: Record<string, number | null>; // retorno mediano por horizonte (%)
  positive52: number | null; // % das vezes em que o retorno de 12 meses foi positivo
  medianDrawdown26: number | null; // queda máxima mediana nos 6 meses seguintes (%)
}

export interface StrategyResult {
  id: 'dca' | 'modelo' | 'fixa' | 'guiado';
  label: string;
  invested: number;
  finalValue: number;
  multiple: number;
  btc: number;
  cash: number;
  avgCost: number | null; // custo médio das compras (inclui recompras)
  maxDrawdown: number; // pior queda do patrimônio (%)
  series: { t: number; value: number; invested: number }[];
}

export interface YearRow {
  year: number;
  btcReturn: number | null;
  startPrice: number;
  endPrice: number;
  avgScore: number | null;
  phases: { phase: PhaseId; share: number }[];
  dominant: PhaseId;
}

export interface BacktestResult {
  from: string;
  to: string;
  totalWeeks: number;
  byBand: GroupStats[];
  byPhase: GroupStats[];
  baseline: GroupStats; // todas as semanas
  strategies: StrategyResult[];
  /** multiplicador médio da parcela no DCA guiado */
  avgMultiplier: number;
  avgBtcShare: number; // fatia média em BTC da postura do modelo (%)
  years: YearRow[];
  falseMarkups: { from: string; to: string; weeks: number; ret26: number | null }[];
}

const median = (a: number[]) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function runBacktest(rows: WeeklyRow[], scores: ScoreResult[], phases: PhasePoint[], from = '2015-01-01'): BacktestResult {
  // usa só semanas "cheias" (a última linha pode ser parcial; tudo bem para preço)
  const idx = rows.map((_, i) => i).filter((i) => rows[i].date >= from);
  const price = rows.map((r) => r.price);
  const fwd = (i: number, w: number) => (i + w < rows.length ? (price[i + w] / price[i] - 1) * 100 : null);
  const dd26 = (i: number) => {
    if (i + 26 >= rows.length) return null;
    let mn = price[i];
    for (let k = i; k <= i + 26; k++) mn = Math.min(mn, price[k]);
    return (mn / price[i] - 1) * 100;
  };

  const stats = (id: string, label: string, sel: number[]): GroupStats => {
    const med: Record<string, number | null> = {};
    for (const h of HORIZONS) med[h.key] = median(sel.map((i) => fwd(i, h.weeks)).filter((v): v is number => v != null));
    const r52 = sel.map((i) => fwd(i, 52)).filter((v): v is number => v != null);
    return {
      id,
      label,
      weeks: sel.length,
      share: (sel.length / idx.length) * 100,
      median: med,
      positive52: r52.length ? (r52.filter((v) => v > 0).length / r52.length) * 100 : null,
      medianDrawdown26: median(sel.map(dd26).filter((v): v is number => v != null)),
    };
  };

  const byBand = BANDS.map((b) =>
    stats(
      b.id,
      b.label,
      idx.filter((i) => {
        const t = scores[i].total;
        return t != null && t >= b.min && t < b.max;
      }),
    ),
  );
  const PH: PhaseId[] = ['acumulacao', 'transicao', 'markup', 'distribuicao'];
  const PL: Record<PhaseId, string> = { acumulacao: t('Acumulação', 'Accumulation'), transicao: t('Transição', 'Transition'), markup: 'Markup', distribuicao: t('Distribuição', 'Distribution') };
  const byPhase = PH.map((p) => stats(p, PL[p], idx.filter((i) => phases[i].phase === p)));
  const baseline = stats('todas', t('Todas as semanas', 'All weeks'), idx);

  // ------------------------------------------------ estratégias
  // Todas recebem o mesmo aporte de 100 por semana. O caixa rende a T-bill de 3 meses.
  // - dca: compra tudo, toda semana.
  // - modelo: mira a fatia em BTC sugerida pela postura (100% − meio da faixa de caixa)
  //   e anda 1/8 da distância até ela por semana (compra ou vende), para não girar demais.
  // - fixa: mantém sempre a fatia média em BTC que o modelo teve, sem olhar o mercado.
  //   Serve para separar o efeito do "timing" do efeito de simplesmente ter menos BTC.
  const target = (i: number) => {
    const post = posture(phases[i], scores[i], rows[i]);
    return 1 - (post.cashReserve[0] + post.cashReserve[1]) / 200;
  };
  const targets = idx.map(target);
  // multiplicador da parcela semanal pela postura (0 = pausa, 1 = normal, 1,5 = acelerado)
  const mults = idx.map((i) => posture(phases[i], scores[i], rows[i]).dcaMultiplier);
  const avgTarget = targets.reduce((a, b) => a + b, 0) / targets.length;
  const simulate = (id: StrategyResult['id']): StrategyResult => {
    let btc = 0;
    let cash = 0;
    let invested = 0;
    let spent = 0;
    let peak = 0;
    let maxDd = 0;
    const series: StrategyResult['series'] = [];
    idx.forEach((i, k) => {
      const p = price[i];
      cash *= 1 + (rows[i].tbill ?? 0) / 100 / 52;
      invested += 100;
      cash += 100;
      let trade = 0; // em dinheiro: + compra, − venda
      if (id === 'dca') trade = cash;
      else if (id === 'guiado') {
        // DCA guiado: nunca vende. Compra 100 × multiplicador por semana, limitado ao caixa acumulado.
        trade = Math.min(cash, 100 * mults[k]);
      } else {
        const share = id === 'modelo' ? targets[k] : avgTarget;
        const total = btc * p + cash;
        const gap = total * share - btc * p;
        trade = id === 'modelo' ? gap / 8 : gap;
        trade = Math.max(-btc * p, Math.min(cash, trade));
      }
      btc += trade / p;
      cash -= trade;
      if (trade > 0) spent += trade;
      const value = btc * p + cash;
      peak = Math.max(peak, value);
      maxDd = Math.min(maxDd, peak > 0 ? (value / peak - 1) * 100 : 0);
      series.push({ t: rows[i].t, value, invested });
    });
    const last = price[idx[idx.length - 1]];
    const finalValue = btc * last + cash;
    const LABEL = {
      dca: t('Compra fixa de BTC toda semana', 'Buying BTC every week'),
      modelo: t('Seguindo as regras do modelo', 'Following the model’s rules'),
      fixa: t(`Fatia fixa de ${Math.round(avgTarget * 100)}% em BTC`, `Fixed ${Math.round(avgTarget * 100)}% in BTC`),
      guiado: t('DCA guiado pelo modelo (nunca vende)', 'Model-guided DCA (never sells)'),
    } as const;
    return {
      id,
      label: LABEL[id],
      invested,
      finalValue,
      multiple: finalValue / invested,
      btc,
      cash,
      avgCost: btc > 0 ? spent / btc : null,
      maxDrawdown: maxDd,
      series,
    };
  };
  const strategies = [simulate('dca'), simulate('modelo'), simulate('fixa'), simulate('guiado')];
  const avgMultiplier = mults.reduce((a, b) => a + b, 0) / mults.length;
  const avgBtcShare = avgTarget * 100;

  // ------------------------------------------------ por ano
  const years: YearRow[] = [];
  const y0 = Number(rows[idx[0]].date.slice(0, 4));
  const y1 = Number(rows[rows.length - 1].date.slice(0, 4));
  for (let y = y0; y <= y1; y++) {
    const sel = idx.filter((i) => rows[i].date.startsWith(String(y)));
    if (!sel.length) continue;
    const prevI = idx.filter((i) => rows[i].date < `${y}-01-01`).pop();
    const startPrice = prevI != null ? price[prevI] : price[sel[0]];
    const endPrice = price[sel[sel.length - 1]];
    const count: Record<string, number> = {};
    sel.forEach((i) => (count[phases[i].phase] = (count[phases[i].phase] ?? 0) + 1));
    const ph = PH.filter((p) => count[p]).map((p) => ({ phase: p, share: (count[p] / sel.length) * 100 }));
    const sc = sel.map((i) => scores[i].total).filter((v): v is number => v != null);
    years.push({
      year: y,
      btcReturn: (endPrice / startPrice - 1) * 100,
      startPrice,
      endPrice,
      avgScore: sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null,
      phases: ph,
      dominant: ph.reduce((a, b) => (b.share > a.share ? b : a)).phase,
    });
  }

  // ------------------------------------------------ Markups que falharam (6 meses depois, preço menor)
  const falseMarkups: BacktestResult['falseMarkups'] = [];
  let start = -1;
  for (let k = 0; k <= idx.length; k++) {
    const i = idx[k];
    const isM = k < idx.length && phases[i].phase === 'markup';
    if (isM && start < 0) start = i;
    if (!isM && start >= 0) {
      const end = idx[k - 1];
      const r = fwd(start, 26);
      if (r != null && r < 0) falseMarkups.push({ from: rows[start].date, to: rows[end].date, weeks: end - start + 1, ret26: r });
      start = -1;
    }
  }

  return {
    from: rows[idx[0]].date,
    to: rows[idx[idx.length - 1]].date,
    totalWeeks: idx.length,
    byBand,
    byPhase,
    baseline,
    strategies,
    avgMultiplier,
    avgBtcShare,
    years,
    falseMarkups,
  };
}
