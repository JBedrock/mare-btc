/**
 * Aba "Limites": para que serve o modelo, para que não serve, limitações e como o autor usa.
 */
import type { ModelOutput } from '../model';
import type { Snapshot } from '../data/types';
import { t } from '../i18n';
import { fmtNum, fmtSigned } from '../lib/format';

const pct0 = (v: number | null | undefined) => (v == null ? '—' : Math.abs(v) < 0.5 ? '0%' : fmtSigned(v, 0, '%'));

function Item({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li>
      <strong>{title}</strong> {children}
    </li>
  );
}

export function Limits({ m, snap }: { m: ModelOutput; snap: Snapshot }) {
  const B = m.backtest;
  const hi = B.byBand.find((b) => b.id === '60-75')!;
  const [dca, modelo] = B.strategies;
  const stale = Object.values(snap.sources).filter((s) => s.status !== 'ok');
  const bl = m.latest.score.blocks;

  return (
    <div className="stack">
      <section className="section">
        <div className="kicker">{t('Limites', 'Limits')}</div>
        <h2 className="headline">{t('Para que serve o Maré BTC, e para que não serve', 'What Tide BTC is for, and what it is not for')}</h2>
        <p className="lead">
          {t(
            'O modelo resume, numa nota e numa fase, se o momento do Bitcoin parece favorável ou desfavorável para acumular. É uma bússola, não uma previsão. Esta página explica o que ele faz bem, onde falha e como usá-lo com cuidado.',
            'The model sums up, in a score and a phase, whether Bitcoin’s moment looks favorable or unfavorable for accumulating. It is a compass, not a forecast. This page explains what it does well, where it fails and how to use it carefully.',
          )}
        </p>
      </section>

      <section className="use-grid">
        <div className="use-col use-good">
          <h3 className="use-title">{t('Para que serve', 'What it is for')}</h3>
          <ul className="bullets">
            <Item title={t('Saber se o BTC está barato ou caro', 'Knowing whether BTC is cheap or expensive')}>
              {t(
                `em relação ao que os investidores pagaram e à liquidez do mundo. É o que o modelo faz melhor: no histórico, notas entre 60 e 75 foram seguidas de alta mediana de ${pct0(hi.median.r52)} em 12 meses.`,
                `relative to what investors paid and to world liquidity. This is what the model does best: historically, scores between 60 and 75 were followed by a median rise of ${pct0(hi.median.r52)} over 12 months.`,
              )}
            </Item>
            <Item title={t('Ajustar o ritmo de um plano que já existe.', 'Adjusting the pace of an existing plan.')}>
              {t(
                'Para quem já investe um valor fixo por mês, o modelo mostra quando suas regras manteriam, acelerariam ou reduziriam esse ritmo, e quanto deixariam guardado.',
                'For someone who already invests a fixed monthly amount, the model shows when its rules would keep, speed up or slow that pace, and how much they would keep in cash.',
              )}
            </Item>
            <Item title={t('Ter regras definidas antes da emoção.', 'Having rules set before emotions kick in.')}>
              {t(
                'As regras de invalidação dizem, com antecedência, o que mudaria a leitura e o que o modelo faria nesse caso. Isso ajuda a não decidir no pânico nem na euforia.',
                'The invalidation rules state in advance what would change the reading and what the model would do in that case. This helps avoid decisions made in panic or euphoria.',
              )}
            </Item>
            <Item title={t('Entender o contexto.', 'Understanding the context.')}>
              {t(
                'O painel junta liquidez global, juros, dólar, dados da rede e fluxos de ETFs num lugar só, em linguagem simples.',
                'The overview brings together global liquidity, rates, the dollar, network data and ETF flows in one place, in plain language.',
              )}
            </Item>
            <Item title={t('Estudar ciclos.', 'Studying cycles.')}>
              {t('A aba "12 anos" mostra como o modelo teria lido cada fase desde 2015, com acertos e erros.', 'The "12 years" tab shows how the model would have read each phase since 2015, hits and misses included.')}
            </Item>
          </ul>
        </div>
        <div className="use-col use-bad">
          <h3 className="use-title">{t('Para que não serve', 'What it is not for')}</h3>
          <ul className="bullets">
            <Item title={t('Operações de curto prazo.', 'Short-term trading.')}>
              {t('O modelo descreve o estado do mercado uma vez por semana. Não diz nada sobre amanhã ou a próxima semana.', 'The model describes the state of the market once a week. It says nothing about tomorrow or next week.')}
            </Item>
            <Item title={t('Acertar o fundo ou o topo exato.', 'Calling the exact bottom or top.')}>
              {t(
                'A Acumulação pode durar meses e incluir quedas fortes. Em dezembro de 2026, o preço caiu mais de 25% numa semana com o modelo já em Acumulação.',
                'Accumulation can last months and include sharp drops. In December 2026, price fell more than 25% in a week with the model already in Accumulation.',
              )}
            </Item>
            <Item title={t('Dizer quanto do seu patrimônio colocar em BTC.', 'Telling you how much of your wealth to put in BTC.')}>
              {t('Isso depende de renda, reservas, prazo e tolerância a perdas, coisas que o modelo não conhece.', 'That depends on income, savings, time horizon and tolerance for losses, which the model does not know.')}
            </Item>
            <Item title={t('Justificar alavancagem.', 'Justifying leverage.')}>
              {t('Nenhuma regra usa dinheiro emprestado. As maiores quedas aconteceram justamente perto de fundos.', 'No rule uses borrowed money. The biggest drops happened precisely near bottoms.')}
            </Item>
            <Item title={t('Recomendar investimentos.', 'Giving investment advice.')}>
              {t('O app mostra o que as regras do modelo fariam. Não é recomendação para ninguém.', 'The app shows what the model’s rules would do. It is not a recommendation to anyone.')}
            </Item>
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="kicker">{t('Limitações', 'Limitations')}</div>
        <h2>{t('O que pode estar errado', 'What may be wrong')}</h2>
        <div className="essay">
          <div>
            <h3>{t('Nos dados', 'In the data')}</h3>
            <ul className="bullets small">
              <Item title={t('A liquidez global é uma aproximação.', 'Global liquidity is an approximation.')}>
                {t(
                  'Soma Fed, BCE, Banco do Japão e o M2 dos EUA, mas não inclui o banco central da China nem o M2 de outros países.',
                  'It adds up the Fed, ECB, Bank of Japan and US M2, but leaves out China’s central bank and other countries’ M2.',
                )}
              </Item>
              <Item title={t('Alguns dados chegam atrasados.', 'Some data arrives late.')}>
                {t('O M2 americano e o balanço do Banco do Japão são mensais e saem com 1 a 2 meses de atraso.', 'US M2 and the Bank of Japan balance sheet are monthly and come out 1 to 2 months late.')}
              </Item>
              <Item title={t('Histórico curto em algumas séries.', 'Short history in some series.')}>
                {t(
                  'O custo dos holders só existe desde dez/2022, os fluxos de ETF desde jan/2024 e o spread de crédito, nos últimos 3 anos.',
                  'Holder costs only exist since Dec 2022, ETF flows since Jan 2024 and the credit spread for the last 3 years.',
                )}
              </Item>
              <Item title={t('Atualização semanal.', 'Weekly updates.')}>
                {t(
                  'O modelo é recalculado todo domingo à noite. Entre uma atualização e outra, os números da tela não mudam, mesmo que o preço se mova muito.',
                  'The model is recalculated every Sunday night. Between updates the numbers on screen do not change, even if price moves a lot.',
                )}
              </Item>
              <Item title={t('Fontes gratuitas podem falhar.', 'Free sources can fail.')}>
                {t('Quando uma fonte não atualiza, o app usa o dado anterior e mostra um aviso.', 'When a source does not update, the app uses the previous data and shows a warning.')}
                {stale.length > 0
                  ? t(` Nesta coleta, ${stale.length} fonte(s) estão nessa situação.`, ` In this collection, ${stale.length} source(s) are in that situation.`)
                  : t(' Nesta coleta, todas as fontes atualizaram.', ' In this collection, every source updated.')}
              </Item>
            </ul>
          </div>
          <div>
            <h3>{t('No método', 'In the method')}</h3>
            <ul className="bullets small">
              <Item title={t('Limites e pesos são escolhas.', 'Thresholds and weights are choices.')}>
                {t('"MVRV 2,6 marca topo" ou "liquidez pesa 20%" foram escolhidos olhando o passado. Outros valores razoáveis dariam notas um pouco diferentes.', '"MVRV 2.6 marks a top" or "liquidity weighs 20%" were chosen by looking at the past. Other reasonable values would give slightly different scores.')}
              </Item>
              <Item title={t('Limites de topo tirados dos ciclos passados.', 'Top thresholds taken from past cycles.')}>
                {t(
                  'A janela de 480 a 620 dias depois do halving e o limite de 80% do MVRV do topo anterior foram escolhidos olhando os topos de 2017, 2021 e 2025. Só o próximo ciclo vai confirmar se funcionam.',
                  'The 480–620 day window after the halving and the 80% of the previous top’s MVRV threshold were chosen by looking at the 2017, 2021 and 2025 tops. Only the next cycle will confirm whether they work.',
                )}
              </Item>
              <Item title={t('A liquidez não tem prazo fixo.', 'Liquidity has no fixed lag.')}>
                {t('Nos testes de 2015 a 2026, liquidez em alta veio antes de retornos melhores em média, mas o atraso mudou com o período e nenhum se sustentou de forma confiável. A previsão de retorno feita só com ela errou mais que a média histórica, por causa de 2020.', 'In tests from 2015 to 2026, rising liquidity came before better returns on average, but the lag changed with the period and none held up reliably. A return forecast made with it alone missed by more than the historical average, because of 2020.')}
              </Item>
              <Item title={t('Wyckoff simplificado.', 'Simplified Wyckoff.')}>
                {t('O app detecta o intervalo de preço e o "spring", mas não rotula todos os eventos do método nem usa volume.', 'The app detects the price range and the "spring", but does not label every event of the method or use volume.')}
              </Item>
              <Item title={t('Regras fixas sofrem com mudanças de regime.', 'Fixed rules suffer from regime changes.')}>
                {t('Limites aprendidos com juro zero deixam de fazer sentido com juros de 5%.', 'Thresholds learned with zero rates stop making sense with 5% rates.')}
              </Item>
            </ul>
          </div>
          <div>
            <h3>{t('Na validação', 'In the validation')}</h3>
            <ul className="bullets small">
              <Item title={t('Os resultados históricos estão inflados.', 'Historical results are inflated.')}>
                {t(
                  'No teste honesto, com o modelo calibrado só até 2020, a força do sinal caiu pela metade (correlação de 0,51 para 0,23).',
                  'In the honest test, with the model calibrated only through 2020, signal strength halved (correlation from 0.51 to 0.23).',
                )}
              </Item>
              <Item title={t('Poucos ciclos.', 'Few cycles.')}>
                {t('São só três ciclos completos. Padrões vistos três vezes podem não se repetir.', 'There are only three complete cycles. Patterns seen three times may not repeat.')}
              </Item>
              <Item title={t('Seguir as regras rendeu menos que comprar toda semana.', 'Following the rules returned less than buying every week.')}>
                {t(
                  `De 2015 a 2026, as regras multiplicaram o dinheiro por ${fmtNum(modelo.multiple, 1)}, contra ${fmtNum(dca.multiple, 1)} de quem comprou BTC toda semana. Em troca, as quedas foram menores (${pct0(modelo.maxDrawdown)} contra ${pct0(dca.maxDrawdown)}).`,
                  `From 2015 to 2026, the rules multiplied money by ${fmtNum(modelo.multiple, 1)}, versus ${fmtNum(dca.multiple, 1)} for buying BTC every week. In return, drawdowns were smaller (${pct0(modelo.maxDrawdown)} versus ${pct0(dca.maxDrawdown)}).`,
                )}
              </Item>
              <Item title={t('O filtro pós-topo ainda não foi validado.', 'The post-top filter is not yet validated.')}>
                {t('Foi criado depois de ver o repique de 2026 e só será testado nos próximos ciclos.', 'It was built after seeing the 2026 bounce and will only be tested in future cycles.')}
              </Item>
            </ul>
          </div>
          <div>
            <h3>{t('No mundo real', 'In the real world')}</h3>
            <ul className="bullets small">
              <Item title={t('Eventos imprevisíveis.', 'Unpredictable events.')}>
                {t(
                  'Regulação, quebras de empresas, ataques ou riscos tecnológicos podem derrubar o preço sem aviso nos dados. A queda de dezembro de 2026, ligada ao medo de computação quântica, é um exemplo.',
                  'Regulation, company failures, attacks or technological risks can knock price down with no warning in the data. The December 2026 drop, tied to fears about quantum computing, is an example.',
                )}
              </Item>
              <Item title={t('O mercado muda.', 'The market changes.')}>
                {t('ETFs e empresas com BTC no balanço mudaram quem compra e quem vende. Ciclos futuros podem ser diferentes.', 'ETFs and companies holding BTC changed who buys and who sells. Future cycles may be different.')}
              </Item>
              <Item title={t('Sem custos nem impostos.', 'No costs or taxes.')}>
                {t('As simulações não descontam taxas, spreads, impostos e câmbio.', 'The simulations do not deduct fees, spreads, taxes or currency conversion.')}
              </Item>
            </ul>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="kicker">{t('Uso responsável', 'Careful use')}</div>
        <h2>{t('Boas práticas para ler o modelo', 'Good practices for reading the model')}</h2>
        <p className="small muted">
          {t('São cuidados gerais de leitura, não recomendações de investimento.', 'These are general reading practices, not investment advice.')}
        </p>
        <ol className="steps">
          <Item title={t('Ter um plano antes de olhar o modelo.', 'Have a plan before looking at the model.')}>
            {t(
              'As regras do modelo supõem um valor mensal que não aperta o orçamento, uma fatia máxima do patrimônio em BTC e um prazo de pelo menos 4 anos, um ciclo inteiro.',
              'The model’s rules assume a monthly amount that does not strain the budget, a maximum share of wealth in BTC and a horizon of at least 4 years, a full cycle.',
            )}
          </Item>
          <Item title={t('Reserva de emergência fica fora do BTC.', 'An emergency fund stays outside BTC.')}>
            {t('O "dinheiro guardado" do modelo é outra coisa: é o dinheiro já destinado ao BTC que espera uma oportunidade.', 'The model’s "cash aside" is something else: it is money already set aside for BTC, waiting for an opportunity.')}
          </Item>
          <Item title={t('Uma leitura por semana.', 'One reading per week.')}>
            {t('O modelo atualiza no domingo à noite. Os sinais são semanais; o preço do dia a dia não muda a leitura.', 'The model updates on Sunday night. Its signals are weekly; day-to-day price does not change the reading.')}
          </Item>
          <Item title={t('O modelo ajusta o ritmo, não faz tudo ou nada.', 'The model adjusts the pace; it never goes all in or all out.')}>
            {t('Passar de 1× para 1,25× ou 0,75× é muito diferente de vender tudo ou colocar tudo de uma vez.', 'Going from 1× to 1.25× or 0.75× is very different from selling everything or going all in at once.')}
          </Item>
          <Item title={t('As regras de invalidação vêm antes.', 'Invalidation rules come first.')}>
            {t('O que o modelo faria se a leitura estiver errada já está definido antes, por escrito.', 'What the model would do if the reading is wrong is set in advance, in writing.')}
          </Item>
          <Item title={t('Esperar confirmação.', 'Wait for confirmation.')}>
            {t('Se uma fonte estiver desatualizada ou a fase tiver acabado de mudar, a leitura da semana seguinte é mais confiável.', 'If a source is stale or the phase has just changed, the following week’s reading is more reliable.')}
          </Item>
        </ol>
      </section>

      <section className="section">
        <div className="kicker">{t('Sinais de alerta', 'Warning signs')}</div>
        <h2>{t('Quando desconfiar da leitura', 'When to distrust the reading')}</h2>
        <ul className="bullets measure">
          <Item title={t('A fase acabou de mudar.', 'The phase just changed.')}>{t('Trocas recentes podem se desfazer em uma ou duas semanas.', 'Recent changes can reverse within a week or two.')}</Item>
          <Item title={t('A nota mudou por causa de um indicador só.', 'The score moved because of one indicator.')}>
            {t('Confira na aba "Indicadores" o que mais pesou.', 'Check the "Indicators" tab for what weighed most.')}
          </Item>
          <Item title={t('Os grupos discordam fortemente.', 'The groups strongly disagree.')}>
            {t(
              `Hoje o preço está muito barato (${Math.round(bl.valuation ?? 0)}/100), mas a liquidez (${Math.round(bl.liquidez ?? 0)}/100) e os fluxos (${Math.round(bl.fluxos ?? 0)}/100) estão contra. Nesses casos, a nota fica no meio e a incerteza é maior do que o número sugere.`,
              `Today price is very cheap (${Math.round(bl.valuation ?? 0)}/100), but liquidity (${Math.round(bl.liquidez ?? 0)}/100) and flows (${Math.round(bl.fluxos ?? 0)}/100) are against. In such cases the score sits in the middle and uncertainty is greater than the number suggests.`,
            )}
          </Item>
          <Item title={t('Situações sem precedente.', 'Unprecedented situations.')}>
            {t('Uma crise sistêmica, uma mudança nas regras do Bitcoin ou um risco tecnológico novo estão fora do que o modelo aprendeu.', 'A systemic crisis, a change to Bitcoin’s rules or a new technological risk are outside what the model learned.')}
          </Item>
        </ul>
        <p className="disclaimer">
          {t(
            'O Maré BTC é uma ferramenta de estudo, feita com dados públicos. Mostra o que as regras do modelo fariam; não é recomendação de investimento. Resultados passados não garantem resultados futuros, e o Bitcoin pode cair muito mais do que qualquer cenário mostrado.',
            'Tide BTC is a study tool built on public data. It shows what the model’s rules would do; it is not investment advice. Past results do not guarantee future results, and Bitcoin can fall much further than any scenario shown.',
          )}
        </p>
      </section>
    </div>
  );
}
