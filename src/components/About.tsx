/** Seção "Sobre": o nome, a autoria, as fontes e as doações */
import { t } from '../i18n';
import { Donate } from './Donate';
export function About() {
  return (
    <div className="stack">
      <div className="section prose" id="sobre-app">
        <div className="kicker">{t('Sobre', 'About')}</div>
        <h2>{t('Maré BTC', 'Tide BTC')}</h2>
        <p className="lead">
          {t(
            'Uma leitura semanal do ciclo do Bitcoin, feita a partir da liquidez global, dos dados da rede e do gráfico.',
            'A weekly reading of the Bitcoin cycle, built from global liquidity, network data and the price chart.',
          )}
        </p>
        <p className="small muted">
          {t('Feito por', 'Made by')} <strong>@Rocha1839</strong>
        </p>

        <h3>{t('Por que "Maré"', 'Why "Tide"')}</h3>
        <p>
          {t(
            'O modelo parte de uma hipótese: a liquidez global, o volume de dinheiro que os bancos centrais e o sistema financeiro colocam ou retiram do mundo, funciona como uma maré para os ativos de risco. Quando ela enche, tende a levantar os preços, e o Bitcoin costuma estar entre os que mais sobem. Quando ela vaza, tende a pesar. A maré não explica tudo: é uma das forças que movem o preço, ao lado da demanda de investidores, das notícias e do próprio ciclo do Bitcoin.',
            'In Portuguese the app is called "Maré", the word for tide. The model starts from a hypothesis: global liquidity, the volume of money that central banks and the financial system add to or remove from the world, works like a tide for risk assets. When it rises, it tends to lift prices, and Bitcoin is usually among those that rise the most. When it ebbs, it tends to weigh. The tide does not explain everything: it is one of the forces that move the price, alongside investor demand, news and Bitcoin’s own cycle.',
          )}
        </p>
        <p>
          {t(
            'Como a maré, esse movimento leva tempo para chegar ao preço, mas o atraso não é fixo: varia de um ciclo para outro. Por isso o app acompanha a direção da maré e cruza essa leitura com o que acontece na própria rede do Bitcoin (quanto os investidores pagaram pelas moedas, quem está comprando e quem está vendendo) e com o desenho do gráfico.',
            'Like the tide, this movement takes time to reach the price, but the lag is not fixed: it varies from one cycle to the next. So the app follows the direction of the tide and crosses that reading with what happens on the Bitcoin network itself (how much investors paid for their coins, who is buying and who is selling) and with the shape of the chart.',
          )}
        </p>
        <p>
          {t('O nome resume a regra principal do modelo: ', 'The name sums up the model’s main rule: ')}
          <strong>{t('sem liquidez a favor, o modelo não confirma uma fase de alta', 'without supportive liquidity, the model does not confirm a rally phase')}</strong>.{' '}
          {t(
            'Para chamar o momento de fase de alta (Markup), o modelo exige preço acima do custo médio dos compradores recentes, preço acima da média de 200 dias com a média subindo e nota de liquidez de pelo menos 50. Se o preço sobe com a liquidez abaixo de 50, ele chama de Transição. É uma regra de prudência, não uma lei do mercado: o Bitcoin já subiu com liquidez fraca, como em 2024, puxado pelos ETFs. Essa regra muda só o nome da fase; o que o modelo faria depende da nota geral.',
            'To call the moment a rally phase (Markup), the model requires price above the recent buyers’ average cost, price above the 200-day average with the average rising, and a liquidity score of at least 50. If price rises with liquidity below 50, it calls it Transition. It is a prudence rule, not a law of the market: Bitcoin has risen with weak liquidity, as in 2024, pulled by ETFs. This rule only changes the name of the phase; what the model would do depends on the overall score.',
          )}
        </p>

        <h3>{t('O que o app faz', 'What the app does')}</h3>
        <ul>
          <li>{t('Dá uma nota de 0 a 100 para o momento do Bitcoin, juntando seis grupos de sinais.', 'Gives Bitcoin’s current moment a score from 0 to 100, combining six groups of signals.')}</li>
          <li>{t('Classifica a fase do ciclo: Acumulação, Transição, Markup (alta) ou Distribuição (topo).', 'Classifies the cycle phase: Accumulation, Transition, Markup (rally) or Distribution (top).')}</li>
          <li>{t('Mostra o que as regras do modelo fariam em cada fase, sempre sem alavancagem.', 'Shows what the model’s rules would do in each phase, always without leverage.')}</li>
          <li>{t('Escreve, a partir dos dados, os cenários possíveis, o que invalida a leitura atual e o que o modelo faria nesse caso.', 'Writes, from the data, the possible scenarios, what invalidates the current reading and what the model would do in that case.')}</li>
          <li>{t('Atualiza uma vez por semana, todo domingo à noite.', 'Updates once a week, every Sunday night.')}</li>
        </ul>

        <h3>{t('Um modelo de longo prazo, no gráfico semanal', 'A long-term model, on the weekly chart')}</h3>
        <p>
          {t(
            'O Maré BTC é feito para quem pensa em meses e anos, não em dias. Todos os cálculos usam o tempo gráfico semanal: cada ponto é o fechamento de uma semana, e os sinais só mudam quando uma semana fecha. Movimentos de um dia ou de algumas horas não alteram a nota, a fase nem o que o modelo faria.',
            'Tide BTC is built for people who think in months and years, not days. Every calculation uses the weekly timeframe: each point is a weekly close, and signals only change when a week closes. Moves over a day or a few hours do not change the score, the phase or what the model would do.',
          )}
        </p>
        <p>
          {t(
            'Os dados são coletados e o modelo é recalculado uma vez por semana, no domingo à noite, no início da semana. A nota é avaliada contra o que o Bitcoin fez nos 12 meses seguintes, e as fases do ciclo costumam durar meses. Por isso o app não serve para operar no curto prazo, como day trade ou swing trade.',
            'Data is collected and the model is recalculated once a week, on Sunday night, at the start of the week. The score is evaluated against what Bitcoin did over the following 12 months, and cycle phases usually last months. That is why the app is not meant for short-term trading, such as day trading or swing trading.',
          )}
        </p>

        <h3>{t('O que o modelo é, e o que não é', 'What the model is, and what it is not')}</h3>
        <p>
          {t(
            'O Maré BTC descreve onde o mercado está hoje. Ele junta, num só lugar, o que se pode medir com dados públicos: o preço comparado ao custo médio de quem tem bitcoin (o MVRV), a fase do ciclo contada a partir do halving, a direção da liquidez global e para onde vão os fluxos de corretoras e ETFs. Essas medidas são reais e mostram, por exemplo, se o mercado está caro ou barato em relação ao que os investidores pagaram, ou se o dinheiro está entrando ou saindo.',
            'Tide BTC describes where the market stands today. It brings together, in one place, what can be measured with public data: the price against the average cost of those who hold bitcoin (MVRV), the cycle phase counted from the halving, the direction of global liquidity and where exchange and ETF flows are going. These measures are real and show, for example, whether the market is expensive or cheap relative to what investors paid, or whether money is coming in or going out.',
          )}
        </p>
        <p>
          {t(
            'O modelo não prevê o preço com precisão, e nenhuma ferramenta consegue. Nos testes com dados de 2015 a 2026, todas essas medidas juntas explicam cerca de 10% do movimento do Bitcoin nos três meses seguintes, e menos ainda quando o teste usa só a informação que existia em cada data. O resto vem de notícias, de decisões de grandes compradores e vendedores e do comportamento dos investidores, que nenhum indicador antecipa. Além disso, o Bitcoin teve só três ciclos completos, pouco para separar um padrão de uma coincidência.',
            'The model does not forecast the price precisely, and no tool can. In tests with data from 2015 to 2026, all these measures together explain about 10% of Bitcoin’s move over the next three months, and even less when the test uses only the information that existed at each date. The rest comes from news, from decisions by large buyers and sellers and from investor behavior, which no indicator anticipates. Bitcoin has also had only three complete cycles, too few to tell a pattern from a coincidence.',
          )}
        </p>
        <p>
          {t(
            'Por isso a nota, a fase e "o que o modelo faria" servem para entender o momento e calibrar o risco, não para acertar o dia de comprar ou vender.',
            'So the score, the phase and "what the model would do" are for understanding the moment and calibrating risk, not for picking the day to buy or sell.',
          )}
        </p>

        <h3>{t('Fontes de dados', 'Data sources')}</h3>
        <p className="small">
          {t(
            'CoinMetrics Community (preço, MVRV e fluxos de corretoras), BGeometrics (custos de holders, derivativos e ETFs), FRED do Federal Reserve de St. Louis (bancos centrais, crédito, juros e dólar) e Fiscal Data do Tesouro dos EUA (recompras de títulos). Todas são públicas e gratuitas.',
            'CoinMetrics Community (price, MVRV and exchange flows), BGeometrics (holder costs, derivatives and ETFs), FRED from the St. Louis Federal Reserve (central banks, credit, rates and the dollar) and Fiscal Data from the US Treasury (bond buybacks). All are public and free.',
          )}
        </p>

        <h3>{t('Aviso', 'Notice')}</h3>
        <p className="small muted">
          {t(
            'O Maré BTC é uma ferramenta de estudo. O que aparece como "o que o modelo faria" é uma simulação das regras do modelo, não uma recomendação de investimento: não considera a sua situação financeira, o seu prazo nem a sua tolerância a risco, e resultados passados não garantem resultados futuros.',
            'Tide BTC is a study tool. What appears as "what the model would do" is a simulation of the model’s rules, not investment advice: it does not consider your financial situation, time horizon or risk tolerance, and past results do not guarantee future results.',
          )}
        </p>
      </div>
      <Donate />
    </div>
  );
}
