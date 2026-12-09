/**
 * Ciclos do Bitcoin: datas de halving, topos, fundos e quantos dias separam cada um.
 * E simulações de estratégias que seguem o ciclo (por MVRV e por tempo desde o halving).
 *
 * Topo de um ciclo = maior preço diário nos 800 dias depois do halving.
 * Fundo = menor preço diário nos 600 dias depois desse topo (ou até hoje, se o prazo não acabou).
 * As janelas de tempo das estratégias foram escolhidas olhando os ciclos passados: é um teste
 * dentro da amostra e tende a parecer melhor do que seria no futuro.
 */
import type { Snapshot } from '../data/types';
import type { WeeklyRow } from './indicators';

export const HALVINGS = ['2012-11-28', '2016-07-09', '2020-05-11', '2024-04-20'];
/** estimativa: o próximo halving acontece no bloco 1.050.000, por volta de abril de 2028 */
export const NEXT_HALVING_EST = '2028-04-15';

const DAY = 864e5;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export interface Cycle {
  halving: string;
  top: { date: string; price: number; mvrv: number | null };
  bottom: { date: string; price: number; mvrv: number | null; provisional: boolean };
  daysHalvingToTop: number;
  daysTopToBottom: number;
  drawdown: number; // %
  daysBottomToNextTop: number | null;
  gainBottomToNextTop: number | null; // vezes
  daysMvrvBelow1: number;
  daysMvrvAbove26: number;
  ended: boolean;
}

export interface CycleReport {
  cycles: Cycle[];
  today: { date: string; price: number; mvrv: number | null; daysSinceHalving: number; daysSinceTop: number; daysToNextHalving: number };
}

export { honestWindows };

export function cycleReport(snap: Snapshot): CycleReport {
  const cols = snap.btc.columns as string[];
  const iP = cols.indexOf('price');
  const iM = cols.indexOf('mvrv');
  const rows = (snap.btc.rows as (string | number | null)[][])
    .map((r) => ({ date: r[0] as string, price: r[iP] as number, mvrv: (r[iM] as number | null) ?? null }))
    .filter((r) => r.price > 0);
  const last = rows[rows.length - 1];
  const cycles: Cycle[] = HALVINGS.map((h, k) => {
    const end = HALVINGS[k + 1] ?? '9999-12-31';
    const epoch = rows.filter((r) => r.date >= h && r.date < end);
    const plus = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
    const topWin = rows.filter((r) => r.date >= h && r.date <= plus(h, 800));
    const top = topWin.reduce((a, b) => (b.price > a.price ? b : a));
    const botEnd = plus(top.date, 600);
    const after = rows.filter((r) => r.date >= top.date && r.date <= botEnd);
    const bottom = after.reduce((a, b) => (b.price < a.price ? b : a));
    const ended = last.date > botEnd;
    return {
      halving: h,
      top: { date: top.date, price: top.price, mvrv: top.mvrv },
      bottom: { date: bottom.date, price: bottom.price, mvrv: bottom.mvrv, provisional: !ended },
      daysHalvingToTop: days(h, top.date),
      daysTopToBottom: days(top.date, bottom.date),
      drawdown: (bottom.price / top.price - 1) * 100,
      daysBottomToNextTop: null,
      gainBottomToNextTop: null,
      daysMvrvBelow1: epoch.filter((r) => r.mvrv != null && r.mvrv < 1).length,
      daysMvrvAbove26: epoch.filter((r) => r.mvrv != null && r.mvrv > 2.6).length,
      ended,
    };
  });
  for (let k = 0; k + 1 < cycles.length; k++) {
    cycles[k].daysBottomToNextTop = days(cycles[k].bottom.date, cycles[k + 1].top.date);
    cycles[k].gainBottomToNextTop = cycles[k + 1].top.price / cycles[k].bottom.price;
  }
  const cur = cycles[cycles.length - 1];
  return {
    cycles,
    today: {
      date: last.date,
      price: last.price,
      mvrv: last.mvrv,
      daysSinceHalving: days(cur.halving, last.date),
      daysSinceTop: days(cur.top.date, last.date),
      daysToNextHalving: days(last.date, NEXT_HALVING_EST),
    },
  };
}

// ------------------------------------------------------------------ estratégias de ciclo
export type CycleStrategyId = 'dca' | 'mvrv' | 'mvrvVenda' | 'relogio' | 'relogioHonesto' | 'perfeito';

export interface CycleStrategy {
  id: CycleStrategyId;
  invested: number;
  finalValue: number;
  multiple: number;
  maxDrawdown: number;
  avgCost: number | null;
  sold: number; // total vendido (em unidades de aporte)
}

/** Regras semanais. Todas recebem 100 por semana num caixa que rende a T-bill; nenhuma usa alavancagem. */
interface Decision {
  buy: number; // quanto comprar nesta semana (em dinheiro), limitado ao caixa
  sellFrac: number; // fração do BTC a vender nesta semana
}

const mvrvMult = (m: number | null) => (m == null ? 1 : m < 1 ? 2 : m < 1.5 ? 1.5 : m < 2 ? 1 : m < 2.6 ? 0.5 : 0);

function lastHalving(date: string) {
  let h = HALVINGS[0];
  for (const x of HALVINGS) if (x <= date) h = x;
  return h;
}

/** Fase do relógio do halving, em dias desde o último halving (janelas tiradas dos ciclos passados) */
export const CLOCK = { sellFrom: 480, sellTo: 620, bearTo: 850, buyTo: 1050 };
export function clockPhase(date: string): 'alta' | 'venda' | 'baixa' | 'compra' {
  const d = days(lastHalving(date), date);
  if (d >= CLOCK.sellFrom && d < CLOCK.sellTo) return 'venda';
  if (d >= CLOCK.sellTo && d < CLOCK.bearTo) return 'baixa';
  if (d >= CLOCK.bearTo && d < CLOCK.buyTo) return 'compra';
  return 'alta';
}

/**
 * Janelas do relógio usando só os ciclos que já tinham terminado antes do halving em curso
 * (média de dias do halving ao topo e ao fundo). Sem ciclo anterior, devolve null (compra normal).
 */
function honestWindows(report: CycleReport, halving: string) {
  const prior = report.cycles.filter((c) => c.halving < halving && c.bottom.date < halving);
  if (!prior.length) return null;
  const avgTop = prior.reduce((a, c) => a + c.daysHalvingToTop, 0) / prior.length;
  const avgBottom = prior.reduce((a, c) => a + c.daysHalvingToTop + c.daysTopToBottom, 0) / prior.length;
  return { sellFrom: avgTop - 50, sellTo: avgTop + 90, bearTo: avgBottom - 40, buyTo: avgBottom + 160 };
}

export function runCycleStrategies(rows: WeeklyRow[], report: CycleReport, from = '2015-01-01'): CycleStrategy[] {
  const idx = rows.map((_, i) => i).filter((i) => rows[i].date >= from);
  // semanas de topo e de fundo (para a referência "perfeita", que só é possível olhando para trás)
  const nearestWeek = (date: string) => idx.reduce((best, i) => (Math.abs(rows[i].t - Date.parse(date)) < Math.abs(rows[best].t - Date.parse(date)) ? i : best), idx[0]);
  const topWeeks = new Set(report.cycles.filter((c) => c.top.date >= from).map((c) => nearestWeek(c.top.date)));
  const bottomWeeks = new Set(report.cycles.filter((c) => c.bottom.date >= from && !c.bottom.provisional).map((c) => nearestWeek(c.bottom.date)));

  let inCash = false;
  const rules: Record<CycleStrategyId, (i: number, cash: number, btcValue: number) => Decision> = {
    dca: () => ({ buy: 100, sellFrac: 0 }),
    // compra mais quando o MVRV está baixo e menos quando está alto; nunca vende
    mvrv: (i) => ({ buy: 100 * mvrvMult(rows[i].mvrv), sellFrac: 0 }),
    // igual, mas vende 5% do BTC por semana com MVRV acima de 2,6 e usa o caixa com MVRV abaixo de 1
    mvrvVenda: (i, cash) => {
      const m = rows[i].mvrv;
      return { buy: 100 * mvrvMult(m) + (m != null && m < 1 ? cash * 0.1 : 0), sellFrac: m != null && m > 2.6 ? 0.05 : 0 };
    },
    // relógio do halving: vende em etapas na janela de topo, compra o dobro e usa o caixa na janela de fundo
    relogio: (i, cash) => {
      const ph = clockPhase(rows[i].date);
      if (ph === 'venda') return { buy: 0, sellFrac: 0.08 };
      if (ph === 'baixa') return { buy: 50, sellFrac: 0 };
      if (ph === 'compra') return { buy: 200 + cash * 0.1, sellFrac: 0 };
      return { buy: 100, sellFrac: 0 };
    },
    // o mesmo relógio, mas com janelas tiradas só dos ciclos anteriores (teste honesto)
    relogioHonesto: (i, cash) => {
      const h = lastHalving(rows[i].date);
      const w = honestWindows(report, h);
      if (!w) return { buy: 100, sellFrac: 0 };
      const d = days(h, rows[i].date);
      if (d >= w.sellFrom && d < w.sellTo) return { buy: 0, sellFrac: 0.08 };
      if (d >= w.sellTo && d < w.bearTo) return { buy: 50, sellFrac: 0 };
      if (d >= w.bearTo && d < w.buyTo) return { buy: 200 + cash * 0.1, sellFrac: 0 };
      return { buy: 100, sellFrac: 0 };
    },
    // referência impossível (só olhando para trás): compra toda semana do fundo ao topo, vende tudo no topo
    // exato, guarda os aportes até o fundo exato e compra tudo de volta nele
    perfeito: (i, cash) => {
      if (topWeeks.has(i)) {
        inCash = true;
        return { buy: 0, sellFrac: 1 };
      }
      if (bottomWeeks.has(i)) {
        inCash = false;
        return { buy: cash, sellFrac: 0 };
      }
      return { buy: inCash ? 0 : 100, sellFrac: 0 };
    },
  };

  const sim = (id: CycleStrategyId): CycleStrategy => {
    inCash = false;
    let btc = 0;
    let cash = 0;
    let invested = 0;
    let spent = 0;
    let bought = 0;
    let sold = 0;
    let peak = 0;
    let maxDd = 0;
    idx.forEach((i) => {
      const p = rows[i].price;
      cash *= 1 + (rows[i].tbill ?? 0) / 100 / 52;
      cash += 100;
      invested += 100;
      const dec = rules[id](i, cash, btc * p);
      if (dec.sellFrac > 0 && btc > 0) {
        const q = btc * dec.sellFrac;
        btc -= q;
        cash += q * p;
        sold += q * p;
      }
      const buy = Math.max(0, Math.min(cash, dec.buy));
      if (buy > 0) {
        btc += buy / p;
        cash -= buy;
        spent += buy;
        bought += buy / p;
      }
      const v = btc * p + cash;
      peak = Math.max(peak, v);
      maxDd = Math.min(maxDd, peak > 0 ? (v / peak - 1) * 100 : 0);
    });
    const lastP = rows[idx[idx.length - 1]].price;
    const finalValue = btc * lastP + cash;
    return { id, invested, finalValue, multiple: finalValue / invested, maxDrawdown: maxDd, avgCost: bought > 0 ? spent / bought : null, sold };
  };
  return (['dca', 'mvrv', 'mvrvVenda', 'relogio', 'relogioHonesto', 'perfeito'] as CycleStrategyId[]).map(sim);
}

// ------------------------------------------------------------------ contexto de ciclo por semana (para as fases)
export interface CycleCtx {
  /** MVRV no topo do ciclo anterior, se esse topo já era conhecido na data */
  prevTopMvrv: number | null;
  daysSinceHalving: number;
  /** dentro da janela de topo do relógio com janelas fixas (tiradas dos ciclos passados) */
  inFixedTopWindow: boolean;
  /** dentro da janela de topo prevista só com ciclos anteriores (teste honesto) */
  inHonestTopWindow: boolean;
}

export function cycleContext(rows: WeeklyRow[], report: CycleReport): CycleCtx[] {
  return rows.map((r) => {
    const h = lastHalving(r.date);
    const d = days(h, r.date);
    const prev = [...report.cycles].reverse().find((c) => c.halving < h && c.top.date < r.date);
    const w = honestWindows(report, h);
    return {
      prevTopMvrv: prev?.top.mvrv ?? null,
      daysSinceHalving: d,
      inFixedTopWindow: d >= CLOCK.sellFrom && d < CLOCK.sellTo,
      inHonestTopWindow: w != null && d >= w.sellFrom && d < w.sellTo,
    };
  });
}
