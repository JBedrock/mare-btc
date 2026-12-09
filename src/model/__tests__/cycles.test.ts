import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { runModel } from '../index';
import { cycleReport, honestWindows, runCycleStrategies } from '../cycles';

const snap = JSON.parse(readFileSync('public/data/snapshot.json', 'utf8'));

describe('ciclos', () => {
  const rep = cycleReport(snap);
  test('encontra os topos e fundos conhecidos', () => {
    expect(rep.cycles.map((c) => c.top.date.slice(0, 7))).toEqual(['2013-12', '2017-12', '2021-11', '2025-10']);
    expect(rep.cycles.slice(0, 3).map((c) => c.bottom.date.slice(0, 7))).toEqual(['2015-01', '2018-12', '2022-11']);
    expect(rep.cycles[3].bottom.provisional).toBe(true);
  });
  test('relógio honesto usa só ciclos anteriores', () => {
    expect(honestWindows(rep, '2012-11-28')).toBeNull();
    const w = honestWindows(rep, '2016-07-09')!;
    expect(w.sellFrom).toBeCloseTo(371 - 50, 0);
  });
  test('o modelo marca Distribuição perto do topo de 2025 (limite relativo + relógio do halving)', () => {
    const m = runModel(snap);
    const near = m.rows.map((r, i) => ({ d: r.date, p: m.phases[i].phase })).filter((x) => x.d >= '2025-07-01' && x.d <= '2025-11-15');
    expect(near.some((x) => x.p === 'distribuicao')).toBe(true);
  });
  test('estratégias: a referência perfeita é o teto e ninguém usa dinheiro que não tem', () => {
    const m = runModel(snap);
    const S = runCycleStrategies(m.rows, rep, '2015-01-01');
    const perfect = S.find((s) => s.id === 'perfeito')!;
    for (const s of S) {
      expect(s.finalValue).toBeGreaterThan(0);
      if (s.id !== 'perfeito') expect(s.multiple).toBeLessThan(perfect.multiple);
    }
  });
});
