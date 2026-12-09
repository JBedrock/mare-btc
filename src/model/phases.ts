/**
 * Fases do mercado: Acumulação, Transição, Markup e Distribuição.
 *
 * 1) Cada semana recebe uma fase "bruta" por regras explícitas.
 * 2) Uma histerese exige confirmação (N semanas seguidas) antes de trocar de fase,
 *    exceto em extremos de MVRV, que trocam na hora.
 * 3) O filtro de liquidez é o princípio central: sem liquidez acima do limite,
 *    não existe Markup confirmado; o máximo é Transição.
 */
import { PHASE_RULES } from './config';
import { isEn, t } from '../i18n';
import type { WeeklyRow } from './indicators';
import type { CycleCtx } from './cycles';
import type { ScoreResult } from './scoring';

export type PhaseId = 'acumulacao' | 'transicao' | 'markup' | 'distribuicao';

const PHASES_PT: Record<PhaseId, { label: string; color: string; summary: string }> = {
  acumulacao: {
    label: 'Acumulação',
    color: '#3fb68b',
    summary: 'O preço está perto ou abaixo do que os investidores pagaram, em média, pelas suas moedas. Historicamente, os retornos seguintes foram os melhores do ciclo, mas a fase pode durar muitos meses.',
  },
  transicao: {
    label: 'Transição',
    color: '#d6a54a',
    summary: 'Sinais mistos: o preço saiu da zona de preço baixo ou perdeu a tendência de alta, mas a liquidez global ainda não confirma qual será a próxima fase.',
  },
  markup: {
    label: 'Markup',
    color: '#5b8def',
    summary: 'Tendência de alta sustentada: o dinheiro em circulação no mundo está crescendo e o preço está acima do que pagaram os compradores recentes.',
  },
  distribuicao: {
    label: 'Distribuição',
    color: '#e0605e',
    summary: 'Preço muito acima do custo médio: investidores antigos vendem com lucro e o risco de topo de ciclo é alto.',
  },
};

/** Explicação detalhada de cada fase, para a seção "Como ler" e o card de fase */
const PHASE_DETAIL_PT: Record<PhaseId, { what: string; enter: string; exit: string; posture: string; history: string }> = {
  acumulacao: {
    what: 'É a fase de fundo do ciclo. O preço está perto ou abaixo do que os investidores pagaram, em média, por suas moedas. Quem comprou caro já vendeu ou desistiu, e as moedas passam aos poucos para quem pretende segurar por anos. Costuma ser longa, lateral e desanimadora.',
    enter: 'MVRV abaixo de 1,3 (preço até 30% acima do custo médio de todas as moedas), ou preço abaixo do custo médio de quem comprou nos últimos 5 meses com o valuation favorável e perto do custo de quem segura há mais de 5 meses.',
    exit: 'Quando o preço recupera o custo médio dos compradores recentes e a média de 200 dias, o modelo passa para Transição. Se a liquidez global também estiver forte (nota 50 ou mais), passa direto para Markup.',
    posture: 'A postura não depende da fase: o modelo ajusta o tamanho das compras e da posição pela liquidez (0,5× e 40–50% guardado com liquidez fraca; 1× e 25–35% com liquidez neutra; 1,5× e 10–20% com liquidez forte), sem vender tudo de uma vez.',
    history: 'Set/2014 a dez/2015, jun/2018 a mai/2019, mai/2022 a mar/2023 e, em 2026, fev a abr, jun a ago e desde nov.',
  },
  transicao: {
    what: 'É a fase de sinais mistos entre duas fases claras. Pode ser a saída do fundo (o preço se recupera, mas a liquidez ainda não confirma a alta) ou o começo da queda depois de um topo (o preço perde a tendência, mas ainda não está barato). O painel diz qual das duas é pelo nome: "saindo da acumulação" ou "pós-topo".',
    enter: 'Tudo o que não se encaixa nas outras três fases. O caso mais comum: o preço está em tendência de alta, mas a nota de liquidez global está abaixo de 50. Por regra de prudência, sem liquidez a favor o modelo não confirma Markup.',
    exit: 'Vai para Markup quando a liquidez passa de 50 com o preço em alta. Vai para Acumulação quando o preço volta para perto do custo médio. Vai para Distribuição se o MVRV passar do limite de topo (o menor entre 2,6 e 80% do MVRV do topo anterior).',
    posture: 'A postura não depende da fase: o modelo ajusta o tamanho das compras e da posição pela liquidez (0,5× e 40–50% guardado com liquidez fraca; 1× e 25–35% com liquidez neutra; 1,5× e 10–20% com liquidez forte), sem vender tudo de uma vez.',
    history: 'Mai a out/2021 (pós-topo), fev a nov/2024 (alta sem liquidez suficiente para confirmar), set/2025 a fev/2026 (pós-topo da máxima de US$ 126 mil) e o repique de ago a nov/2026.',
  },
  markup: {
    what: 'É a fase de alta sustentada. O dinheiro em circulação no mundo está crescendo, os compradores recentes estão no lucro e as quedas são compradas. É quando a posição acumulada antes rende.',
    enter: 'Exige três coisas ao mesmo tempo: preço acima do custo médio de quem comprou nos últimos 5 meses, preço acima da média de 200 dias com essa média subindo, e nota de liquidez global de 50 ou mais. Depois de um topo, há uma exigência extra: o preço precisa estar a menos de 10% da máxima histórica, ou o mercado precisa ter passado pelo menos 26 semanas em Acumulação. Isso evita chamar de alta um repique no meio de um mercado de baixa.',
    exit: 'Volta para Transição se o preço passar duas semanas abaixo do custo dos compradores recentes com a liquidez caindo. Vai para Distribuição se o MVRV passar do limite de topo (o menor entre 2,6 e 80% do MVRV do topo anterior).',
    posture: 'A postura não depende da fase: o modelo ajusta o tamanho das compras e da posição pela liquidez (0,5× e 40–50% guardado com liquidez fraca; 1× e 25–35% com liquidez neutra; 1,5× e 10–20% com liquidez forte), sem vender tudo de uma vez.',
    history: 'Jun a out/2019, mai a dez/2020, dez/2023 a fev/2024, fev a mar/2025 e mai a set/2025.',
  },
  distribuicao: {
    what: 'É a fase de topo. O preço está muito acima do custo médio dos investidores, quem comprou há anos vende com lucro grande para quem chega atrasado, e o risco de uma queda longa é alto.',
    enter: 'MVRV acima do limite de topo: 2,6, ou 80% do MVRV do topo anterior se for menor, porque os topos vêm acontecendo com MVRV cada vez mais baixo. Também entra na janela de 480 a 620 dias depois do halving (onde caíram os últimos topos) com MVRV de pelo menos 1,8, ou com o preço muito caro e a liquidez perdendo força. Com MVRV acima de 3, a mudança é imediata.',
    exit: 'Vai para Transição (pós-topo) quando o preço perde a tendência. Volta para Markup se o MVRV cair abaixo de 2 com a liquidez ainda forte (topo não confirmado).',
    posture: 'A postura não depende da fase: o modelo ajusta o tamanho das compras e da posição pela liquidez (0,5× e 40–50% guardado com liquidez fraca; 1× e 25–35% com liquidez neutra; 1,5× e 10–20% com liquidez forte), sem vender tudo de uma vez.',
    history: 'Mai a set/2017, out/2017 a jan/2018, dez/2020 a mai/2021, out a nov/2021 e dez/2024.',
  },
};

const PHASES_EN: Record<PhaseId, { label: string; summary: string }> = {
  acumulacao: {
    label: 'Accumulation',
    summary: 'Price is near or below what investors paid, on average, for their coins. Historically, the returns that followed were the best of the cycle, but the phase can last many months.',
  },
  transicao: {
    label: 'Transition',
    summary: 'Mixed signals: price has left the low-price zone or lost its uptrend, but global liquidity does not yet confirm what the next phase will be.',
  },
  markup: {
    label: 'Markup',
    summary: 'Sustained uptrend: the money circulating in the world is growing and price is above what recent buyers paid.',
  },
  distribuicao: {
    label: 'Distribution',
    summary: 'Price far above the average cost: older holders sell at a profit and the risk of a cycle top is high.',
  },
};

const PHASE_DETAIL_EN: Record<PhaseId, { what: string; enter: string; exit: string; posture: string; history: string }> = {
  acumulacao: {
    what: 'The bottom phase of the cycle. Price is near or below what investors paid, on average, for their coins. Those who bought high have sold or given up, and coins slowly move to people who plan to hold for years. It tends to be long, sideways and discouraging.',
    enter: 'MVRV below 1.3 (price up to 30% above the average cost of all coins), or price below the average cost of those who bought in the last 5 months, with favorable valuation and close to the cost of those holding for more than 5 months.',
    exit: 'When price recovers the recent buyers’ average cost and the 200-day average, the model moves to Transition. If global liquidity is also strong (score 50 or more), it goes straight to Markup.',
    posture: 'The stance does not depend on the phase: the model sizes purchases and the position by liquidity (0.5× and 40–50% in cash with weak liquidity; 1× and 25–35% with neutral liquidity; 1.5× and 10–20% with strong liquidity), never selling everything at once.',
    history: 'Sep 2014 to Dec 2015, Jun 2018 to May 2019, May 2022 to Mar 2023 and, in 2026, Feb to Apr, Jun to Aug and since Nov.',
  },
  transicao: {
    what: 'The mixed-signal phase between two clear phases. It can be the exit from a bottom (price recovers, but liquidity does not yet confirm the rally) or the start of a decline after a top (price loses its trend but is not cheap yet). The dashboard tells which one by name: "leaving accumulation" or "post-top".',
    enter: 'Anything that does not fit the other three phases. The most common case: price is in an uptrend, but the global liquidity score is below 50. As a prudence rule, without supportive liquidity the model does not confirm Markup.',
    exit: 'Moves to Markup when liquidity rises above 50 with price rising. Moves to Accumulation when price returns close to the average cost. Moves to Distribution if MVRV rises above the top threshold (the lower of 2.6 and 80% of the previous top’s MVRV).',
    posture: 'The stance does not depend on the phase: the model sizes purchases and the position by liquidity (0.5× and 40–50% in cash with weak liquidity; 1× and 25–35% with neutral liquidity; 1.5× and 10–20% with strong liquidity), never selling everything at once.',
    history: 'May to Oct 2021 (post-top), Feb to Nov 2024 (rally without enough liquidity to confirm), Sep 2025 to Feb 2026 (post-top after the $126k high) and the Aug to Nov 2026 bounce.',
  },
  markup: {
    what: 'The sustained uptrend phase. The money circulating in the world is growing, recent buyers are in profit and dips get bought. This is when the position accumulated earlier pays off.',
    enter: 'Requires three things at once: price above the average cost of those who bought in the last 5 months, price above the 200-day average with that average rising, and a global liquidity score of 50 or more. After a top there is an extra requirement: price must be within 10% of the all-time high, or the market must have spent at least 26 weeks in Accumulation. This avoids calling a bear-market bounce a rally.',
    exit: 'Returns to Transition if price spends two weeks below the recent buyers’ cost with liquidity falling. Moves to Distribution if MVRV rises above the top threshold (the lower of 2.6 and 80% of the previous top’s MVRV).',
    posture: 'The stance does not depend on the phase: the model sizes purchases and the position by liquidity (0.5× and 40–50% in cash with weak liquidity; 1× and 25–35% with neutral liquidity; 1.5× and 10–20% with strong liquidity), never selling everything at once.',
    history: 'Jun to Oct 2019, May to Dec 2020, Dec 2023 to Feb 2024, Feb to Mar 2025 and May to Sep 2025.',
  },
  distribuicao: {
    what: 'The top phase. Price is far above investors’ average cost, long-time holders sell at large profits to latecomers, and the risk of a long decline is high.',
    enter: 'MVRV above the top threshold: 2.6, or 80% of the previous top’s MVRV if lower, because tops have been happening at ever lower MVRV. It also enters in the window 480 to 620 days after the halving (where recent tops fell) with MVRV of at least 1.8, or with a very expensive price while liquidity loses strength. With MVRV above 3, the change is immediate.',
    exit: 'Moves to Transition (post-top) when price loses its trend. Returns to Markup if MVRV falls below 2 while liquidity is still strong (top not confirmed).',
    posture: 'The stance does not depend on the phase: the model sizes purchases and the position by liquidity (0.5× and 40–50% in cash with weak liquidity; 1× and 25–35% with neutral liquidity; 1.5× and 10–20% with strong liquidity), never selling everything at once.',
    history: 'May to Sep 2017, Oct 2017 to Jan 2018, Dec 2020 to May 2021, Oct to Nov 2021 and Dec 2024.',
  },
};

const IDS: PhaseId[] = ['acumulacao', 'transicao', 'markup', 'distribuicao'];

/** Nome, cor e resumo de cada fase, no idioma atual */
export const PHASES = Object.fromEntries(
  IDS.map((id) => [
    id,
    {
      color: PHASES_PT[id].color,
      get label() {
        return t(PHASES_PT[id].label, PHASES_EN[id].label);
      },
      get summary() {
        return t(PHASES_PT[id].summary, PHASES_EN[id].summary);
      },
    },
  ]),
) as Record<PhaseId, { label: string; color: string; summary: string }>;

/** Explicação detalhada de cada fase, no idioma atual */
export const PHASE_DETAIL = Object.fromEntries(
  IDS.map((id) => {
    const pt = PHASE_DETAIL_PT[id];
    const en = PHASE_DETAIL_EN[id];
    return [
      id,
      {
        get what() {
          return t(pt.what, en.what);
        },
        get enter() {
          return t(pt.enter, en.enter);
        },
        get exit() {
          return t(pt.exit, en.exit);
        },
        get posture() {
          return t(pt.posture, en.posture);
        },
        get history() {
          return t(pt.history, en.history);
        },
      },
    ];
  }),
) as Record<PhaseId, { what: string; enter: string; exit: string; posture: string; history: string }>;

export interface PhaseCheck {
  phase: PhaseId;
  reasons: string[];
}

/** Fase bruta de uma semana, com os motivos que a definiram */
export type PhaseRules = typeof PHASE_RULES;
export interface PhaseOptions {
  rules?: PhaseRules;
  /** contexto de ciclo da semana (topo anterior e relógio do halving) */
  cycle?: CycleCtx;
  /** qual relógio usar: janelas fixas (modelo atual), só ciclos anteriores (teste honesto) ou nenhum */
  clock?: 'fixed' | 'honest' | 'off';
  /** usar o custo médio de holders (LTH/STH); a validação fora da amostra desliga, pois esses dados não existiam antes de 2023 */
  useHolderCost?: boolean;
}

export function rawPhase(row: WeeklyRow, s: ScoreResult, opts: PhaseOptions = {}): PhaseCheck {
  const holders = opts.useHolderCost ?? true;
  const liq = s.blocks.liquidez ?? 50;
  const val = s.blocks.valuation ?? 50;
  const mvrv = row.mvrv ?? 1.5;
  const aboveSth = holders && row.priceToSth != null ? row.priceToSth >= 1 : row.ma200d != null && row.price > row.ma200d;
  const aboveTrend = row.ma200d != null && row.price > row.ma200d;
  const trendRising = (row.ma200dSlope ?? 0) > 0;
  // valuation favorável e ainda perto do custo dos holders de longo prazo
  const nearLth = holders && row.priceToLth != null ? row.priceToLth < 1.5 : mvrv < 1.6;
  const R = opts.rules ?? PHASE_RULES;
  const f = (v: number, d = 2) => (isEn() ? v.toFixed(d) : v.toFixed(d).replace('.', ','));

  // limite de Distribuição: o menor entre o fixo e uma fração do MVRV no topo anterior (os topos vêm caindo)
  const prevTop = opts.cycle?.prevTopMvrv ?? null;
  const distLimit = prevTop != null ? Math.min(R.mvrvDistribution, R.mvrvTopFactor * prevTop) : R.mvrvDistribution;
  if (mvrv >= distLimit)
    return {
      phase: 'distribuicao',
      reasons: [
        distLimit < R.mvrvDistribution
          ? t(
              `MVRV em ${f(mvrv)}, acima de ${f(distLimit)}: 80% do MVRV do topo anterior (${f(prevTop ?? 0)}). Os topos vêm acontecendo com MVRV cada vez menor`,
              `MVRV at ${f(mvrv)}, above ${f(distLimit)}: 80% of the previous top’s MVRV (${f(prevTop ?? 0)}). Tops have been happening at ever lower MVRV`,
            )
          : t(
              `MVRV em ${f(mvrv)}: o preço está ${f(mvrv)} vezes o custo médio de todas as moedas, acima do limite de ${f(R.mvrvDistribution, 1)} que marcou topos`,
              `MVRV at ${f(mvrv)}: price is ${f(mvrv)} times the average cost of all coins, above the ${f(R.mvrvDistribution, 1)} threshold that marked tops`,
            ),
      ],
    };
  // relógio do halving: na janela em que os últimos topos aconteceram, com MVRV ainda alto
  const clock = opts.clock ?? 'fixed';
  const inWindow = clock === 'fixed' ? opts.cycle?.inFixedTopWindow : clock === 'honest' ? opts.cycle?.inHonestTopWindow : false;
  if (inWindow && mvrv >= R.clockMinMvrv)
    return {
      phase: 'distribuicao',
      reasons: [
        t(
          `${opts.cycle?.daysSinceHalving} dias depois do halving, na janela em que os últimos topos aconteceram, com MVRV ainda alto (${f(mvrv)})`,
          `${opts.cycle?.daysSinceHalving} days after the halving, in the window where recent tops happened, with MVRV still high (${f(mvrv)})`,
        ),
      ],
    };
  if (val < 25 && liq < 45)
    return {
      phase: 'distribuicao',
      reasons: [t('Preço muito acima do custo médio dos investidores, com a liquidez global perdendo força', 'Price far above investors’ average cost, with global liquidity losing strength')],
    };
  if (mvrv < R.mvrvAccumulation)
    return {
      phase: 'acumulacao',
      reasons: [
        t(
          `MVRV em ${f(mvrv)}: o preço está ${mvrv < 1 ? 'abaixo do' : 'perto do'} custo médio de todas as moedas (limite da regra: ${f(R.mvrvAccumulation, 1)})`,
          `MVRV at ${f(mvrv)}: price is ${mvrv < 1 ? 'below' : 'close to'} the average cost of all coins (rule threshold: ${f(R.mvrvAccumulation, 1)})`,
        ),
      ],
    };
  if (!aboveSth && val >= 60 && nearLth)
    return {
      phase: 'acumulacao',
      reasons: [t('Preço abaixo do custo médio de quem comprou nos últimos 5 meses, com valuation favorável', 'Price below the average cost of those who bought in the last 5 months, with favorable valuation')],
    };
  if (aboveSth && aboveTrend && trendRising && liq >= R.liquidityGate)
    return {
      phase: 'markup',
      reasons: [
        t('Preço acima do custo médio de quem comprou nos últimos 5 meses e da média de 200 dias, com a média subindo', 'Price above the average cost of those who bought in the last 5 months and above the rising 200-day average'),
        t(`Nota de liquidez global em ${liq.toFixed(0)}, acima do mínimo de ${R.liquidityGate} exigido para fase de alta`, `Global liquidity score at ${liq.toFixed(0)}, above the minimum of ${R.liquidityGate} required for an uptrend phase`),
      ],
    };
  const reasons: string[] = [];
  if (aboveSth && aboveTrend && liq < R.liquidityGate)
    reasons.push(
      t(
        `Preço em tendência de alta, mas a nota de liquidez global (${liq.toFixed(0)}) está abaixo do mínimo de ${R.liquidityGate} para confirmar a fase de alta`,
        `Price in an uptrend, but the global liquidity score (${liq.toFixed(0)}) is below the minimum of ${R.liquidityGate} needed to confirm the uptrend phase`,
      ),
    );
  if (!aboveSth) reasons.push(t('Preço abaixo do custo médio de quem comprou nos últimos 5 meses', 'Price below the average cost of those who bought in the last 5 months'));
  if (!aboveTrend) reasons.push(t('Preço abaixo da média de 200 dias', 'Price below the 200-day average'));
  else if (!trendRising) reasons.push(t('Média de 200 dias ainda caindo', '200-day average still falling'));
  return { phase: 'transicao', reasons };
}

export interface PhasePoint extends PhaseCheck {
  date: string;
  raw: PhaseId;
  since: string; // data de início da fase atual
  previous: PhaseId | null; // fase anterior (útil para dizer se a transição é de alta ou de baixa)
}

/**
 * Aplica as regras com memória:
 * 1) histerese: só troca de fase após `confirmWeeks` semanas seguidas com a nova fase bruta
 *    (extremos de MVRV trocam na hora);
 * 2) filtro pós-topo: depois de um topo (Distribuição ou queda de mais de 30% desde a máxima), Markup só é aceito com o preço perto da máxima
 *    histórica ou depois de um período mínimo de Acumulação. Caso contrário, vira Transição.
 */
export function applyHysteresis(rows: WeeklyRow[], checks: PhaseCheck[], opts: { postTopFilter?: boolean; rules?: PhaseRules } = {}): PhasePoint[] {
  const usePostTop = opts.postTopFilter ?? true;
  const out: PhasePoint[] = [];
  let current: PhaseId = checks[0]?.phase ?? 'transicao';
  let since = rows[0]?.date ?? '';
  let previous: PhaseId | null = null;
  let pending: PhaseId | null = null;
  let streak = 0;
  let afterTop = current === 'distribuicao';
  let accWeeks = 0;
  let taggedAth = '';
  const R = opts.rules ?? PHASE_RULES;
  checks.forEach((c0, i) => {
    let c = c0;
    const row = rows[i];
    // um topo também se confirma quando o preço cai mais de 30% desde uma máxima histórica
    if (row.drawdown < R.postTopDrawdown && row.athDate !== taggedAth) {
      taggedAth = row.athDate;
      afterTop = true;
      accWeeks = 0;
    }
    if (usePostTop && c.phase === 'markup' && afterTop) {
      const nearAth = row.drawdown != null && row.drawdown > R.postTopNearAth;
      if (nearAth || accWeeks >= R.postTopMinAccumulationWeeks) afterTop = false;
      else
        c = {
          phase: 'transicao',
          reasons: [
            ...c.reasons.filter((r) => !r.startsWith('Nota de liquidez') && !r.startsWith('Global liquidity score')),
            t(
              `Repique depois de um topo: o preço está ${Math.round(Math.abs(row.drawdown * 100))}% abaixo da máxima e o mercado passou só ${accWeeks} semanas em acumulação desde o topo (a regra pede ${R.postTopMinAccumulationWeeks}). Por isso o modelo não trata a alta como Markup`,
              `Bounce after a top: price is ${Math.round(Math.abs(row.drawdown * 100))}% below the high and the market spent only ${accWeeks} weeks in accumulation since the top (the rule requires ${R.postTopMinAccumulationWeeks}). That is why the model does not treat the rally as Markup`,
            ),
          ],
        };
    }
    const mvrv = row.mvrv ?? 1.5;
    const immediate =
      (c.phase === 'distribuicao' && mvrv >= R.mvrvDistributionImmediate) || (c.phase === 'acumulacao' && mvrv <= R.mvrvAccumulationImmediate);
    if (c.phase === current) {
      pending = null;
      streak = 0;
    } else {
      streak = pending === c.phase ? streak + 1 : 1;
      pending = c.phase;
      if (immediate || streak >= R.confirmWeeks) {
        previous = current;
        current = c.phase;
        since = row.date;
        pending = null;
        streak = 0;
      }
    }
    if (current === 'distribuicao') {
      afterTop = true;
      accWeeks = 0;
      taggedAth = row.athDate;
    }
    if (current === 'acumulacao' && afterTop) accWeeks++;
    out.push({ date: row.date, phase: current, raw: c.phase, reasons: c.reasons, since, previous });
  });
  return out;
}

/** Descrição da transição conforme a fase anterior */
export function transitionLabel(p: PhasePoint): string {
  if (p.phase !== 'transicao') return PHASES[p.phase].label;
  if (p.previous === 'acumulacao') return t('Transição (saindo da acumulação)', 'Transition (leaving accumulation)');
  if (p.previous === 'markup' || p.previous === 'distribuicao') return t('Transição (pós-topo)', 'Transition (post-top)');
  return PHASES.transicao.label;
}
