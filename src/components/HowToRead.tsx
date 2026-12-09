/** Seção "Como ler": glossário, fases e regras */
import { BLOCKS, PHASE_RULES } from '../model/config';
import { PHASE_DETAIL, PHASES, type PhaseId } from '../model/phases';
import { isEn, t } from '../i18n';
import { phaseColor, usePalette } from '../lib/palette';

const dec = (v: number) => (isEn() ? String(v) : String(v).replace('.', ','));

const glossary = (): [string, string][] => [
  [t('Preço realizado', 'Realized price'), t('Preço médio pelo qual cada moeda em circulação foi movimentada pela última vez. Funciona como o "custo médio" de todos os investidores juntos.', 'The average price at which each coin in circulation last moved. It works as the "average cost" of all investors combined.')],
  ['MVRV', t('Preço atual dividido pelo preço realizado. Abaixo de 1: em média, quem tem BTC está no prejuízo (zona de fundos). Acima de 2,6: lucro médio muito alto (zona de topos); mas o topo de 2025 aconteceu com MVRV de 2,3, e por isso o modelo também compara com o topo anterior.', 'Current price divided by the realized price. Below 1: on average, holders are at a loss (bottom zone). Above 2.6: very high average profit (top zone); but the 2025 top happened at an MVRV of 2.3, which is why the model also compares with the previous top.')],
  [t('LTH e custo LTH', 'LTH and LTH cost'), t('Long-term holders: carteiras que seguram BTC há mais de cerca de 5 meses. O custo LTH é o preço médio que elas pagaram. Esses investidores raramente vendem abaixo do próprio custo.', 'Long-term holders: wallets holding BTC for more than about 5 months. LTH cost is the average price they paid. These investors rarely sell below their own cost.')],
  [t('STH e custo STH', 'STH and STH cost'), t('Short-term holders: quem comprou nos últimos 5 meses. Quando o preço fica acima do custo STH, os compradores recentes estão no lucro, o que costuma acontecer em fases de alta.', 'Short-term holders: those who bought in the last 5 months. When price is above STH cost, recent buyers are in profit, which usually happens in rallies.')],
  [t('Liquidez global (GLI)', 'Global liquidity (GLI)'), t('Estimativa do dinheiro disponível no sistema financeiro mundial: balanços dos bancos centrais dos EUA (Fed), da Europa (BCE) e do Japão (BoJ), mais o dinheiro na economia americana (M2), descontando o que o Tesouro dos EUA deixa parado no Fed.', 'An estimate of the money available in the world financial system: the balance sheets of the central banks of the US (Fed), Europe (ECB) and Japan (BoJ), plus the money in the US economy (M2), minus what the US Treasury keeps idle at the Fed.')],
  [t('Atraso de 91 dias', '91-day lag'), t('Convenção de analistas de liquidez, como Michael Howell, de que uma mudança na liquidez global aparece no preço cerca de um trimestre depois. O app não usa esse atraso. Nos testes com dados de 2015 a 2026, não houve um atraso fixo: a liquidez serve como direção, não como data.', 'A convention among liquidity analysts, such as Michael Howell, that a change in global liquidity shows up in price about one quarter later. The app does not use this lag. In tests with data from 2015 to 2026, there was no fixed lag: liquidity gives direction, not a date.')],
  ['NFCI', t('Índice de condições financeiras do Fed de Chicago. Abaixo de 0: crédito fácil. Acima de 0: estresse e crédito difícil.', 'The Chicago Fed’s financial conditions index. Below 0: easy credit. Above 0: stress and tight credit.')],
  [t('Spread high yield', 'High-yield spread'), t('Juro extra que empresas arriscadas pagam em relação ao governo americano. Quando sobe, o mercado está com mais medo e o crédito fica mais caro.', 'The extra yield risky companies pay over the US government. When it rises, the market is more fearful and credit gets more expensive.')],
  [t('TGA e liquidez fiscal', 'TGA and fiscal liquidity'), t('TGA é a conta do Tesouro dos EUA no Fed. Quando o Tesouro gasta esse saldo, o dinheiro volta para a economia (mais liquidez); quando acumula, retira dinheiro do sistema.', 'The TGA is the US Treasury’s account at the Fed. When the Treasury spends that balance, money returns to the economy (more liquidity); when it builds up, it drains money from the system.')],
  [t('Recompras do Tesouro', 'Treasury buybacks'), t('Operações em que o Tesouro americano recompra títulos antigos antes do vencimento, devolvendo dinheiro ao mercado.', 'Operations in which the US Treasury buys back old bonds before maturity, returning money to the market.')],
  [t('Juro real e T-bill', 'Real yield and T-bill'), t('Juro real é o rendimento dos títulos americanos descontada a inflação; T-bill é o título de 3 meses. Quanto mais rendem, mais "concorrem" com o BTC pelo dinheiro dos investidores.', 'The real yield is the return on US bonds after inflation; the T-bill is the 3-month bill. The more they pay, the more they "compete" with BTC for investors’ money.')],
  [t('ETF à vista (spot)', 'Spot ETF'), t('Fundo negociado em bolsa que compra BTC de verdade para seus cotistas. O fundo não decide comprar ou vender: quando os cotistas aplicam, ele compra BTC; quando resgatam, ele vende. Por isso o fluxo dos ETFs mostra o apetite dos investidores, de instituições a pessoas físicas.', 'An exchange-traded fund that buys actual BTC for its shareholders. The fund does not decide to buy or sell: when shareholders invest, it buys BTC; when they redeem, it sells. So ETF flows show investors’ appetite, from institutions to individuals.')],
  [t('Fluxo de corretoras', 'Exchange flows'), t('Saldo de moedas que entram e saem das corretoras. Saída costuma indicar guarda de longo prazo; entrada costuma indicar intenção de venda.', 'The net of coins entering and leaving exchanges. Outflows usually mean long-term holding; inflows usually mean intent to sell.')],
  ['Funding', t('Taxa paga entre apostadores comprados e vendidos em contratos futuros perpétuos. Alto e positivo: muita gente apostando na alta com dinheiro emprestado, o que aumenta o risco de quedas bruscas.', 'The fee paid between long and short traders in perpetual futures. High and positive: many people betting on a rise with borrowed money, which raises the risk of sharp drops.')],
  ['Power Law', t('Tendência de longo prazo do preço do BTC, calculada pela relação entre o preço e o tempo desde a criação da rede. O modelo usa um piso e um teto em torno dessa tendência.', 'BTC’s long-term price trend, calculated from the relationship between price and time since the network launched. The model uses a floor and a ceiling around this trend.')],
  [t('Média de 200 semanas', '200-week average'), t('Média do preço dos últimos ~4 anos. Nos ciclos anteriores, os fundos ficaram perto dela ou um pouco abaixo.', 'The average price of the last ~4 years. In previous cycles, bottoms formed near it or a little below.')],
  [t('RSI semanal', 'Weekly RSI'), t('Indicador de força das últimas 14 semanas, de 0 a 100. Abaixo de 30: queda forte e rápida (sobrevenda).', 'A strength indicator over the last 14 weeks, from 0 to 100. Below 30: a sharp, fast decline (oversold).')],
  [t('Wyckoff, intervalo e spring', 'Wyckoff, range and spring'), t('Método de leitura de gráfico. Intervalo (range) é a faixa em que o preço oscila por meses. Spring é quando o preço fura o fundo desse intervalo e volta rapidamente para dentro, padrão comum no fim de quedas.', 'A chart-reading method. The range is the band in which price swings for months. A spring is when price breaks below the bottom of that range and quickly comes back inside, a common pattern at the end of declines.')],
  [t('Compra fracionada (DCA)', 'Dollar-cost averaging (DCA)'), t('Comprar em parcelas regulares em vez de tudo de uma vez. "1×" no painel significa manter o valor normal de cada parcela.', 'Buying in regular installments instead of all at once. "1×" on the overview means keeping the normal installment size.')],
  [t('Reserva de caixa', 'Cash reserve'), t('Parte do dinheiro separado para BTC que fica guardada, para comprar se o preço cair mais ou para imprevistos.', 'The part of the money set aside for BTC that stays in cash, to buy if price falls further or for emergencies.')],
];

export function HowToRead() {
  const pal = usePalette();
  return (
    <div className="stack">
      <div className="section prose">
        <div className="kicker">{t('Como ler', 'How to read')}</div>
        <h2>{t('Três perguntas, sempre nesta ordem', 'Three questions, always in this order')}</h2>
        <p>
          {t('O Maré BTC parte de um princípio: ', 'Tide BTC starts from one principle: ')}
          <strong>{t('sem expansão de liquidez não há alta sustentável', 'without expanding liquidity there is no sustainable rally')}</strong>.
        </p>
        <ol>
          <li>
            <strong>{t('A liquidez está a favor?', 'Is liquidity supportive?')}</strong>{' '}
            {t('Liquidez global, condições financeiras, crédito, liquidez fiscal e quanto o dinheiro rende fora do BTC. Liquidez em alta costuma vir antes de retornos melhores, mas sem prazo fixo.', 'Global liquidity, financial conditions, credit, fiscal liquidity and how much money earns outside BTC. Rising liquidity tends to come before better returns, but with no fixed delay.')}
          </li>
          <li>
            <strong>{t('O preço está barato ou caro em relação ao custo da rede?', 'Is price cheap or expensive relative to the network’s cost?')}</strong>{' '}
            {t('MVRV, preço realizado, custo dos investidores de longo e curto prazo e corredor Power Law.', 'MVRV, realized price, the cost of long- and short-term holders and the Power Law corridor.')}
          </li>
          <li>
            <strong>{t('A estrutura e os fluxos confirmam?', 'Do structure and flows confirm?')}</strong>{' '}
            {t('ETFs, saldo das corretoras, funding, intervalo estilo Wyckoff, RSI e posição no ciclo.', 'ETFs, exchange balances, funding, Wyckoff-style range, RSI and position in the cycle.')}
          </li>
        </ol>

        <h3>{t('A nota (0–100)', 'The score (0–100)')}</h3>
        <p>{t('Média ponderada de seis grupos. Nota alta: condição historicamente boa para acumular. Nota baixa: risco elevado.', 'A weighted average of six groups. High score: a condition historically good for accumulating. Low score: high risk.')}</p>
        <ul className="weights">
          {BLOCKS.map((b) => (
            <li key={b.id}>
              <strong>{b.label}</strong> ({Math.round(b.weight * 100)}%): {b.description}
            </li>
          ))}
        </ul>
        <p className="small muted">
          {t('Faixas: 0–30 risco elevado · 30–45 cautela · 45–60 neutro · 60–75 acumulação gradual · 75+ acumulação forte.', 'Bands: 0–30 high risk · 30–45 caution · 45–60 neutral · 60–75 gradual accumulation · 75+ strong accumulation.')}
        </p>
      </div>

      <div className="section">
        <div className="kicker">{t('As quatro fases', 'The four phases')}</div>
        <h2>{t('Onde o mercado está no ciclo', 'Where the market is in the cycle')}</h2>
        <p className="small">
          {t(
            'O ciclo típico do BTC passa por Acumulação, Transição, Markup (alta), Distribuição (topo), Transição (pós-topo) e de volta à Acumulação. O modelo identifica em qual delas o mercado está a cada fechamento semanal.',
            'BTC’s typical cycle goes through Accumulation, Transition, Markup (rally), Distribution (top), Transition (post-top) and back to Accumulation. The model identifies which one the market is in at every weekly close.',
          )}
        </p>
        <div className="phase-cards">
          {(Object.keys(PHASES) as PhaseId[]).map((k) => (
            <div key={k} className="phase-card" style={{ borderTopColor: phaseColor(pal, k) }}>
              <div className="phase-card-title">{PHASES[k].label}</div>
              <p className="small">{PHASE_DETAIL[k].what}</p>
              <dl className="phase-dl">
                <dt>{t('Quando o modelo entra nesta fase', 'When the model enters this phase')}</dt>
                <dd>{PHASE_DETAIL[k].enter}</dd>
                <dt>{t('Quando sai', 'When it leaves')}</dt>
                <dd>{PHASE_DETAIL[k].exit}</dd>
                <dt>{t('O que o modelo faria nesta fase', 'What the model would do in this phase')}</dt>
                <dd>{PHASE_DETAIL[k].posture}</dd>
                <dt>{t('Quando aconteceu', 'When it happened')}</dt>
                <dd>{PHASE_DETAIL[k].history}</dd>
              </dl>
            </div>
          ))}
        </div>
      </div>

      <div className="section prose">
        <h3>{t('Regras de troca de fase, resumidas', 'Phase change rules, summarized')}</h3>
        <ol className="small">
          <li>
            {t('Distribuição', 'Distribution')}: MVRV ≥ {dec(PHASE_RULES.mvrvDistribution)}
            {t(
              ', ou acima de 80% do MVRV do topo anterior, se for menor (os topos vêm caindo: 4,7, 4,4, 2,9 e 2,3); ou de 480 a 620 dias depois do halving com MVRV de pelo menos 1,8; ou preço muito esticado com liquidez perdendo força.',
              ', or above 80% of the previous top’s MVRV, if lower (tops keep falling: 4.7, 4.4, 2.9 and 2.3); or 480 to 620 days after the halving with MVRV of at least 1.8; or a very stretched price with liquidity losing strength.',
            )}
          </li>
          <li>
            {t('Acumulação', 'Accumulation')}: MVRV &lt; {dec(PHASE_RULES.mvrvAccumulation)}
            {t(
              ', ou preço abaixo do custo de quem comprou nos últimos 5 meses, com preço barato e perto do custo de quem segura há mais tempo.',
              ', or price below the cost of buyers from the last 5 months, with a cheap price close to the cost of longer-term holders.',
            )}
          </li>
          <li>
            Markup:{' '}
            {t(
              `preço acima do custo de curto prazo e da média de 200 dias (com a média subindo) e liquidez ≥ ${PHASE_RULES.liquidityGate}. Sem liquidez, o máximo é Transição. Depois de um topo (Distribuição ou queda de mais de 30% desde a máxima), Markup só volta com o preço a menos de 10% da máxima ou após ${PHASE_RULES.postTopMinAccumulationWeeks} semanas em Acumulação.`,
              `price above short-term cost and the 200-day average (with the average rising) and liquidity ≥ ${PHASE_RULES.liquidityGate}. Without liquidity, the most it reaches is Transition. After a top (Distribution or a decline of more than 30% from the high), Markup only returns with price within 10% of the high or after ${PHASE_RULES.postTopMinAccumulationWeeks} weeks in Accumulation.`,
            )}
          </li>
          <li>{t('Transição: todo o resto (sinais mistos).', 'Transition: everything else (mixed signals).')}</li>
          <li>
            {t(
              `Para trocar de fase, a nova condição precisa se repetir por ${PHASE_RULES.confirmWeeks} fechamentos semanais seguidos. Extremos de MVRV (≥ 3 ou ≤ 1) trocam na hora.`,
              `To change phase, the new condition must repeat for ${PHASE_RULES.confirmWeeks} consecutive weekly closes. MVRV extremes (≥ 3 or ≤ 1) switch immediately.`,
            )}
          </li>
        </ol>

        <h3>{t('Nota e fase podem divergir', 'Score and phase can disagree')}</h3>
        <p>
          {t(
            'A fase diz onde o mercado está no ciclo; a nota diz quão favorável é o conjunto das condições. Exemplo comum: fase de Acumulação (preço barato) com nota neutra (liquidez e fluxos contra). Nesse caso o modelo compraria em parcelas e manteria dinheiro guardado, em vez de acelerar.',
            'The phase says where the market is in the cycle; the score says how favorable conditions are overall. A common example: an Accumulation phase (cheap price) with a neutral score (liquidity and flows against). In that case the model would buy in installments and keep cash aside, instead of speeding up.',
          )}
        </p>
        <p className="small muted">
          {t(
            'Os limites das notas são escolhas explícitas (em src/model/config.ts), não verdades de mercado. Resultados passados não garantem resultados futuros.',
            'The score thresholds are explicit choices (in src/model/config.ts), not market truths. Past results do not guarantee future results.',
          )}
        </p>
      </div>

      <div className="section prose" id="glossario">
        <div className="kicker">{t('Glossário', 'Glossary')}</div>
        <h2>{t('Os termos do painel, em linguagem simples', 'The overview’s terms, in plain language')}</h2>
        <dl className="glossary">
          {glossary().map(([term, d]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
