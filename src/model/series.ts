/**
 * Utilidades de séries temporais. Todas as funções são puras e não olham para o futuro:
 * um valor na data d usa apenas observações com data <= d.
 */
import type { Pair } from '../data/types';

export const DAY = 86_400_000;
export const toTime = (d: string) => Date.parse(d.length === 10 ? d + 'T00:00:00Z' : d);
export const toISO = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => toISO(toTime(d) + n * DAY);

/** Índice do último elemento com data <= d (busca binária); -1 se não houver */
export function lastIndexAtOrBefore(dates: string[], d: string): number {
  let lo = 0;
  let hi = dates.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= d) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/** Série "as of": devolve o valor mais recente com data <= d, se não for mais velho que maxAgeDays */
export function asOf(pairs: Pair[], maxAgeDays = Infinity) {
  const dates = pairs.map((p) => p[0]);
  return (d: string): number | null => {
    const i = lastIndexAtOrBefore(dates, d);
    if (i < 0) return null;
    if (maxAgeDays !== Infinity && (toTime(d) - toTime(dates[i])) / DAY > maxAgeDays) return null;
    const v = pairs[i][1];
    return Number.isFinite(v) ? v : null;
  };
}

/**
 * Soma (ou média) dos valores numa janela de calendário (d − days, d].
 * Devolve null se a janela não tiver observações.
 */
export function windowAgg(pairs: Pair[], days: number, mode: 'sum' | 'mean' = 'sum') {
  const dates = pairs.map((p) => p[0]);
  const prefix = [0];
  for (const [, v] of pairs) prefix.push(prefix[prefix.length - 1] + (Number.isFinite(v) ? v : 0));
  return (d: string): number | null => {
    const hi = lastIndexAtOrBefore(dates, d);
    const lo = lastIndexAtOrBefore(dates, addDays(d, -days));
    const n = hi - lo;
    if (hi < 0 || n <= 0) return null;
    const s = prefix[hi + 1] - prefix[lo + 1];
    return mode === 'sum' ? s : s / n;
  };
}

/** Média móvel simples sobre um vetor; null até haver n pontos */
export function sma(values: (number | null)[], n: number): (number | null)[] {
  const out: (number | null)[] = [];
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v != null) {
      sum += v;
      count++;
    }
    if (i >= n) {
      const old = values[i - n];
      if (old != null) {
        sum -= old;
        count--;
      }
    }
    out.push(i >= n - 1 && count === n ? sum / n : null);
  }
  return out;
}

/** RSI de Wilder */
export function rsi(values: number[], n = 14): (number | null)[] {
  const out: (number | null)[] = [null];
  let up = 0;
  let dn = 0;
  for (let i = 1; i < values.length; i++) {
    const ch = values[i] - values[i - 1];
    const u = Math.max(ch, 0);
    const d = Math.max(-ch, 0);
    if (i <= n) {
      up += u / n;
      dn += d / n;
      out.push(i === n ? 100 - 100 / (1 + up / (dn || 1e-9)) : null);
    } else {
      up = (up * (n - 1) + u) / n;
      dn = (dn * (n - 1) + d) / n;
      out.push(100 - 100 / (1 + up / (dn || 1e-9)));
    }
  }
  return out;
}

/** Interpolação linear para nota 0–100: x100 recebe 100, x0 recebe 0 (funciona nos dois sentidos) */
export function linScore(x: number | null | undefined, x100: number, x0: number): number | null {
  if (x == null || !Number.isFinite(x)) return null;
  const s = (100 * (x - x0)) / (x100 - x0);
  return Math.max(0, Math.min(100, s));
}

/** Média ponderada que ignora entradas nulas e renormaliza os pesos */
export function weightedMean(items: { value: number | null; weight: number }[]): number | null {
  let s = 0;
  let w = 0;
  for (const it of items) {
    if (it.value == null || !Number.isFinite(it.value)) continue;
    s += it.value * it.weight;
    w += it.weight;
  }
  return w > 0 ? s / w : null;
}
