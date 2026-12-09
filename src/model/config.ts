/**
 * Parâmetros do modelo Maré BTC.
 *
 * Tudo que é escolha do modelo (pesos, limites de nota, regras de fase) mora aqui,
 * para que possa ser revisado e ajustado sem mexer na lógica.
 *
 * Convenção das notas: 0–100, onde 100 = condição historicamente favorável para acumular.
 * Cada métrica linear tem `x100` (valor que recebe nota 100) e `x0` (valor que recebe 0).
 */

import { t } from '../i18n';

export type BlockId = 'liquidez' | 'competicao' | 'valuation' | 'fluxos' | 'estrutura' | 'ciclo';

export interface BlockDef {
  id: BlockId;
  label: string;
  weight: number;
  description: string;
}

const BLOCKS_PT: BlockDef[] = [
  {
    id: 'liquidez',
    label: 'Liquidez global',
    weight: 0.2,
    description: 'GLI (balanços de Fed/BCE/BoJ + M2), condições financeiras (NFCI), crédito e liquidez fiscal (TGA e recompras do Tesouro).',
  },
  {
    id: 'competicao',
    label: 'Competição por capital',
    weight: 0.1,
    description: 'Quanto rende ficar fora do BTC: juro real de 10 anos, T-bill de 3 meses e dólar.',
  },
  {
    id: 'valuation',
    label: 'Valuation on-chain',
    weight: 0.3,
    description: 'Preço contra o custo da rede: MVRV, custo dos holders de longo e curto prazo e corredor Power Law.',
  },
  {
    id: 'fluxos',
    label: 'Fluxos e demanda',
    weight: 0.2,
    description: 'ETFs spot, saldo de corretoras e posicionamento em derivativos (funding).',
  },
  {
    id: 'estrutura',
    label: 'Estrutura de mercado',
    weight: 0.1,
    description: 'Range estilo Wyckoff detectado automaticamente, RSI semanal e média de 200 semanas.',
  },
  {
    id: 'ciclo',
    label: 'Ciclo',
    weight: 0.1,
    description: 'Tempo desde a máxima histórica e tamanho da queda, comparados aos ciclos anteriores.',
  },
];

const BLOCK_EN: Record<BlockId, [string, string]> = {
  liquidez: ['Global liquidity', 'GLI (Fed/ECB/BoJ balance sheets + M2), financial conditions (NFCI), credit and fiscal liquidity (TGA and Treasury buybacks).'],
  competicao: ['Competition for capital', 'What you earn staying out of BTC: 10-year real yield, 3-month T-bill and the dollar.'],
  valuation: ['On-chain valuation', 'Price versus the network cost basis: MVRV, long- and short-term holder cost basis and the Power Law corridor.'],
  fluxos: ['Flows and demand', 'Spot ETFs, exchange balances and derivatives positioning (funding).'],
  estrutura: ['Market structure', 'Automatically detected Wyckoff-style range, weekly RSI and the 200-week average.'],
  ciclo: ['Cycle', 'Time since the all-time high and size of the drawdown, compared with previous cycles.'],
};
export const BLOCKS: BlockDef[] = BLOCKS_PT.map((b) => ({
  ...b,
  get label() {
    return t(b.label, BLOCK_EN[b.id][0]);
  },
  get description() {
    return t(b.description, BLOCK_EN[b.id][1]);
  },
}));

export interface MetricDef {
  key: string;
  label: string;
  block: BlockId;
  weight: number; // peso dentro do bloco
  x100?: number;
  x0?: number;
  unit?: string;
  help: string;
}

/** Métricas lineares. As métricas de estrutura e ciclo usam regras próprias (scoring.ts). */
const METRICS_PT: MetricDef[] = [
  // ---------------- Liquidez
  { key: 'gliMom13', label: 'GLI: variação em 13 semanas', block: 'liquidez', weight: 0.3, x100: 3, x0: -2, unit: '%', help: 'Impulso da liquidez global. Liquidez em alta costuma vir antes de retornos melhores, mas sem um prazo fixo.' },
  { key: 'gliDev26', label: 'GLI vs média de 26 semanas', block: 'liquidez', weight: 0.15, x100: 1.5, x0: -1.5, unit: '%', help: 'Tendência da liquidez: acima da média = expansão.' },
  { key: 'nfci', label: 'NFCI (condições financeiras)', block: 'liquidez', weight: 0.15, x100: -0.6, x0: 0.1, help: 'Índice do Fed de Chicago. Negativo = condições frouxas; acima de 0 = aperto.' },
  { key: 'nfciChg13', label: 'NFCI: variação em 13 semanas', block: 'liquidez', weight: 0.1, x100: -0.15, x0: 0.15, help: 'Direção das condições financeiras.' },
  { key: 'hyChg13', label: 'Spread high yield: variação 13 sem.', block: 'liquidez', weight: 0.1, x100: -0.8, x0: 0.8, unit: 'p.p.', help: 'Crédito de risco ficando mais caro (sobe) ou mais barato (cai).' },
  { key: 'tgaChg13', label: 'TGA: variação em 13 semanas', block: 'liquidez', weight: 0.12, x100: -300, x0: 300, unit: 'US$ bi', help: 'Liquidez fiscal: quando o Tesouro gasta o caixa (TGA cai), injeta liquidez no sistema.' },
  { key: 'buybacks13', label: 'Recompras do Tesouro (13 sem.)', block: 'liquidez', weight: 0.08, x100: 60, x0: 0, unit: 'US$ bi', help: 'Recompras de títulos antigos (off-the-run) devolvem caixa ao mercado e melhoram a liquidez dos Treasuries.' },
  // ---------------- Competição por capital
  { key: 'realYieldChg13', label: 'Juro real 10a: variação 13 sem.', block: 'competicao', weight: 0.4, x100: -0.5, x0: 0.5, unit: 'p.p.', help: 'Juro real subindo aumenta o custo de oportunidade de ativos sem rendimento.' },
  { key: 'tbill', label: 'T-bill 3 meses', block: 'competicao', weight: 0.25, x100: 2, x0: 5.5, unit: '%', help: 'Rendimento do caixa sem risco: quanto maior, mais competição por capital.' },
  { key: 'dxyChg13', label: 'Dólar amplo: variação 13 sem.', block: 'competicao', weight: 0.35, x100: -4, x0: 4, unit: '%', help: 'Dólar forte aperta a liquidez global em dólares.' },
  // ---------------- Valuation on-chain
  { key: 'mvrv', label: 'MVRV', block: 'valuation', weight: 0.35, x100: 0.9, x0: 3.2, help: 'Valor de mercado / valor realizado. Abaixo de 1 = preço abaixo do custo médio da rede.' },
  { key: 'priceToLth', label: 'Preço / custo LTH', block: 'valuation', weight: 0.25, x100: 0.9, x0: 3.5, unit: 'x', help: 'Holders de longo prazo (>155 dias) raramente vendem abaixo do próprio custo; perto de 1 = zona de capitulação.' },
  { key: 'priceToSth', label: 'Preço / custo STH', block: 'valuation', weight: 0.15, x100: 0.75, x0: 1.4, unit: 'x', help: 'Abaixo de 1 = compradores recentes no prejuízo.' },
  { key: 'plPosition', label: 'Posição no corredor Power Law', block: 'valuation', weight: 0.25, x100: 0, x0: 1, help: '0 = piso do corredor, 1 = teto.' },
  // ---------------- Fluxos e demanda
  { key: 'etf30', label: 'ETFs spot: fluxo 30 dias', block: 'fluxos', weight: 0.4, x100: 60_000, x0: -40_000, unit: 'BTC', help: 'Compra (+) ou venda (−) líquida dos ETFs spot dos EUA.' },
  { key: 'netflow30', label: 'Corretoras: fluxo líquido 30 dias', block: 'fluxos', weight: 0.35, x100: -60_000, x0: 40_000, unit: 'BTC', help: 'Saída líquida (−) = moedas indo para custódia; entrada (+) = oferta potencial.' },
  { key: 'funding30', label: 'Funding médio 30 dias', block: 'fluxos', weight: 0.25, x100: -0.5, x0: 1.2, unit: 'bps', help: 'Funding alto = alavancagem comprada lotada (risco de liquidação); negativo = pessimismo.' },
  // ---------------- Estrutura de mercado
  { key: 'rsiW', label: 'RSI semanal (14)', block: 'estrutura', weight: 0.3, x100: 28, x0: 75, help: 'Abaixo de 30 = sobrevenda semanal.' },
  { key: 'priceToMa200w', label: 'Preço / média de 200 semanas', block: 'estrutura', weight: 0.3, x100: 0.8, x0: 2.5, unit: 'x', help: 'A média de 200 semanas marcou a região dos fundos de ciclo anteriores.' },
];

const METRIC_EN: Record<string, [string, string]> = {
  gliMom13: ['GLI: 13-week change', 'Global liquidity momentum. Rising liquidity tends to come before better returns, but with no fixed delay.'],
  gliDev26: ['GLI vs 26-week average', 'Liquidity trend: above the average means expansion.'],
  nfci: ['NFCI (financial conditions)', 'Chicago Fed index. Negative = loose conditions; above 0 = tightening.'],
  nfciChg13: ['NFCI: 13-week change', 'Direction of financial conditions.'],
  hyChg13: ['High-yield spread: 13-week change', 'Risky credit getting more expensive (rising) or cheaper (falling).'],
  tgaChg13: ['TGA: 13-week change', 'Fiscal liquidity: when the Treasury spends its cash (TGA falls), it injects liquidity into the system.'],
  buybacks13: ['Treasury buybacks (13 weeks)', 'Buybacks of older (off-the-run) bonds return cash to the market and improve Treasury liquidity.'],
  realYieldChg13: ['10y real yield: 13-week change', 'Rising real yields raise the opportunity cost of assets with no yield.'],
  tbill: ['3-month T-bill', 'Risk-free yield on cash: the higher it is, the more competition for capital.'],
  dxyChg13: ['Broad dollar: 13-week change', 'A strong dollar tightens global dollar liquidity.'],
  mvrv: ['MVRV', 'Market value / realized value. Below 1 = price below the average cost of all coins.'],
  priceToLth: ['Price / LTH cost basis', 'Long-term holders (>155 days) rarely sell below their own cost; near 1 = capitulation zone.'],
  priceToSth: ['Price / STH cost basis', 'Below 1 = recent buyers at a loss.'],
  plPosition: ['Position in the Power Law corridor', '0 = corridor floor, 1 = ceiling.'],
  etf30: ['Spot ETFs: 30-day flow', 'Net buying (+) or selling (−) by US spot ETFs.'],
  netflow30: ['Exchanges: 30-day net flow', 'Net outflow (−) = coins moving to custody; inflow (+) = potential supply.'],
  funding30: ['30-day average funding', 'High funding = crowded leveraged longs (liquidation risk); negative = pessimism.'],
  rsiW: ['Weekly RSI (14)', 'Below 30 = weekly oversold.'],
  priceToMa200w: ['Price / 200-week average', 'The 200-week average marked the area of previous cycle bottoms.'],
};
export const METRICS: MetricDef[] = METRICS_PT.map((m) => ({
  ...m,
  get label() {
    return t(m.label, METRIC_EN[m.key]?.[0] ?? m.label);
  },
  get help() {
    return t(m.help, METRIC_EN[m.key]?.[1] ?? m.help);
  },
}));

/** Regras da detecção automática de range (Wyckoff simplificado), em semanas */
export const STRUCTURE = {
  rangeLookback: 39, // tamanho da janela que define o range
  recentWeeks: 6, // semanas recentes excluídas do range e usadas para detectar spring/rompimento
  springTolerance: 0.02, // perfuração mínima do suporte para contar como spring
  weightInBlock: 0.4,
};

/** Ciclo: fundos anteriores vieram ~12–14 meses após a máxima, com quedas de 75–85% */
export const CYCLE = {
  bottomWindowMonths: [11, 16] as [number, number],
  drawdownFull: -0.75, // queda que recebe nota 100
  drawdownZero: -0.2, // queda que recebe nota 0
};

/** Regras de fase */
export const PHASE_RULES = {
  /** MVRV a partir do qual o modelo entra em Distribuição sem esperar confirmação */
  mvrvDistribution: 2.6,
  mvrvDistributionImmediate: 3.0,
  /** MVRV abaixo do qual o modelo entra em Acumulação sem esperar confirmação */
  mvrvAccumulation: 1.3,
  mvrvAccumulationImmediate: 1.0,
  /**
   * O MVRV no topo vem caindo a cada ciclo (4,7 → 4,4 → 2,9 → 2,3). O limite de Distribuição passa a ser
   * o menor entre mvrvDistribution e esta fração do MVRV no topo do ciclo anterior (já conhecido na data).
   */
  mvrvTopFactor: 0.8,
  /** Relógio do halving: dentro da janela de topo, Distribuição exige ao menos este MVRV */
  clockMinMvrv: 1.8,
  /** Filtro central: sem liquidez acima deste nível não existe Markup confirmado */
  liquidityGate: 50,
  /**
   * Depois de um topo (Distribuição, ou queda de mais de 30% desde a máxima), um novo Markup só é aceito se o preço estiver perto da
   * máxima histórica (o topo não se confirmou) ou se o mercado tiver passado tempo suficiente
   * em Acumulação desde o topo (um fundo de verdade). Evita chamar de "alta" um repique
   * dentro de mercado de baixa.
   */
  postTopDrawdown: -0.3, // queda desde a máxima que confirma um topo mesmo sem Distribuição
  postTopNearAth: -0.1, // queda máxima em relação à máxima histórica para aceitar Markup direto
  postTopMinAccumulationWeeks: 26,
  /** Semanas seguidas exigidas para trocar de fase (histerese) */
  confirmWeeks: 2,
};

/** Faixas do score composto */
export const SCORE_BANDS = [
  { min: 75, tone: 'good', get label() { return t('Acumulação forte', 'Strong accumulation'); } },
  { min: 60, tone: 'good', get label() { return t('Acumulação gradual', 'Gradual accumulation'); } },
  { min: 45, tone: 'neutral', get label() { return t('Neutro', 'Neutral'); } },
  { min: 30, tone: 'warn', get label() { return t('Cautela', 'Caution'); } },
  { min: 0, tone: 'bad', get label() { return t('Risco elevado', 'High risk'); } },
];

/** Offset entre liquidez e preço (dias) */
export const LIQUIDITY_LAG_DAYS = 91;
