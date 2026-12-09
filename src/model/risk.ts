/**
 * Gestão de risco: o que o modelo faria em cada fase, e regras de invalidação.
 * Os textos são escritos em primeira pessoa: descrevem o plano pessoal do autor, não uma recomendação ao leitor.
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

export function posture(p: PhasePoint, s: ScoreResult, r: WeeklyRow): Posture {
  const liq = s.blocks.liquidez ?? 50;
  const mvrv = r.mvrv ?? 1.5;
  switch (p.phase) {
    case 'acumulacao': {
      if (liq < 40) {
        return {
          title: t('Compra gradual, com dinheiro guardado', 'Gradual buying, with cash aside'),
          dcaMultiplier: 1,
          cashReserve: [40, 50],
          profitTaking: null,
          leverage: 'nenhuma',
          bullets: [
            t('O modelo compraria em parcelas, no ritmo normal do plano (1×), sem tentar acertar o fundo.', 'The model would buy in installments, at the plan’s normal pace (1×), without trying to time the bottom.'),
            t(
              'O modelo deixaria 40–50% do dinheiro destinado ao BTC guardado: com liquidez fraca, a queda pode se alongar.',
              'The model would keep 40–50% of the money set aside for BTC in cash: with weak liquidity, the decline can drag on.',
            ),
            t(
              'Compras extras só aconteceriam se o preço tocasse os pisos da rede (custo dos holders de longo prazo, preço realizado).',
              'Extra purchases would only happen if price touched the network floors (long-term holder cost basis, realized price).',
            ),
          ],
        };
      }
      if (liq < 55)
        return {
          title: t('Compra um pouco mais rápida', 'Slightly faster buying'),
          dcaMultiplier: 1.25,
          cashReserve: [30, 40],
          profitTaking: null,
          leverage: 'nenhuma',
          bullets: [
            t('O modelo aumentaria um pouco o valor das parcelas (cerca de 1,25× o plano).', 'The model would slightly increase installments (about 1.25× the plan).'),
            t('O modelo manteria 30–40% guardado até a liquidez confirmar que está crescendo.', 'The model would keep 30–40% in cash until liquidity confirms it is growing.'),
          ],
        };
      return {
        title: t('Compra mais forte', 'Stronger buying'),
        dcaMultiplier: 1.5,
        cashReserve: [15, 25],
        profitTaking: null,
        leverage: 'nenhuma',
        bullets: [
          t('Preço baixo e liquidez crescendo: foi a combinação mais favorável no passado.', 'Low price and growing liquidity: historically the most favorable combination.'),
          t('O modelo aceleraria as parcelas (até 1,5× o plano) e manteria 15–25% guardado para imprevistos.', 'The model would speed up installments (up to 1.5× the plan) and keep 15–25% in cash for the unexpected.'),
        ],
      };
    }
    case 'transicao': {
      const postTop = p.previous === 'markup' || p.previous === 'distribuicao';
      if (postTop)
        return {
          title: t('Postura defensiva', 'Defensive stance'),
          dcaMultiplier: 0.25,
          cashReserve: [50, 70],
          profitTaking: t('O modelo terminaria as vendas parciais planejadas, aproveitando as altas.', 'The model would finish the planned partial sales, using rallies.'),
          leverage: 'nenhuma',
          bullets: [
            t('O modelo compraria o mínimo: a alta acabou e o preço ainda não está barato.', 'The model would buy the minimum: the rally is over and price is not cheap yet.'),
            t('O modelo guardaria bastante dinheiro para a próxima fase de acumulação.', 'The model would keep plenty of cash for the next accumulation phase.'),
          ],
        };
      return {
        title: t('Manter a posição e comprar menos', 'Hold the position, buy less'),
        dcaMultiplier: 0.75,
        cashReserve: [30, 45],
        profitTaking: null,
        leverage: 'nenhuma',
        bullets: [
          t('O modelo manteria o que já comprou e reduziria o valor das parcelas.', 'The model would keep what it has bought and reduce installments.'),
          t('Só voltaria a acelerar quando a nota de liquidez passasse de 50.', 'It would only speed up again once the liquidity score rose above 50.'),
        ],
      };
    }
    case 'markup':
      return {
        title: t('Manter e comprar só nas quedas', 'Hold, buy only on dips'),
        dcaMultiplier: 0.5,
        cashReserve: [20, 35],
        profitTaking: mvrv > 2 ? t('MVRV acima de 2: o modelo deixaria pronto um plano de vendas parciais.', 'MVRV above 2: the model would have a partial selling plan ready.') : null,
        leverage: 'nenhuma',
        bullets: [
          t(
            'O modelo manteria a posição e só compraria quando o preço caísse até o custo médio dos compradores recentes.',
            'The model would hold the position and only buy when price dropped to the recent buyers’ average cost.',
          ),
          t('Os níveis de venda parcial seriam definidos antes (por exemplo, por faixas de MVRV).', 'Partial selling levels would be set in advance (for example, by MVRV bands).'),
        ],
      };
    case 'distribuicao':
      return {
        title: t('Venda em etapas, sem compras', 'Selling in steps, no buying'),
        dcaMultiplier: 0,
        cashReserve: [50, 80],
        profitTaking: t(
          'O modelo venderia uma parte em etapas (por exemplo, 10–20% da posição a cada alta de 0,25 no MVRV acima do limite de topo).',
          'The model would sell part of the position in steps (for example, 10–20% for every 0.25 rise in MVRV above the top threshold).',
        ),
        leverage: 'nenhuma',
        bullets: [
          t('O modelo pararia de comprar: o preço está na faixa que marcou topos anteriores.', 'The model would stop buying: price is in the range that marked previous tops.'),
          t('O modelo refaria o caixa para a próxima fase de acumulação.', 'The model would rebuild cash for the next accumulation phase.'),
        ],
      };
  }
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
