/**
 * Gestão de risco: o que o modelo faria em cada fase, e regras de invalidação.
 * A postura segue só a liquidez (mesma regra em todas as fases), como sustentaram os testes de 2015 a 2026.
 *
 * A postura é expressa em relação ao plano do próprio investidor:
 *  - ritmo de compra = múltiplo do aporte periódico planejado (1× = ritmo normal)
 *  - reserva de caixa = fatia do capital destinado ao BTC mantida fora, para extensões do range
 * Nunca há alavancagem nas regras do modelo.
 */
import type { WeeklyRow } from './indicators';
import { t } from '../i18n';
import { fmtNum, fmtUsd } from '../lib/format';
import type { PhasePoint } from './phases';
import type { ScoreResult } from './scoring';

export interface Posture {
  title: string;
  dcaMultiplier: number; // 0 = pausar compras
  cashReserve: [number, number]; // faixa em %
  profitTaking: string | null;
  leverage: 'nenhuma';
  bullets: string[];
}

export type RuleStatus = 'ativada' | 'proxima' | 'distante';

export interface InvalidationRule {
  id: string;
  kind: 'preço' | 'liquidez' | 'fluxos' | 'valuation';
  text: string;
  level?: number;
  status: RuleStatus;
  detail: string;
}

export interface KeyLevels {
  realized: number | null;
  lth: number | null;
  sth: number | null;
  ma200w: number | null;
  ma200d: number | null;
  plFloor: number;
  plFair: number;
  rangeLow: number | null;
  rangeHigh: number | null;
  /** piso estrutural da tese de acumulação: 85% do menor entre preço realizado e custo LTH */
  structuralFloor: number | null;
}

export function keyLevels(r: WeeklyRow): KeyLevels {
  const base = [r.realized, r.lth].filter((v): v is number => v != null);
  return {
    realized: r.realized,
    lth: r.lth,
    sth: r.sth,
    ma200w: r.ma200w,
    ma200d: r.ma200d,
    plFloor: r.plFloor,
    plFair: r.plFair,
    rangeLow: r.rangeLow,
    rangeHigh: r.rangeHigh,
    structuralFloor: base.length ? 0.85 * Math.min(...base) : null,
  };
}

export function posture(_p: PhasePoint, s: ScoreResult, _r: WeeklyRow): Posture {
  // Uma regra só, em todas as fases: o tamanho das compras e a parcela guardada seguem a nota de liquidez.
  // É a forma de uso que os testes de 2015 a 2026 sustentaram (dosar a exposição, não comprar e vender por fase).
  const liq = s.blocks.liquidez ?? 50;
  const rule = t(
    'A regra é a mesma em todas as fases: o tamanho das compras e a parcela guardada seguem a liquidez. A fase descreve o mercado, mas não muda a postura.',
    'The rule is the same in every phase: the size of purchases and the share kept in cash follow liquidity. The phase describes the market but does not change the stance.',
  );
  const noExit = t(
    'O modelo nunca vende tudo nem compra tudo de uma vez: se a parcela em BTC ficar acima da faixa, ele reduz aos poucos.',
    'The model never sells everything or buys everything at once: if the BTC share rises above the range, it trims gradually.',
  );
  if (liq < 40)
    return {
      title: t('Liquidez contra: posição menor', 'Liquidity against: smaller position'),
      dcaMultiplier: 0.5,
      cashReserve: [40, 50],
      profitTaking: null,
      leverage: 'nenhuma',
      bullets: [
        t(`A nota de liquidez está em ${fmtNum(liq, 0)}, abaixo de 40. O modelo compraria metade do valor normal de cada parcela (0,5×) e manteria 40–50% do dinheiro destinado ao BTC guardado.`, `The liquidity score is ${fmtNum(liq, 0)}, below 40. The model would buy half the normal installment (0.5×) and keep 40–50% of the money set aside for BTC in cash.`),
        rule,
        noExit,
      ],
    };
  if (liq < 60)
    return {
      title: t('Liquidez neutra: ritmo normal', 'Neutral liquidity: normal pace'),
      dcaMultiplier: 1,
      cashReserve: [25, 35],
      profitTaking: null,
      leverage: 'nenhuma',
      bullets: [
        t(`A nota de liquidez está em ${fmtNum(liq, 0)}, entre 40 e 60. O modelo compraria o valor normal de cada parcela (1×) e manteria 25–35% guardado.`, `The liquidity score is ${fmtNum(liq, 0)}, between 40 and 60. The model would buy the normal installment (1×) and keep 25–35% in cash.`),
        rule,
        noExit,
      ],
    };
  return {
    title: t('Liquidez a favor: posição maior', 'Liquidity in favor: larger position'),
    dcaMultiplier: 1.5,
    cashReserve: [10, 20],
    profitTaking: null,
    leverage: 'nenhuma',
    bullets: [
      t(`A nota de liquidez está em ${fmtNum(liq, 0)}, acima de 60. O modelo compraria 1,5× o valor normal de cada parcela e manteria só 10–20% guardado.`, `The liquidity score is ${fmtNum(liq, 0)}, above 60. The model would buy 1.5× the normal installment and keep only 10–20% in cash.`),
      rule,
      noExit,
    ],
  };
}

const status = (dist: number, near = 0.1): RuleStatus => (dist <= 0 ? 'ativada' : dist <= near ? 'proxima' : 'distante');

/** Regras que invalidam a leitura da fase atual, com status calculado */
export function invalidationRules(p: PhasePoint, s: ScoreResult, r: WeeklyRow, L: KeyLevels, distLimit = 2.6): InvalidationRule[] {
  const rules: InvalidationRule[] = [];
  const pctTxt = (x: number) => `${fmtNum(x * 100, 1)}%`;
  const liq = s.blocks.liquidez ?? 50;

  if (p.phase === 'acumulacao' || p.phase === 'transicao') {
    if (L.structuralFloor) {
      const dist = r.price / L.structuralFloor - 1;
      rules.push({
        id: 'piso',
        kind: 'preço',
        text: t(
          `Fechamento semanal abaixo de ${fmtUsd(L.structuralFloor)} (85% do menor entre preço realizado e custo LTH)`,
          `Weekly close below ${fmtUsd(L.structuralFloor)} (85% of the lower of realized price and LTH cost basis)`,
        ),
        level: L.structuralFloor,
        status: status(dist),
        detail: dist > 0 ? t(`Preço ${pctTxt(dist)} acima do nível`, `Price ${pctTxt(dist)} above the level`) : t('Nível perdido', 'Level lost'),
      });
    }
    const gli = r.gliMom13;
    const nfci = r.nfci;
    if (gli != null && nfci != null) {
      const on = gli < -3 && nfci > 0;
      const near = gli < -2 || nfci > -0.15;
      rules.push({
        id: 'macro',
        kind: 'liquidez',
        text: t(
          'Contração forte de liquidez com estresse: GLI caindo mais de 3% em 13 semanas e NFCI acima de 0',
          'Sharp liquidity contraction with stress: GLI down more than 3% in 13 weeks and NFCI above 0',
        ),
        status: on ? 'ativada' : near ? 'proxima' : 'distante',
        detail: t(`GLI ${fmtNum(gli, 1)}% em 13 sem.; NFCI ${fmtNum(nfci, 2)}`, `GLI ${fmtNum(gli, 1)}% over 13 weeks; NFCI ${fmtNum(nfci, 2)}`),
      });
    }
    if (r.etf30 != null || r.netflow30 != null) {
      const etf = r.etf30 ?? 0;
      const nf = r.netflow30 ?? 0;
      const on = etf < -50_000 && nf > 40_000;
      const near = etf < -30_000 || nf > 25_000;
      rules.push({
        id: 'fluxos',
        kind: 'fluxos',
        text: t(
          'Distribuição ativa: ETFs vendendo mais de 50 mil BTC em 30 dias e mais de 40 mil BTC entrando em corretoras',
          'Active distribution: ETFs selling more than 50,000 BTC in 30 days and more than 40,000 BTC flowing into exchanges',
        ),
        status: on ? 'ativada' : near ? 'proxima' : 'distante',
        detail: t(`ETFs ${fmtNum(etf, 0)} BTC; corretoras ${fmtNum(nf, 0)} BTC (30 dias)`, `ETFs ${fmtNum(etf, 0)} BTC; exchanges ${fmtNum(nf, 0)} BTC (30 days)`),
      });
    }
  }
  if (p.phase === 'markup') {
    if (L.sth) {
      const dist = r.price / L.sth - 1;
      rules.push({
        id: 'sth',
        kind: 'preço',
        text: t(
          `Dois fechamentos semanais abaixo do custo STH (${fmtUsd(L.sth)}) com liquidez abaixo de 45`,
          `Two weekly closes below the STH cost basis (${fmtUsd(L.sth)}) with liquidity below 45`,
        ),
        level: L.sth,
        status: dist <= 0 && liq < 45 ? 'ativada' : status(dist),
        detail: t(`Preço ${pctTxt(dist)} acima do custo STH; liquidez ${liq.toFixed(0)}`, `Price ${pctTxt(dist)} above the STH cost basis; liquidity ${liq.toFixed(0)}`),
      });
    }
    rules.push({
      id: 'liq',
      kind: 'liquidez',
      text: t('Bloco de liquidez abaixo de 40 (o motor do Markup desliga)', 'Liquidity block below 40 (the Markup engine shuts off)'),
      status: liq < 40 ? 'ativada' : liq < 48 ? 'proxima' : 'distante',
      detail: t(`Liquidez em ${liq.toFixed(0)}`, `Liquidity at ${liq.toFixed(0)}`),
    });
  }
  if (p.phase === 'markup' || p.phase === 'distribuicao') {
    const mvrv = r.mvrv ?? 0;
    rules.push({
      id: 'mvrv',
      kind: 'valuation',
      text:
        p.phase === 'markup'
          ? t(`MVRV acima de ${fmtNum(distLimit, 2)} (entrada em Distribuição)`, `MVRV above ${fmtNum(distLimit, 2)} (entering Distribution)`)
          : t('MVRV de volta abaixo de 2 com liquidez acima de 55 (topo não confirmado)', 'MVRV back below 2 with liquidity above 55 (top not confirmed)'),
      status:
        p.phase === 'markup'
          ? mvrv >= distLimit
            ? 'ativada'
            : mvrv >= distLimit - 0.3
              ? 'proxima'
              : 'distante'
          : mvrv < 2 && (s.blocks.liquidez ?? 0) > 55
            ? 'ativada'
            : mvrv < 2.2
              ? 'proxima'
              : 'distante',
      detail: `MVRV ${fmtNum(mvrv, 2)}`,
    });
  }
  return rules;
}
