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

        <h3>{t('Por que "Maré"', 'Why "Tide"')}</h3>
        <p>
          {t(
            'A ideia central do modelo é que o Bitcoin não sobe nem cai sozinho: ele é levado pela liquidez global, o volume de dinheiro que os bancos centrais e o sistema financeiro colocam ou retiram do mundo. Funciona como a maré. Quando a liquidez enche, ela levanta os preços dos ativos de risco, e o Bitcoin costuma ser um dos que mais sobem. Quando a liquidez vaza, nenhum barco fica de pé por muito tempo.',
            'In Portuguese the app is called "Maré", the word for tide. The model’s central idea is that Bitcoin does not rise or fall on its own: it is carried by global liquidity, the volume of money that central banks and the financial system add to or remove from the world. It works like the tide. When liquidity rises, it lifts the prices of risk assets, and Bitcoin is usually among those that rise the most. When liquidity ebbs, no boat stays afloat for long.',
          )}
        </p>
        <p>
          {t(
            'Como a maré, esse movimento tem ritmo e atraso: as mudanças de liquidez costumam chegar ao preço do Bitcoin cerca de 3 meses depois. Por isso o app tenta ler a maré antes que ela chegue, e cruza essa leitura com o que acontece na própria rede do Bitcoin (quanto os investidores pagaram pelas moedas, quem está comprando e quem está vendendo) e com o desenho do gráfico.',
            'Like the tide, this movement has a rhythm and a lag: changes in liquidity usually reach Bitcoin’s price about 3 months later. So the app tries to read the tide before it arrives, and crosses that reading with what happens on the Bitcoin network itself (how much investors paid for their coins, who is buying and who is selling) and with the shape of the chart.',
          )}
        </p>
        <p>
          {t('O nome resume a regra principal do modelo: ', 'The name sums up the model’s main rule: ')}
          <strong>{t('sem maré de liquidez, não há alta sustentável', 'without a tide of liquidity, there is no sustainable rally')}</strong>.
        </p>

        <h3>{t('O que o app faz', 'What the app does')}</h3>
        <ul>
          <li>{t('Dá uma nota de 0 a 100 para o momento do Bitcoin, juntando seis grupos de sinais.', 'Gives Bitcoin’s current moment a score from 0 to 100, combining six groups of signals.')}</li>
          <li>{t('Classifica a fase do ciclo: Acumulação, Transição, Markup (alta) ou Distribuição (topo).', 'Classifies the cycle phase: Accumulation, Transition, Markup (rally) or Distribution (top).')}</li>
          <li>{t('Mostra o que as regras do modelo fariam em cada fase, sempre sem alavancagem.', 'Shows what the model’s rules would do in each phase, always without leverage.')}</li>
          <li>{t('Escreve, a partir dos dados, os cenários possíveis, o que invalida a leitura atual e o que o modelo faria nesse caso.', 'Writes, from the data, the possible scenarios, what invalidates the current reading and what the model would do in that case.')}</li>
          <li>{t('Atualiza uma vez por semana, todo domingo à noite.', 'Updates once a week, every Sunday night.')}</li>
        </ul>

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
