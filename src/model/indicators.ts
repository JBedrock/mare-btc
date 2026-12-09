/**
 * Constrói a tabela semanal de indicadores a partir do snapshot bruto.
 * Uma linha por semana (fechamento de domingo) + a última data disponível.
 */
import type { Pair, Snapshot } from '../data/types';
import { LIQUIDITY_LAG_DAYS, STRUCTURE } from './config';
import { DAY, addDays, asOf, rsi, sma, toTime, windowAgg } from './series';

export type StructureState = 'rompimento' | 'spring' | 'abaixo-do-range' | 'dentro-do-range' | 'indefinido';

export interface WeeklyRow {
  date: string;
  t: number;
  price: number;
  mvrv: number | null;
  realized: number | null;
  lth: number | null;
  sth: number | null;
  sthSlope: number | null; // variação % do custo STH em 28 dias
  ma200d: number | null;
  ma200dSlope: number | null; // variação % da média de 200 dias em 28 dias
  ma200w: number | null;
  plFair: number;
  plFloor: number;
  plTop: number;
  plPosition: number;
  rsiW: number | null;
  ath: number;
  athDate: string;
  drawdown: number;
  monthsSinceAth: number;
  netflow30: number | null;
  etf30: number | null;
  funding30: number | null;
  oiBtcChg30: number | null;
  gli: number | null;
  gliLead: number | null; // GLI deslocado +91 dias (o que "chega" ao preço hoje)
  gliMom13: number | null;
  gliDev26: number | null;
  nfci: number | null;
  nfciChg13: number | null;
  hy: number | null;
  hyChg13: number | null;
  tga: number | null;
  tgaChg13: number | null;
  buybacks13: number | null;
  realYield: number | null;
  realYieldChg13: number | null;
  tbill: number | null;
  dxy: number | null;
  dxyChg13: number | null;
  priceToLth: number | null;
  priceToSth: number | null;
  priceToMa200w: number | null;
  rangeLow: number | null;
  rangeHigh: number | null;
  structure: StructureState;
}

const GENESIS = Date.UTC(2009, 0, 3);

export function buildFrame(snap: Snapshot): WeeklyRow[] {
  // ------------------------------------------------ séries diárias do BTC
  const rows = snap.btc.rows.filter((r) => r[1] > 0);
  const dDates = rows.map((r) => r[0]);
  const dPrice = rows.map((r) => r[1]);
  const ma200d = sma(dPrice, 200);
  const ma200w = sma(dPrice, 1400);
  const priceAt = asOf(rows.map((r) => [r[0], r[1]] as Pair));
  const mvrvAt = asOf(rows.filter((r) => r[2] != null).map((r) => [r[0], r[2] as number] as Pair), 10);
  const ma200dAt = asOf(dDates.map((d, i) => [d, ma200d[i] ?? NaN] as Pair));
  const ma200wAt = asOf(dDates.map((d, i) => [d, ma200w[i] ?? NaN] as Pair));
  const netflow30 = windowAgg(rows.filter((r) => r[3] != null).map((r) => [r[0], r[3] as number] as Pair), 30);

  // máxima histórica corrente (sem olhar para frente)
  const athArr: { v: number; d: string }[] = [];
  let best = { v: 0, d: dDates[0] };
  for (let i = 0; i < rows.length; i++) {
    if (dPrice[i] > best.v) best = { v: dPrice[i], d: dDates[i] };
    athArr.push(best);
  }

  // ------------------------------------------------ on-chain e fluxos
  const lthAt = asOf(snap.lth, 14);
  const sthAt = asOf(snap.sth, 14);
  const etf30 = windowAgg(snap.etf, 30);
  const funding30 = windowAgg(snap.funding, 30, 'mean');
  const oiAt = asOf(snap.oi, 7);
  const buybacks91 = windowAgg(snap.buybacks, 91);
  const firstBuyback = snap.buybacks[0]?.[0] ?? '9999';

  // ------------------------------------------------ macro (semanal)
  const cols = snap.macro.columns;
  const col = (name: string): Pair[] =>
    snap.macro.rows
      .filter((r) => r[cols.indexOf(name)] != null)
      .map((r) => [r[0] as string, r[cols.indexOf(name)] as number]);
  const gliPairs = col('gli');
  const gliMa = sma(gliPairs.map((p) => p[1]), 26);
  const macroAge = 45;
  const M = {
    gli: asOf(gliPairs, macroAge),
    gliMa: asOf(gliPairs.map((p, i) => [p[0], gliMa[i] ?? NaN] as Pair), macroAge),
    nfci: asOf(col('nfci'), macroAge),
    hy: asOf(col('hy'), macroAge),
    tga: asOf(col('tga'), macroAge),
    dxy: asOf(col('dxy'), macroAge),
    realYield: asOf(col('realYield'), macroAge),
    tbill: asOf(col('tbill'), macroAge),
  };
  const diff = (f: (d: string) => number | null, d: string, days = 91) => {
    const a = f(d);
    const b = f(addDays(d, -days));
    return a != null && b != null ? a - b : null;
  };
  const pct = (f: (d: string) => number | null, d: string, days = 91) => {
    const a = f(d);
    const b = f(addDays(d, -days));
    return a != null && b != null && b !== 0 ? (a / b - 1) * 100 : null;
  };

  // ------------------------------------------------ grade semanal
  const weekly: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (dDates[i] < '2014-01-01') continue;
    if (new Date(toTime(dDates[i])).getUTCDay() === 0 || i === rows.length - 1) weekly.push(i);
  }
  const closes = weekly.map((i) => dPrice[i]);
  const rsiWeekly = rsi(closes, 14);
  const pl = snap.powerLaw;

  return weekly.map((i, w) => {
    const d = dDates[i];
    const price = dPrice[i];
    const mvrv = mvrvAt(d);
    const realized = mvrv ? price / mvrv : null;
    const lth = lthAt(d);
    const sth = sthAt(d);
    const days = (toTime(d) - GENESIS) / DAY;
    const plLog = pl.a + pl.b * Math.log10(days);
    const plFair = 10 ** plLog;
    const plFloor = 10 ** (plLog + pl.resLow);
    const plTop = 10 ** (plLog + pl.resHigh);
    const plPosition = (Math.log10(price) - (plLog + pl.resLow)) / (pl.resHigh - pl.resLow);
    const ath = athArr[i];
    const oiNow = oiAt(d);
    const oiPrev = oiAt(addDays(d, -30));
    const pPrev = priceAt(addDays(d, -30));
    const oiBtcChg30 =
      oiNow != null && oiPrev != null && pPrev ? ((oiNow / price) / (oiPrev / pPrev) - 1) * 100 : null;
    const gli = M.gli(d);
    const gliMa26 = M.gliMa(d);
    const { state, low, high } = detectStructure(closes, w);
    const m200w = ma200wAt(d);

    return {
      date: d,
      t: toTime(d),
      price,
      mvrv,
      realized,
      lth,
      sth,
      sthSlope: (() => {
        const b = sthAt(addDays(d, -28));
        return sth != null && b ? (sth / b - 1) * 100 : null;
      })(),
      ma200d: ma200dAt(d),
      ma200dSlope: (() => {
        const a = ma200dAt(d);
        const b = ma200dAt(addDays(d, -28));
        return a != null && b ? (a / b - 1) * 100 : null;
      })(),
      ma200w: m200w,
      plFair,
      plFloor,
      plTop,
      plPosition,
      rsiW: rsiWeekly[w],
      ath: ath.v,
      athDate: ath.d,
      drawdown: price / ath.v - 1,
      monthsSinceAth: (toTime(d) - toTime(ath.d)) / DAY / 30.44,
      netflow30: netflow30(d),
      etf30: d >= '2024-01-11' ? etf30(d) ?? 0 : null,
      funding30: funding30(d),
      oiBtcChg30,
      gli,
      gliLead: M.gli(addDays(d, -LIQUIDITY_LAG_DAYS)),
      gliMom13: pct(M.gli, d),
      gliDev26: gli != null && gliMa26 ? (gli / gliMa26 - 1) * 100 : null,
      nfci: M.nfci(d),
      nfciChg13: diff(M.nfci, d),
      hy: M.hy(d),
      hyChg13: diff(M.hy, d),
      tga: M.tga(d),
      tgaChg13: diff(M.tga, d),
      buybacks13: d >= firstBuyback ? buybacks91(d) ?? 0 : null,
      realYield: M.realYield(d),
      realYieldChg13: diff(M.realYield, d),
      tbill: M.tbill(d),
      dxy: M.dxy(d),
      dxyChg13: pct(M.dxy, d),
      priceToLth: lth ? price / lth : null,
      priceToSth: sth ? price / sth : null,
      priceToMa200w: m200w ? price / m200w : null,
      rangeLow: low,
      rangeHigh: high,
      structure: state,
    };
  });
}

/**
 * Detecção simplificada de estrutura (inspirada em Wyckoff):
 * o range é definido pelas mínimas/máximas de fechamento semanal numa janela que
 * termina `recentWeeks` atrás; as semanas recentes dizem se houve rompimento,
 * spring (perfuração do suporte seguida de retomada) ou perda do range.
 */
export function detectStructure(closes: number[], w: number): { state: StructureState; low: number | null; high: number | null } {
  const { rangeLookback: L, recentWeeks: R, springTolerance: tol } = STRUCTURE;
  if (w < L + R) return { state: 'indefinido', low: null, high: null };
  const win = closes.slice(w - R - L, w - R);
  const low = Math.min(...win);
  const high = Math.max(...win);
  const recent = closes.slice(w - R + 1, w + 1);
  const last = closes[w];
  const recentMin = Math.min(...recent);
  if (last > high) return { state: 'rompimento', low, high };
  if (recentMin < low * (1 - tol) && last >= low) return { state: 'spring', low, high };
  if (last < low) return { state: 'abaixo-do-range', low, high };
  return { state: 'dentro-do-range', low, high };
}
