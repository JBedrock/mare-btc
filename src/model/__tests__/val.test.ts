import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runModel } from '../index';
import { runValidation, spearman } from '../validation';

const snap = JSON.parse(readFileSync(new URL('../../../public/data/snapshot.json', import.meta.url), 'utf8'));

describe('validação fora da amostra', () => {
  const m = runModel(snap);
  const v = runValidation(snap, m);
  it('spearman', () => {
    const x = Array.from({ length: 20 }, (_, i) => i);
    expect(spearman(x, x)).toBeCloseTo(1);
    expect(spearman(x, x.map((a) => -a))).toBeCloseTo(-1);
  });
  it('pesos calibrados somam 1', () => {
    expect(v.weights.reduce((a, w) => a + w.calibrated, 0)).toBeCloseTo(1);
  });
  it('métricas sem histórico ficam de fora da calibração', () => {
    expect(v.metrics.find((x) => x.key === 'etf30')!.calibrated).toBeNull();
  });
  it('o teste começa em 2021', () => {
    expect(v.oos.from >= '2021-01-01').toBe(true);
  });
});
