import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../data/types';
import { BLOCKS, METRICS } from '../config';
import { detectStructure } from '../indicators';
import { runModel } from '../index';
import { applyHysteresis } from '../phases';
import { linScore, rsi, sma, weightedMean, windowAgg } from '../series';

const snap = JSON.parse(readFileSync(new URL('../../../public/data/snapshot.json', import.meta.url), 'utf8')) as Snapshot;

describe('séries', () => {
  it('linScore interpola e limita a 0–100 nos dois sentidos', () => {
    expect(linScore(0.9, 0.9, 3.2)).toBe(100);
    expect(linScore(3.2, 0.9, 3.2)).toBe(0);
    expect(linScore(10, 0.9, 3.2)).toBe(0);
    expect(linScore(2, 0, 4)).toBe(50);
    expect(linScore(null, 0, 1)).toBeNull();
  });
  it('weightedMean ignora nulos e renormaliza', () => {
    expect(weightedMean([{ value: 80, weight: 1 }, { value: null, weight: 3 }])).toBe(80);
    expect(weightedMean([{ value: null, weight: 1 }])).toBeNull();
  });
  it('sma e rsi', () => {
    expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]);
    const up = rsi(Array.from({ length: 30 }, (_, i) => i), 14);
    expect(up[29]).toBeGreaterThan(99);
  });
  it('windowAgg soma apenas a janela', () => {
    const f = windowAgg([['2024-01-01', 1], ['2024-01-10', 2], ['2024-02-01', 4]], 30);
    expect(f('2024-01-15')).toBe(3);
    expect(f('2024-02-05')).toBe(6);
  });
});

describe('configuração', () => {
  it('pesos dos blocos somam 1', () => {
    expect(BLOCKS.reduce((a, b) => a + b.weight, 0)).toBeCloseTo(1);
  });
  it('toda métrica pertence a um bloco existente', () => {
    for (const m of METRICS) expect(BLOCKS.some((b) => b.id === m.block)).toBe(true);
  });
});

describe('estrutura', () => {
  const base = Array.from({ length: 45 }, (_, i) => 100 + (i % 5));
  it('detecta spring: perfura o suporte e volta', () => {
    const c = [...base, 101, 95, 96, 99, 101, 102];
    expect(detectStructure(c, c.length - 1).state).toBe('spring');
  });
  it('detecta rompimento', () => {
    const c = [...base, 101, 102, 103, 104, 105, 110];
    expect(detectStructure(c, c.length - 1).state).toBe('rompimento');
  });
  it('detecta perda do range', () => {
    const c = [...base, 101, 99, 97, 95, 93, 90];
    expect(detectStructure(c, c.length - 1).state).toBe('abaixo-do-range');
  });
});

describe('histerese de fases', () => {
  it('exige duas semanas para trocar de fase', () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({ date: `2024-01-0${i + 1}`, mvrv: 1.8 })) as never[];
    const checks = ['transicao', 'markup', 'transicao', 'markup', 'markup'].map((phase) => ({ phase, reasons: [] })) as never[];
    const out = applyHysteresis(rows, checks).map((p) => p.phase);
    expect(out).toEqual(['transicao', 'transicao', 'transicao', 'transicao', 'markup']);
  });
});

describe('modelo com o snapshot real', () => {
  const m = runModel(snap);
  it('produz score entre 0 e 100 e uma fase', () => {
    expect(m.latest.score.total).toBeGreaterThanOrEqual(0);
    expect(m.latest.score.total).toBeLessThanOrEqual(100);
    expect(['acumulacao', 'transicao', 'markup', 'distribuicao']).toContain(m.latest.phase.phase);
  });
  it('gera as três seções do texto de posicionamento', () => {
    expect(m.narrative.scenarios.length).toBe(3);
    expect(m.narrative.scenarios[0].kind).toBe('base');
    expect(m.narrative.invalidations.length).toBeGreaterThan(0);
    expect(m.narrative.ifInvalidated.length).toBeGreaterThan(0);
    expect(m.narrative.disclaimer).toMatch(/Não é recomendação/);
  });
  it('não há NaN no texto', () => {
    expect(JSON.stringify(m.narrative)).not.toMatch(/NaN|undefined/);
  });
  it('filtro pós-topo remove o falso Markup de set/2026 e reduz falsos sinais', () => {
    expect(m.phases.filter((p) => p.date >= '2026-09-01' && p.date <= '2026-10-31').some((p) => p.phase === 'markup')).toBe(false);
    expect(m.backtest.falseMarkups.length).toBeLessThan(m.backtestNoFilter.falseMarkups.length);
  });
  it('backtest: notas altas tiveram retornos melhores que notas baixas', () => {
    const hi = m.backtest.byBand.find((b) => b.id === '60-75')!.median.r52 ?? 0;
    const lo = m.backtest.byBand.find((b) => b.id === '30-45')!.median.r52 ?? 0;
    expect(hi).toBeGreaterThan(lo);
  });
  it('fases históricas plausíveis', () => {
    const at = (d: string) => m.phases.find((p) => p.date >= d)!.phase;
    expect(at('2022-12-01')).toBe('acumulacao'); // fundo de 2022
    expect(at('2018-12-15')).toBe('acumulacao'); // fundo de 2018
    expect(['distribuicao', 'markup']).toContain(at('2021-03-20')); // euforia de 2021
  });
});
