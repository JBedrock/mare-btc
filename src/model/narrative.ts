/**
 * Gerador do texto de posicionamento, em português e inglês.
 *
 * O texto é montado por regras a partir da saída do modelo. Todo número citado vem dos dados.
 * A parte de ação descreve, no condicional, o que as regras do modelo fariam. Não é recomendação ao leitor.
 */
import type { BlockId } from './config';
import type { LiquidityOutlook } from './index';
import type { WeeklyRow } from './indicators';
import { PHASES, transitionLabel, type PhasePoint } from './phases';
import type { InvalidationRule, KeyLevels, Posture } from './risk';
import type { ScoreResult } from './scoring';
import { isEn, t } from '../i18n';
import { fmtNum } from '../lib/format';

export interface Scenario {
  kind: 'base' | 'alta' | 'baixa';
  title: string;
  body: string;
  meaning: string;
  signals: string[];
}

export interface Narrative {
  plain: { oneLine: string; sections: { title: string; text: string }[] };
  blockReadings: Record<BlockId, string>;
  scoreMeaning: string;
  headline: string;
  summary: string;
  context: string[];
  scenarios: Scenario[];
  invalidationIntro: string;
  invalidations: InvalidationRule[];
  ifInvalidated: { title: string; steps: string[] }[];
  watchlist: string[];
  disclaimer: string;
}

interface Input {
  asOf: string;
  latest: { row: WeeklyRow; score: ScoreResult; phase: PhasePoint; band: { label: string } };
  levels: KeyLevels;
  posture: Posture;
  invalidation: InvalidationRule[];
  liquidity: LiquidityOutlook;
  /** limite de MVRV para Distribuição na data (o menor entre 2,6 e 80% do MVRV do topo anterior) */
  distLimit: number;
}

// ---------------------------------------------------------------- formatação
export const usdK = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v >= 1_000_000) return isEn() ? `$${fmtNum(v / 1e6, 2)} million` : `US$ ${fmtNum(v / 1e6, 2)} milhões`;
  if (v >= 10_000) return isEn() ? `$${fmtNum(v / 1000, 1)}k` : `US$ ${fmtNum(v / 1000, 1)} mil`;
  return isEn() ? `$${fmtNum(v, 0)}` : `US$ ${fmtNum(v, 0)}`;
};
const pct = (v: number | null | undefined, d = 1) => (v == null ? '—' : `${v > 0 ? '+' : ''}${fmtNum(v, d)}%`);
const num = (v: number | null | undefined, d = 2) => (v == null ? '—' : fmtNum(v, d));
const int = (v: number | null | undefined) => (v == null ? '—' : fmtNum(Math.abs(v), 0));
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthYear = (iso: string) => {
  const [y, m] = iso.split('-').map(Number);
  return isEn() ? `${MONTHS[m - 1]} ${y}` : `${MESES[m - 1]} de ${y}`;
};
export const dayMonth = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isEn() ? `${MONTHS[m - 1]} ${d}, ${y}` : `${d} de ${MESES[m - 1]} de ${y}`;
};
const mult = (x: number) => `${fmtNum(x, x % 1 ? 2 : 0)}×`;

/** Nomes dos níveis em linguagem simples */
const names = () => ({
  realized: t('preço médio pago por todas as moedas (preço realizado)', 'average price paid for all coins (realized price)'),
  lth: t('preço médio de quem segura BTC há mais de 5 meses', 'average cost of those holding BTC for more than 5 months'),
  sth: t('preço médio de quem comprou nos últimos 5 meses', 'average cost of those who bought in the last 5 months'),
  ma200w: t('média de preço das últimas 200 semanas', 'average price of the last 200 weeks'),
  plFloor: t('piso da tendência de longo prazo (Power Law)', 'floor of the long-term trend (Power Law)'),
  rangeLow: t('fundo do intervalo dos últimos meses', 'bottom of the range of recent months'),
  rangeHigh: t('topo do intervalo dos últimos meses', 'top of the range of recent months'),
  floor: t('nível que invalida a tese de fundo', 'level that invalidates the bottom thesis'),
});

interface Level {
  name: string;
  value: number;
}

function splitLevels(L: KeyLevels, price: number) {
  const N = names();
  const all: Level[] = [
    { name: N.realized, value: L.realized ?? NaN },
    { name: N.lth, value: L.lth ?? NaN },
    { name: N.sth, value: L.sth ?? NaN },
    { name: N.ma200w, value: L.ma200w ?? NaN },
    { name: N.plFloor, value: L.plFloor },
    { name: N.rangeLow, value: L.rangeLow ?? NaN },
    { name: N.rangeHigh, value: L.rangeHigh ?? NaN },
  ].filter((l) => Number.isFinite(l.value));
  return {
    supports: all.filter((l) => l.value < price).sort((a, b) => b.value - a.value),
    resistances: all.filter((l) => l.value >= price).sort((a, b) => a.value - b.value),
  };
}

// ---------------------------------------------------------------- leituras por bloco
function blockReadings(r: WeeklyRow, s: ScoreResult): Record<BlockId, string> {
  const b = s.blocks;
  const liq = b.liquidez ?? 50;
  const comp = b.competicao ?? 50;
  const val = b.valuation ?? 50;
  const flo = b.fluxos ?? 50;
  const est = b.estrutura ?? 50;
  const STRUCT: Record<string, string> = {
    spring: t(
      'o preço caiu abaixo do fundo do intervalo dos últimos meses e já voltou para dentro dele, padrão que costuma aparecer no fim de quedas',
      'price dropped below the bottom of the recent range and has already come back inside it, a pattern that often appears at the end of declines',
    ),
    rompimento: t('o preço rompeu o topo do intervalo dos últimos meses, sinal de força', 'price broke above the top of the recent range, a sign of strength'),
    'abaixo-do-range': t(
      'o preço caiu abaixo do intervalo em que oscilava nos últimos meses; ainda não dá para saber se é o fundo ou mais queda',
      'price fell below the range it traded in over recent months; it is not yet clear whether this is the bottom or a further decline',
    ),
    'dentro-do-range': t('o preço segue dentro do intervalo dos últimos meses', 'price remains within the range of recent months'),
    indefinido: t('ainda não há um intervalo de preço bem definido', 'there is no well-defined price range yet'),
  };
  const hyUp = (r.hyChg13 ?? 0) >= 0;
  return {
    liquidez:
      (liq >= 55
        ? t('O dinheiro em circulação no mundo está crescendo, o que costuma ajudar o BTC. ', 'The money circulating in the world is growing, which usually helps BTC. ')
        : liq >= 40
          ? t('O dinheiro em circulação no mundo está estável. ', 'The money circulating in the world is stable. ')
          : t(
              'O dinheiro em circulação no mundo não está crescendo e o crédito ficou mais caro. Isso costuma segurar altas do BTC. ',
              'The money circulating in the world is not growing and credit has become more expensive. This tends to hold back BTC rallies. ',
            )) +
      t(
        `Em 3 meses: liquidez global ${pct(r.gliMom13)}; juro extra de empresas arriscadas ${hyUp ? 'subiu' : 'caiu'} ${num(Math.abs(r.hyChg13 ?? 0))} ponto.`,
        `Over 3 months: global liquidity ${pct(r.gliMom13)}; the extra yield on risky corporate debt ${hyUp ? 'rose' : 'fell'} ${num(Math.abs(r.hyChg13 ?? 0))} point.`,
      ),
    competicao:
      (comp >= 55
        ? t('A renda fixa americana rende pouco e o dólar está fraco: pouca concorrência pelo dinheiro. ', 'US bonds yield little and the dollar is weak: little competition for capital. ')
        : comp >= 40
          ? t('A concorrência da renda fixa e do dólar está normal. ', 'Competition from bonds and the dollar is normal. ')
          : t(
              'A renda fixa americana rende bem e o dólar está se fortalecendo: os dois disputam o dinheiro que poderia ir para o BTC. ',
              'US bonds yield well and the dollar is strengthening: both compete for money that could go to BTC. ',
            )) +
      t(`Título de 3 meses: ${num(r.tbill)}% ao ano. Dólar: ${pct(r.dxyChg13)} em 3 meses.`, `3-month T-bill: ${num(r.tbill)}% a year. Dollar: ${pct(r.dxyChg13)} over 3 months.`),
    valuation:
      (val >= 65
        ? t('O BTC está barato em relação ao que os investidores pagaram por ele. ', 'BTC is cheap relative to what investors paid for it. ')
        : val >= 45
          ? t('O BTC está a um preço razoável em relação ao que os investidores pagaram. ', 'BTC is reasonably priced relative to what investors paid. ')
          : t('O BTC está caro em relação ao que os investidores pagaram. ', 'BTC is expensive relative to what investors paid. ')) +
      t(
        `O preço é ${num(r.mvrv)} vez o preço médio de todas as moedas${(r.mvrv ?? 1) < 1 ? ': em média, quem tem BTC está no prejuízo' : ''}.`,
        `Price is ${num(r.mvrv)} times the average price of all coins${(r.mvrv ?? 1) < 1 ? ': on average, holders are at a loss' : ''}.`,
      ),
    fluxos:
      (flo >= 60
        ? t('Há mais compradores que vendedores. ', 'There are more buyers than sellers. ')
        : flo >= 40
          ? t('Compradores e vendedores estão equilibrados. ', 'Buyers and sellers are balanced. ')
          : t('Há mais vendedores que compradores. ', 'There are more sellers than buyers. ')) +
      (r.etf30 != null
        ? t(
            `Em 30 dias, os ETFs ${r.etf30 >= 0 ? 'compraram' : 'venderam'} ${int(r.etf30)} BTC e as corretoras ${(r.netflow30 ?? 0) > 0 ? 'receberam' : 'perderam'} ${int(r.netflow30)} BTC.`,
            `In 30 days, ETFs ${r.etf30 >= 0 ? 'bought' : 'sold'} ${int(r.etf30)} BTC and exchanges ${(r.netflow30 ?? 0) > 0 ? 'received' : 'lost'} ${int(r.netflow30)} BTC.`,
          )
        : ''),
    estrutura:
      t(`No gráfico, ${STRUCT[r.structure]}. `, `On the chart, ${STRUCT[r.structure]}. `) +
      t(
        `RSI semanal em ${num(r.rsiW, 0)}${(r.rsiW ?? 50) < 30 ? ' (abaixo de 30: queda forte e rápida)' : ''}. `,
        `Weekly RSI at ${num(r.rsiW, 0)}${(r.rsiW ?? 50) < 30 ? ' (below 30: a sharp, fast decline)' : ''}. `,
      ) +
      (est >= 60 ? t('No conjunto, favorável.', 'Overall, favorable.') : est >= 45 ? t('No conjunto, neutro.', 'Overall, neutral.') : t('No conjunto, frágil.', 'Overall, fragile.')),
    ciclo: t(
      `Faz ${num(r.monthsSinceAth, 0)} meses desde a máxima de ${usdK(r.ath)}, e o preço está ${num(Math.abs(r.drawdown * 100), 0)}% abaixo dela. Nos ciclos anteriores, o fundo veio 11 a 16 meses depois do topo.`,
      `It has been ${num(r.monthsSinceAth, 0)} months since the ${usdK(r.ath)} high, and price is ${num(Math.abs(r.drawdown * 100), 0)}% below it. In previous cycles, the bottom came 11 to 16 months after the top.`,
    ),
  };
}

// ---------------------------------------------------------------- gerador
export function generateNarrative(m: Input): Narrative {
  const { row: r, score: s, phase: p } = m.latest;
  const L = m.levels;
  const P = m.posture;
  const N = names();
  const liq = s.blocks.liquidez ?? 50;
  const val = s.blocks.valuation ?? 50;
  const flows = s.blocks.fluxos ?? 50;
  const total = Math.round(s.total ?? 0);
  const { supports, resistances } = splitLevels(L, r.price);
  const r1 = resistances[0];
  const floor = L.structuralFloor ?? 0.85 * (r.realized ?? r.price);
  const deepA = r.realized ? 0.75 * r.realized : floor * 0.9;
  const deepLow = Math.min(deepA, 0.85 * floor);
  const deepHigh = Math.max(deepA, 0.85 * floor);
  const s1: Level = supports[0] ?? { name: N.floor, value: floor };
  const phaseName = transitionLabel(p);
  const Lq = m.liquidity;
  const mvrv = r.mvrv ?? 1;

  // ---------------------------------------------------------------- frases de base
  const valWord = val >= 65 ? t('barato', 'cheap') : val >= 45 ? t('a um preço razoável', 'reasonably priced') : t('caro', 'expensive');
  const liqWord =
    liq >= 55
      ? t('o dinheiro em circulação no mundo está crescendo', 'the money circulating in the world is growing')
      : liq >= 40
        ? t('o dinheiro em circulação no mundo está estável', 'the money circulating in the world is stable')
        : t('o dinheiro em circulação no mundo não está crescendo', 'the money circulating in the world is not growing');
  const flowWord =
    flows >= 60
      ? t('os investidores estão colocando dinheiro nos ETFs de bitcoin', 'investors are putting money into bitcoin ETFs')
      : flows >= 40
        ? t('compradores e vendedores estão equilibrados', 'buyers and sellers are balanced')
        : t('os investidores estão tirando dinheiro dos ETFs de bitcoin', 'investors are pulling money out of bitcoin ETFs');

  // o que o modelo faria (condicional)
  const paceText =
    P.dcaMultiplier === 0
      ? t('pararia de comprar', 'stop buying')
      : P.dcaMultiplier === 1
        ? t('continuaria comprando aos poucos, no valor normal de cada parcela (1×)', 'keep buying gradually, at the normal installment size (1×)')
        : P.dcaMultiplier > 1
          ? t(`compraria um pouco mais que o normal (cerca de ${mult(P.dcaMultiplier)} cada parcela)`, `buy a bit more than planned (about ${mult(P.dcaMultiplier)} each installment)`)
          : t(`compraria menos que o normal (cerca de ${mult(P.dcaMultiplier)} cada parcela)`, `buy less than planned (about ${mult(P.dcaMultiplier)} each installment)`);
  const cashText = t(
    `deixaria ${P.cashReserve[0]}% a ${P.cashReserve[1]}% do dinheiro destinado ao BTC guardado, para usar se o preço cair mais`,
    `keep ${P.cashReserve[0]}% to ${P.cashReserve[1]}% of the money set aside for BTC in cash, to use if price falls further`,
  );
  const rochaPlan = t(`Seguindo as regras, o modelo ${paceText}, sem alavancagem, e ${cashText}.`, `Following its rules, the model would ${paceText}, with no leverage, and ${cashText}.`);

  const liqTiming =
    Lq.direction === 'contracao'
      ? t(
          `A liquidez global caiu ${pct(Lq.mom13)} em 3 meses. Liquidez em queda costuma pesar sobre o BTC, mas sem prazo fixo.`,
          `Global liquidity fell ${pct(Lq.mom13)} over 3 months. Falling liquidity tends to weigh on BTC, but with no fixed timing.`,
        )
      : Lq.direction === 'expansao'
        ? t(
            `A liquidez global subiu ${pct(Lq.mom13)} em 3 meses. Liquidez em alta costuma ajudar o BTC, mas sem prazo fixo.`,
            `Global liquidity rose ${pct(Lq.mom13)} over 3 months. Rising liquidity tends to help BTC, but with no fixed timing.`,
          )
        : t(
            `A liquidez global ficou quase estável em 3 meses (${pct(Lq.mom13)}): sem impulso claro${Lq.lowIsLatest ? ', e ela ainda não deu sinal de virada' : ''}.`,
            `Global liquidity was nearly flat over 3 months (${pct(Lq.mom13)}): no clear push${Lq.lowIsLatest ? ', and it has not yet shown signs of turning' : ''}.`,
          );

  // ---------------------------------------------------------------- resumo em linguagem simples
  const but = (val >= 65 && liq < 45) || (val >= 65 && flows < 40);
  const oneLine = t(
    `O Bitcoin está ${valWord} em relação ao que os investidores pagaram por ele${but ? ', mas' : ', e'} ${liqWord}${flows < 40 || flows >= 60 ? ` e ${flowWord}` : ''}.`,
    `Bitcoin is ${valWord} relative to what investors paid for it${but ? ', but' : ', and'} ${liqWord}${flows < 40 || flows >= 60 ? ` and ${flowWord}` : ''}.`,
  );

  const changeText = t(
    `Melhora se o preço voltar a fechar semanas acima de ${usdK(r1?.value)} e a liquidez voltar a crescer. Piora se o preço fechar uma semana abaixo de ${usdK(floor)}.`,
    `It improves if price closes weeks above ${usdK(r1?.value)} again and liquidity starts growing. It worsens if price closes a week below ${usdK(floor)}.`,
  );

  const plain = {
    oneLine,
    sections: [
      {
        title: t('Onde estamos', 'Where we are'),
        text: t(
          `Fase: ${phaseName.toLowerCase()}. ${PHASES[p.phase].summary} Nota geral: ${total} de 100 (${m.latest.band.label.toLowerCase()}).`,
          `Phase: ${phaseName.toLowerCase()}. ${PHASES[p.phase].summary} Overall score: ${total} out of 100 (${m.latest.band.label.toLowerCase()}).`,
        ),
      },
      { title: t('A favor e contra', 'For and against'), text: t(`A favor: ${favorText(s)}.\nContra: ${againstText(s)}.`, `For: ${favorText(s)}.\nAgainst: ${againstText(s)}.`) },
      { title: t('Quando pode mudar', 'When it may change'), text: liqTiming },
      { title: t('O que mudaria a leitura', 'What would change the reading'), text: changeText },
    ],
  };

  const scoreMeaning =
    total >= 75
      ? t('Quase todos os sinais estão favoráveis.', 'Almost all signals are favorable.')
      : total >= 60
        ? t('A maioria dos sinais está favorável.', 'Most signals are favorable.')
        : total >= 45
          ? t('Os sinais estão divididos: parte a favor, parte contra.', 'Signals are split: some for, some against.')
          : total >= 30
            ? t('A maioria dos sinais pede cautela.', 'Most signals call for caution.')
            : t('Quase todos os sinais estão contra.', 'Almost all signals are unfavorable.');

  // ---------------------------------------------------------------- contexto
  const context = [
    t(
      `O BTC está em ${usdK(r.price)}. O preço médio de todas as moedas é ${usdK(r.realized)}, e a relação entre os dois (MVRV) é ${num(mvrv)}.`,
      `BTC is at ${usdK(r.price)}. The average price of all coins is ${usdK(r.realized)}, and the ratio between them (MVRV) is ${num(mvrv)}.`,
    ) +
      ' ' +
      (mvrv < 1
        ? t(
            'Abaixo de 1, quem tem BTC está, em média, no prejuízo. Isso só aconteceu perto dos fundos de 2015, 2018–19 e 2022.',
            'Below 1, holders are on average at a loss. This only happened near the bottoms of 2015, 2018–19 and 2022.',
          )
        : mvrv < 1.5
          ? t('Perto de 1, o preço está próximo do custo médio: historicamente, uma zona de bom valor.', 'Near 1, price is close to the average cost: historically, a good-value zone.')
          : mvrv < 2.6
            ? t('A maioria dos investidores está no lucro, sem exagero.', 'Most investors are in profit, without excess.')
            : t('O lucro médio é muito alto, situação que marcou topos anteriores.', 'The average profit is very high, a situation that marked previous tops.')),
    liqTiming,
    t(
      `Notas: liquidez ${Math.round(liq)}, preço versus custo ${Math.round(val)}, fluxos ${Math.round(flows)} (de 0 a 100).`,
      `Scores: liquidity ${Math.round(liq)}, price versus cost ${Math.round(val)}, flows ${Math.round(flows)} (0 to 100).`,
    ),
  ];
  if (r.etf30 != null)
    context.push(
      t(
        `Em 30 dias, os ETFs à vista dos EUA ${r.etf30 >= 0 ? 'compraram' : 'venderam'} ${int(r.etf30)} BTC, e ${(r.netflow30 ?? 0) > 0 ? `entraram ${int(r.netflow30)} BTC nas corretoras (sinal de intenção de venda)` : `saíram ${int(r.netflow30)} BTC das corretoras (sinal de guarda de longo prazo)`}.`,
        `Over 30 days, US spot ETFs ${r.etf30 >= 0 ? 'bought' : 'sold'} ${int(r.etf30)} BTC, and ${(r.netflow30 ?? 0) > 0 ? `${int(r.netflow30)} BTC flowed into exchanges (a sign of intent to sell)` : `${int(r.netflow30)} BTC left exchanges (a sign of long-term holding)`}.`,
      ),
    );

  // ---------------------------------------------------------------- cenários
  const scenarios: Scenario[] = [];
  switch (p.phase) {
    case 'acumulacao': {
      const lateral: Scenario = {
        kind: 'base',
        title: t('Preço de lado, com novos testes de fundo', 'Sideways price, with new bottom tests'),
        body: t(
          `O preço oscila entre ${usdK(s1.value)} e ${usdK(r1?.value)} por semanas ou meses. Com ${liqWord}, uma alta sustentada é menos provável enquanto isso não mudar.`,
          `Price swings between ${usdK(s1.value)} and ${usdK(r1?.value)} for weeks or months. With ${liqWord}, a sustained rally is less likely until that changes.`,
        ),
        meaning: t('Fases assim costumam ser longas. Comprar aos poucos tende a dar um bom preço médio.', 'Phases like this tend to be long. Buying gradually tends to give a good average price.'),
        signals: [
          t('Oscilações menores', 'Smaller price swings'),
          t('Moedas saindo das corretoras', 'Coins leaving exchanges'),
          t('ETFs parando de vender', 'ETFs stop selling'),
        ],
      };
      const alta: Scenario = {
        kind: 'alta',
        title: t('Saída da zona de fundo', 'Leaving the bottom zone'),
        body: t(
          `O BTC volta a fechar semanas acima de ${usdK(r1?.value)} e a liquidez volta a crescer. A confirmação de alta viria acima de ${usdK(L.sth)}, o ${N.sth}.`,
          `BTC closes weeks above ${usdK(r1?.value)} again and liquidity starts growing. Confirmation of a rally would come above ${usdK(L.sth)}, the ${N.sth}.`,
        ),
        meaning: t('O modelo passaria para Transição e, com liquidez acima de 50, para Markup.', 'The model would move to Transition and, with liquidity above 50, to Markup.'),
        signals: [t(`Fechamento semanal acima de ${usdK(r1?.value)}`, `Weekly close above ${usdK(r1?.value)}`), t('Liquidez acima de 50', 'Liquidity above 50'), t('ETFs comprando', 'ETFs buying')],
      };
      const baixa: Scenario = {
        kind: 'baixa',
        title: t('Queda mais funda', 'Deeper decline'),
        body: t(
          `Um fechamento semanal abaixo de ${usdK(floor)} enfraquece a ideia de fundo agora. Há espaço para ${usdK(deepLow)}–${usdK(deepHigh)}, onde ficaram os fundos mais profundos dos ciclos anteriores.`,
          `A weekly close below ${usdK(floor)} weakens the idea of a bottom now. There is room down to ${usdK(deepLow)}–${usdK(deepHigh)}, where the deepest bottoms of previous cycles sat.`,
        ),
        meaning: t('Mais provável se a liquidez global encolher com força. Por isso o modelo guarda dinheiro.', 'More likely if global liquidity shrinks sharply. That is why the model keeps cash aside.'),
        signals: [t('Liquidez caindo mais de 3% em 3 meses', 'Liquidity down more than 3% in 3 months'), t('NFCI acima de 0', 'NFCI above 0'), t('ETFs vendendo sem parar', 'ETFs selling non-stop')],
      };
      if (liq >= 55) scenarios.push({ ...alta, kind: 'base' }, { ...lateral, kind: 'alta', title: t('Preço de lado por mais tempo', 'Sideways for longer') }, baixa);
      else scenarios.push(lateral, alta, baixa);
      break;
    }
    case 'transicao': {
      const postTop = p.previous === 'markup' || p.previous === 'distribuicao';
      if (postTop)
        scenarios.push(
          {
            kind: 'base',
            title: t('Correção até o custo médio', 'Correction toward the average cost'),
            body: t(
              `Depois de perder a tendência, o mercado tende a buscar a faixa entre ${usdK(L.realized)} e ${usdK(L.lth)}, onde costuma começar a próxima acumulação.`,
              `After losing its trend, the market tends to head toward the ${usdK(L.realized)}–${usdK(L.lth)} range, where the next accumulation usually starts.`,
            ),
            meaning: t('Momento de preservar dinheiro e esperar preços melhores.', 'A time to preserve cash and wait for better prices.'),
            signals: [t('MVRV caindo para perto de 1', 'MVRV falling toward 1'), t('Compradores recentes vendendo no prejuízo', 'Recent buyers selling at a loss')],
          },
          {
            kind: 'alta',
            title: t('A alta é retomada', 'The rally resumes'),
            body: t(`Fechamentos semanais acima de ${usdK(L.sth)} com liquidez crescendo levam de volta a Markup.`, `Weekly closes above ${usdK(L.sth)} with growing liquidity lead back to Markup.`),
            meaning: t('A queda terá sido só uma correção.', 'The decline will have been just a correction.'),
            signals: [t(`Fechamento acima de ${usdK(L.sth)}`, `Close above ${usdK(L.sth)}`), t('Liquidez acima de 50', 'Liquidity above 50')],
          },
          {
            kind: 'baixa',
            title: t('Queda acelerada', 'Accelerated decline'),
            body: t(`A perda de ${usdK(s1.value)} com vendas fortes antecipa a ida para a zona de acumulação.`, `Losing ${usdK(s1.value)} on heavy selling brings forward the move into the accumulation zone.`),
            meaning: t('Doloroso no curto prazo, mas preço mais baixo eleva a nota, e o modelo passaria a comprar mais.', 'Painful in the short term, but a lower price raises the score, and the model would start buying more.'),
            signals: [t('ETFs vendendo', 'ETFs selling'), t('Crédito ficando mais caro', 'Credit getting more expensive')],
          },
        );
      else
        scenarios.push(
          {
            kind: 'base',
            title: t('Teste do nível recuperado', 'Test of the recovered level'),
            body: t(
              `O preço tende a voltar para testar ${usdK(s1.value)} como piso. Sem liquidez confirmando (nota ${Math.round(liq)}), o modelo espera consolidação, não aceleração.`,
              `Price tends to come back to test ${usdK(s1.value)} as a floor. Without liquidity confirming (score ${Math.round(liq)}), the model expects consolidation, not acceleration.`,
            ),
            meaning: t('O modelo manteria o que já comprou; o ritmo de compra seguiria a nota geral.', 'The model would keep what it bought; the buying pace would follow the overall score.'),
            signals: [t(`Quedas segurando acima de ${usdK(L.sth)}`, `Dips holding above ${usdK(L.sth)}`), t('Liquidez subindo para 50+', 'Liquidity rising to 50+')],
          },
          {
            kind: 'alta',
            title: t('Confirmação de alta', 'Rally confirmed'),
            body: t(`Liquidez acima de 50 e preço acima de ${usdK(L.sth)} confirmam Markup.`, `Liquidity above 50 and price above ${usdK(L.sth)} confirm Markup.`),
            meaning: t('O que foi acumulado passa a trabalhar a favor.', 'What was accumulated starts working in its favor.'),
            signals: [t('Liquidez crescendo', 'Liquidity growing'), t('ETFs comprando', 'ETFs buying')],
          },
          {
            kind: 'baixa',
            title: t('Falso rompimento', 'False breakout'),
            body: t(`A perda de ${usdK(s1.value)} devolve o mercado à acumulação.`, `Losing ${usdK(s1.value)} sends the market back to accumulation.`),
            meaning: t('O dinheiro guardado volta a ser útil.', 'The cash kept aside becomes useful again.'),
            signals: [t('Fechamento semanal abaixo do piso', 'Weekly close below the floor'), t('Moedas entrando nas corretoras', 'Coins flowing into exchanges')],
          },
        );
      break;
    }
    case 'markup':
      scenarios.push(
        {
          kind: 'base',
          title: t('Alta com correções', 'Rally with corrections'),
          body: t(
            `Com liquidez acima de 50 e preço acima de ${usdK(L.sth)}, quedas até esse nível são correções normais.`,
            `With liquidity above 50 and price above ${usdK(L.sth)}, dips down to that level are normal corrections.`,
          ),
          meaning: t('O modelo manteria a posição; o ritmo de compra seguiria a nota geral.', 'The model would hold the position; the buying pace would follow the overall score.'),
          signals: [t('Liquidez estável ou subindo', 'Liquidity stable or rising'), t(`Quedas segurando em ${usdK(L.sth)}`, `Dips holding at ${usdK(L.sth)}`)],
        },
        {
          kind: 'alta',
          title: t('Aceleração para a euforia', 'Acceleration into euphoria'),
          body: t(`O MVRV pode subir até o limite de topo deste ciclo (${num(m.distLimit)}); os últimos topos vieram cada vez mais baixos. Teto da tendência hoje: ${usdK(r.plTop)}.`, `MVRV could rise to this cycle’s top threshold (${num(m.distLimit)}); recent tops have come ever lower. Trend ceiling today: ${usdK(r.plTop)}.`),
          meaning: t('Preço caro não é, sozinho, motivo para vender: nos testes, o MVRV alto não antecipou quedas. Preço caro baixa a nota, e o modelo compraria menos.', 'An expensive price alone is no reason to sell: in tests, high MVRV did not anticipate declines. An expensive price lowers the score, and the model would buy less.'),
          signals: [t('Funding alto por semanas', 'High funding for weeks'), t('MVRV acima de 2,3', 'MVRV above 2.3')],
        },
        {
          kind: 'baixa',
          title: t('A alta perde força', 'The rally fades'),
          body: t(`Dois fechamentos semanais abaixo de ${usdK(L.sth)} com liquidez caindo levam a Transição.`, `Two weekly closes below ${usdK(L.sth)} with falling liquidity lead to Transition.`),
          meaning: t('Se a nota cair, o modelo reduziria as compras e a exposição aos poucos.', 'If the score falls, the model would cut purchases and exposure gradually.'),
          signals: [t('Liquidez virando para baixo', 'Liquidity turning down'), t('ETFs vendendo', 'ETFs selling')],
        },
      );
      break;
    case 'distribuicao':
      scenarios.push(
        {
          kind: 'base',
          title: t('Formação de topo', 'Top forming'),
          body: t(`O MVRV em ${num(r.mvrv)} está na faixa dos topos anteriores. O modelo espera muita oscilação e perda gradual de força.`, `MVRV at ${num(r.mvrv)} is in the range of previous tops. The model expects high volatility and a gradual loss of strength.`),
          meaning: t('O modelo não venderia por causa da fase; com preço caro, a nota cai e ele reduziria a exposição aos poucos.', 'The model would not sell because of the phase; with an expensive price, the score falls and it would reduce exposure gradually.'),
          signals: [t('Investidores antigos vendendo', 'Long-time holders selling'), t('Funding alto', 'High funding')],
        },
        {
          kind: 'alta',
          title: t('Última esticada', 'Final stretch'),
          body: t(`Com liquidez forte, o preço pode ir até o teto da tendência (${usdK(r.plTop)}) antes de virar.`, `With strong liquidity, price could reach the trend ceiling (${usdK(r.plTop)}) before turning.`),
          meaning: t('A liquidez forte segura a nota, mas o preço caro a puxa para baixo; o tamanho da posição seguiria o saldo das duas.', 'Strong liquidity holds the score up, but the expensive price pulls it down; position size would follow the balance of the two.'),
          signals: [t('Liquidez acima de 60', 'Liquidity above 60'), t('ETFs comprando forte', 'ETFs buying heavily')],
        },
        {
          kind: 'baixa',
          title: t('Virada do ciclo', 'Cycle turn'),
          body: t(`A perda de ${usdK(L.sth)} confirma o fim da alta e abre caminho até ${usdK(L.realized)}.`, `Losing ${usdK(L.sth)} confirms the end of the rally and opens the way to ${usdK(L.realized)}.`),
          meaning: t('Começa a contagem para a próxima acumulação.', 'The countdown to the next accumulation begins.'),
          signals: [t(`Fechamento abaixo de ${usdK(L.sth)}`, `Close below ${usdK(L.sth)}`), t('Liquidez abaixo de 45', 'Liquidity below 45')],
        },
      );
      break;
  }

  // ---------------------------------------------------------------- invalidação
  const triggered = m.invalidation.filter((x) => x.status === 'ativada');
  const invalidationIntro = triggered.length
    ? t(
        `Atenção: ${triggered.length === 1 ? 'uma condição abaixo já aconteceu' : `${triggered.length} condições abaixo já aconteceram`}. Enquanto durar, a leitura de ${phaseName.toLowerCase()} não vale.`,
        `Warning: ${triggered.length === 1 ? 'one condition below has already happened' : `${triggered.length} conditions below have already happened`}. While it lasts, the ${phaseName.toLowerCase()} reading does not hold.`,
      )
    : t(
        `A leitura de ${phaseName.toLowerCase()} deixa de valer se qualquer condição abaixo acontecer. A verificação é feita a cada fechamento semanal.`,
        `The ${phaseName.toLowerCase()} reading no longer holds if any condition below happens. It is checked at every weekly close.`,
      );

  const ifInvalidated: { title: string; steps: string[] }[] = [];
  for (const rule of m.invalidation) {
    if (rule.kind === 'preço' && (p.phase === 'acumulacao' || p.phase === 'transicao'))
      ifInvalidated.push({
        title: t(`Se o preço fechar uma semana abaixo de ${usdK(rule.level)}`, `If price closes a week below ${usdK(rule.level)}`),
        steps: [
          t('O ritmo de compra continuaria seguindo a nota geral; preço mais baixo tende a elevar a nota.', 'The buying pace would keep following the overall score; a lower price tends to raise it.'),
          t('Não usaria alavancagem nem faria compras grandes para "baixar o preço médio".', 'It would not use leverage or make large purchases to "average down".'),
        ],
      });
    if (rule.kind === 'liquidez' && rule.id === 'macro')
      ifInvalidated.push({
        title: t('Se a liquidez global encolher com estresse', 'If global liquidity shrinks under stress'),
        steps: [
          t('A nota geral cairia; abaixo de 40, o modelo compraria metade do valor normal (0,5×) e manteria 40–50% guardado.', 'The overall score would fall; below 40, the model would buy half the normal amount (0.5×) and keep 40–50% in cash.'),
          t('Preservaria o dinheiro guardado: quando o crédito aperta, quase tudo cai junto.', 'It would preserve cash: when credit tightens, almost everything falls together.'),
          t('Voltaria ao normal quando a liquidez voltasse a crescer e o NFCI ficasse abaixo de 0 por duas semanas.', 'It would return to normal once liquidity grew again and NFCI stayed below 0 for two weeks.'),
        ],
      });
    if (rule.kind === 'fluxos')
      ifInvalidated.push({
        title: t('Se os investidores tirarem muito dinheiro dos ETFs', 'If investors pull a lot of money out of ETFs'),
        steps: [
          t('O modelo esperaria pelo menos duas semanas antes de usar o dinheiro guardado.', 'The model would wait at least two weeks before using cash.'),
          t('Esperaria as vendas dos ETFs perto de zero e moedas voltando a sair das corretoras.', 'It would wait for ETF selling to approach zero and coins to start leaving exchanges again.'),
        ],
      });
    if (rule.id === 'sth' || rule.id === 'liq')
      ifInvalidated.push({
        title: t('Se a alta perder sustentação', 'If the rally loses support'),
        steps: [
          t('Se a nota geral também caísse, o modelo reduziria as compras e a exposição aos poucos, sem vender tudo.', 'If the overall score also fell, the model would cut purchases and exposure gradually, without selling everything.'),
          t(`Reavaliaria quando o preço voltasse acima de ${usdK(L.sth)} com liquidez acima de 50.`, `It would reassess once price was back above ${usdK(L.sth)} with liquidity above 50.`),
        ],
      });
    if (rule.id === 'mvrv')
      ifInvalidated.push(
        p.phase === 'markup'
          ? { title: t(`Se o MVRV passar de ${num(m.distLimit)}`, `If MVRV rises above ${num(m.distLimit)}`), steps: [t('O modelo não venderia por causa do MVRV: nos testes, o MVRV alto não antecipou quedas. Com o preço caro, a nota cai e o modelo compraria menos.', 'The model would not sell because of MVRV: in tests, high MVRV did not anticipate declines. With an expensive price, the score falls and the model would buy less.')] }
          : { title: t('Se o topo não se confirmar', 'If the top is not confirmed'), steps: [t('O modelo manteria a posição e voltaria a comprar pouco nas quedas.', 'The model would hold the position and resume small purchases on dips.')] },
      );
  }
  ifInvalidated.push({
    title: t('Em qualquer caso', 'In any case'),
    steps: [
      t('O modelo não insiste na leitura anterior: a fase é recalculada na semana seguinte.', 'The model does not cling to the previous reading: the phase is recalculated the next week.'),
      t('As mudanças seguem regras definidas antes, não notícias.', 'Changes follow rules set in advance, not news.'),
    ],
  });

  // ---------------------------------------------------------------- resumo
  const headline = t(`${phaseName} · nota ${total} de 100`, `${phaseName} · score ${total} out of 100`);
  const watchlist = [
    r1 ? t(`Fechamento semanal contra ${usdK(r1.value)} (${r1.name}).`, `Weekly close versus ${usdK(r1.value)} (${r1.name}).`) : t(`Preço contra ${usdK(L.sth)}.`, `Price versus ${usdK(L.sth)}.`),
    t(`Liquidez global (hoje ${pct(r.gliMom13)} em 3 meses) e NFCI (hoje ${num(r.nfci)}).`, `Global liquidity (today ${pct(r.gliMom13)} over 3 months) and NFCI (today ${num(r.nfci)}).`),
    r.etf30 != null
      ? t(`Fluxo dos ETFs (hoje ${r.etf30 >= 0 ? '+' : '−'}${int(r.etf30)} BTC em 30 dias).`, `ETF flows (today ${r.etf30 >= 0 ? '+' : '−'}${int(r.etf30)} BTC over 30 days).`)
      : t('Fluxo das corretoras.', 'Exchange flows.'),
    t(`MVRV (hoje ${num(r.mvrv)}): abaixo de 1 é zona de fundo; acima de ${num(m.distLimit)}, de topo neste ciclo.`, `MVRV (today ${num(r.mvrv)}): below 1 is a bottom zone; above ${num(m.distLimit)}, a top zone this cycle.`),
  ];

  return {
    plain,
    blockReadings: blockReadings(r, s),
    scoreMeaning,
    headline,
    summary: rochaPlan,
    context,
    scenarios,
    invalidationIntro,
    invalidations: m.invalidation,
    ifInvalidated,
    watchlist,
    disclaimer: t(
      'O texto é gerado por regras a partir dos dados. A parte "o que o modelo faria" descreve o que as regras do modelo fariam numa simulação. Não é recomendação de investimento: não considera a sua situação, o seu prazo nem a sua tolerância a risco. Cenários não são previsões garantidas.',
      'This text is generated by rules from the data. The "what the model would do" part describes what the model’s rules would do in a simulation. It is not investment advice: it does not consider your situation, time horizon or risk tolerance. Scenarios are not guaranteed forecasts.',
    ),
  };
}

// ---------------------------------------------------------------- a favor / contra
function blockPlain(): Record<BlockId, [string, string]> {
  return {
    liquidez: [t('liquidez global crescendo', 'growing global liquidity'), t('liquidez global fraca e crédito mais caro', 'weak global liquidity and pricier credit')],
    competicao: [t('renda fixa e dólar pouco atrativos', 'unattractive bonds and dollar'), t('renda fixa rendendo bem e dólar forte', 'high bond yields and a strong dollar')],
    valuation: [t('preço baixo em relação ao custo dos investidores', 'low price relative to investors’ cost'), t('preço alto em relação ao custo dos investidores', 'high price relative to investors’ cost')],
    fluxos: [t('ETFs e investidores comprando', 'ETFs and investors buying'), t('ETFs e investidores vendendo', 'ETFs and investors selling')],
    estrutura: [t('gráfico indicando queda exagerada', 'chart showing an overdone decline'), t('gráfico sem sinal de fundo', 'chart with no sign of a bottom')],
    ciclo: [t('tempo de queda parecido com fundos anteriores', 'decline duration similar to previous bottoms'), t('ciclo ainda cedo para um fundo', 'too early in the cycle for a bottom')],
  };
}
function favorText(s: ScoreResult) {
  const B = blockPlain();
  const f = (Object.keys(B) as BlockId[]).filter((k) => (s.blocks[k] ?? 50) >= 60).map((k) => B[k][0]);
  return f.length ? f.join(', ') : t('nenhum fator forte agora', 'no strong factor now');
}
function againstText(s: ScoreResult) {
  const B = blockPlain();
  const a = (Object.keys(B) as BlockId[]).filter((k) => (s.blocks[k] ?? 50) < 40).map((k) => B[k][1]);
  return a.length ? a.join(', ') : t('nenhum fator forte agora', 'no strong factor now');
}
