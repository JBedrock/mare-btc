/**
 * Aba "DCA × modelo": o que as simulações mostram sobre comprar toda semana versus seguir o modelo,
 * e as possibilidades entre os dois extremos. Nada aqui é recomendação: são simulações com dados passados.
 */
import { useMemo } from 'react';
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Snapshot } from '../data/types';
import type { ModelOutput } from '../model';
import type { StrategyResult } from '../model/backtest';
import { runValidation } from '../model/validation';
import { t } from '../i18n';
import { fmtDate, fmtMonth, fmtNum, fmtSigned, fmtUsd } from '../lib/format';
import { usePalette } from '../lib/palette';
import { CycleSection } from './CycleSection';

const pct0 = (v: number | null | undefined) => (v == null ? '—' : Math.abs(v) < 0.5 ? '0%' : fmtSigned(v, 0, '%'));
const x = (v: number, d = 1) => `${fmtNum(v, d)}×`;
/** tamanho da queda, sem sinal (o texto já diz "cair") */
const drop = (v: number) => `${fmtNum(Math.abs(v), 0)}%`;

/** Mistura de duas estratégias (cada uma recebe uma fração do aporte): soma das séries */
function blend(a: StrategyResult, b: StrategyResult, wa: number) {
  let peak = 0;
  let maxDd = 0;
  const series = a.series.map((p, k) => {
    const value = wa * p.value + (1 - wa) * b.series[k].value;
    peak = Math.max(peak, value);
    maxDd = Math.min(maxDd, peak > 0 ? (value / peak - 1) * 100 : 0);
    return { t: p.t, value, invested: p.invested };
  });
  const last = series[series.length - 1];
  return { multiple: last.value / last.invested, maxDrawdown: maxDd, series };
}

interface Row {
  id: string;
  label: string;
  what: string;
  is: { multiple: number; maxDrawdown: number };
  oos: { multiple: number; maxDrawdown: number };
}

export function Strategies({ m, snap }: { m: ModelOutput; snap: Snapshot }) {
  const pal = usePalette();
  const v = useMemo(() => runValidation(snap, m), [snap, m]);
  const B = m.backtest;
  const get = (S: StrategyResult[], id: StrategyResult['id']) => S.find((s) => s.id === id)!;
  const [dca, modelo, fixa, guiado] = (['dca', 'modelo', 'fixa', 'guiado'] as const).map((id) => get(B.strategies, id));
  const [oDca, oModelo, oFixa, oGuiado] = (['dca', 'modelo', 'fixa', 'guiado'] as const).map((id) => get(v.oos.strategies, id));
  const mix = blend(dca, modelo, 0.5);
  const oMix = blend(oDca, oModelo, 0.5);
  const share = Math.round(B.avgBtcShare);
  const oCostGain = oDca.avgCost && oGuiado.avgCost ? (1 - oGuiado.avgCost / oDca.avgCost) * 100 : null;
  const startY = B.from.slice(0, 4);
  const endY = B.to.slice(0, 4);

  const rows: Row[] = [
    {
      id: 'dca',
      label: t('Comprar toda semana (DCA)', 'Buy every week (DCA)'),
      what: t('Todo o aporte vira BTC, sempre.', 'The whole contribution becomes BTC, always.'),
      is: dca,
      oos: oDca,
    },
    {
      id: 'guiado',
      label: t('DCA guiado pelo modelo', 'Model-guided DCA'),
      what: t(
        'Nunca vende. O modelo só muda o tamanho da compra semanal pela liquidez (de 0,5× a 1,5×); o que não é comprado espera em caixa.',
        'Never sells. The model only changes the size of the weekly purchase by liquidity (0.5× to 1.5×); what is not bought waits in cash.',
      ),
      is: guiado,
      oos: oGuiado,
    },
    {
      id: 'mix',
      label: t('Metade DCA, metade regras do modelo', 'Half DCA, half model rules'),
      what: t('O aporte é dividido em dois: metade compra sempre, metade segue as regras do modelo.', 'The contribution is split: half always buys, half follows the model’s rules.'),
      is: mix,
      oos: oMix,
    },
    {
      id: 'modelo',
      label: t('Regras do modelo (com caixa)', 'Model rules (with cash)'),
      what: t(
        `Mira uma fatia de BTC definida pela liquidez e compra ou vende aos poucos para chegar nela; em média ficou com ${share}% em BTC.`,
        `Targets a BTC share set by liquidity and buys or sells gradually to reach it; on average it held ${share}% in BTC.`,
      ),
      is: modelo,
      oos: oModelo,
    },
    {
      id: 'fixa',
      label: t(`Fatia fixa de ${share}% em BTC`, `Fixed ${share}% in BTC`),
      what: t('Mesma fatia média de BTC das regras do modelo, mas sem olhar o mercado.', 'Same average BTC share as the model’s rules, but ignoring the market.'),
      is: fixa,
      oos: oFixa,
    },
  ];
  const bestIs = Math.max(...rows.map((r) => r.is.multiple));
  const bestOos = Math.max(...rows.map((r) => r.oos.multiple));

  const chartData = dca.series.map((d, k) => ({
    t: d.t,
    dca: d.value,
    guiado: guiado.series[k].value,
    mix: mix.series[k].value,
    modelo: modelo.series[k].value,
    invested: d.invested,
  }));
  const lines = [
    { key: 'dca', label: rows[0].label, color: pal.ink, w: 2.2 },
    { key: 'guiado', label: rows[1].label, color: pal.blue, w: 2.6 },
    { key: 'mix', label: rows[2].label, color: pal.grey, w: 1.8 },
    { key: 'modelo', label: rows[3].label, color: pal.red, w: 1.8 },
  ];

  return (
    <div className="stack">
      <section className="section">
        <div className="kicker">{t('DCA × modelo', 'DCA vs model')}</div>
        <h2 className="headline">{t('Comprar toda semana, seguir o modelo ou seguir o ciclo?', 'Buy every week, follow the model or follow the cycle?')}</h2>
        <p className="lead">
          {t(
            `Nas simulações de ${startY} a ${endY}, comprar BTC toda semana rendeu mais do que seguir as regras do modelo. Esta aba explica por que isso acontece, em que situações o modelo foi melhor, quantos dias separam halving, topo e fundo em cada ciclo, e como se saíram regras que compram e vendem seguindo o ciclo.`,
            `In the ${startY}–${endY} simulations, buying BTC every week returned more than following the model’s rules. This tab explains why, when the model did better, how many days separate halving, top and bottom in each cycle, and how rules that buy and sell following the cycle performed.`,
          )}
        </p>
      </section>

      <section className="section">
        <div className="kicker">{t('Os números', 'The numbers')}</div>
        <h2>{t('Cinco formas de investir o mesmo dinheiro', 'Five ways to invest the same money')}</h2>
        <p className="measure">
          {t(
            'Todas recebem o mesmo aporte toda semana. O dinheiro em caixa rende o juro do título americano de 3 meses. "Multiplicou por" é o valor final dividido pelo total aportado; "pior queda" é a maior perda do patrimônio, do pico ao fundo, no caminho.',
            'All receive the same contribution every week. Cash earns the 3-month US T-bill rate. "Multiple" is the final value divided by the total contributed; "worst drop" is the largest peak-to-trough loss of the portfolio along the way.',
          )}
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th rowSpan={2} style={{ minWidth: 240 }}>
                  {t('Estratégia', 'Strategy')}
                </th>
                <th colSpan={2} className="num group">
                  {startY}–{endY}
                </th>
                <th colSpan={2} className="num group">
                  2021–{endY}
                </th>
              </tr>
              <tr>
                <th className="num">{t('Multiplicou por', 'Multiple')}</th>
                <th className="num">{t('Pior queda', 'Worst drop')}</th>
                <th className="num">{t('Multiplicou por', 'Multiple')}</th>
                <th className="num">{t('Pior queda', 'Worst drop')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ minWidth: 240 }}>
                    <span className="strong">{r.label}</span>
                    <div className="xsmall muted" style={{ maxWidth: 420, marginTop: 2 }}>
                      {r.what}
                    </div>
                  </td>
                  <td className={`num ${r.is.multiple === bestIs ? 'tone-good' : ''}`}>{x(r.is.multiple)}</td>
                  <td className="num">{pct0(r.is.maxDrawdown)}</td>
                  <td className={`num ${r.oos.multiple === bestOos ? 'tone-good' : ''}`}>{x(r.oos.multiple, 2)}</td>
                  <td className="num">{pct0(r.oos.maxDrawdown)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="chart-note">
          {t(
            `Em laranja, o melhor resultado de cada período. A coluna ${startY}–${endY} usa o modelo atual, ajustado olhando esses mesmos anos. A coluna 2021–${endY} usa o modelo calibrado só com dados até 2020, num período que ele nunca viu, e começa perto do topo de 2021.`,
            `In orange, the best result in each period. The ${startY}–${endY} column uses the current model, tuned looking at those same years. The 2021–${endY} column uses the model calibrated only with data through 2020, over a period it never saw, starting near the 2021 top.`,
          )}
        </p>
      </section>

      <section className="section chart-section">
        <div className="kicker">{t('No caminho', 'Along the way')}</div>
        <h2>{t(`Valor do patrimônio, ${startY}–${endY}`, `Portfolio value, ${startY}–${endY}`)}</h2>
        <ul className="chart-key">
          {lines.map((l) => (
            <li key={l.key}>
              <i className="k-thick" style={{ ['--c' as string]: l.color }} />
              {l.label}
            </li>
          ))}
          <li>
            <i className="k-dash" style={{ ['--c' as string]: pal.muted }} />
            {t('Total aportado', 'Total contributed')}
          </li>
        </ul>
        <div className="chart-box tall">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke={pal.hair} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={fmtMonth}
                stroke={pal.ink}
                tick={{ fontSize: 13, fill: pal.ink }}
                minTickGap={56}
                padding={{ left: 14, right: 18 }}
                tickMargin={8}
              />
              <YAxis
                scale="log"
                domain={[1000, 'dataMax']}
                ticks={[1e3, 1e4, 1e5, 1e6, 1e7]}
                allowDataOverflow
                tickFormatter={(v: number) => (v >= 1e6 ? `${fmtNum(v / 1e6, 0)} ${t('mi', 'M')}` : `${fmtNum(v / 1e3, 0)} ${t('mil', 'k')}`)}
                stroke={pal.ink}
                tick={{ fontSize: 13, fill: pal.ink }}
                width={64}
              />
              <Tooltip
                content={({ active, payload, label }) =>
                  active && payload?.length && label != null ? (
                    <div className="tip">
                      <div className="tip-date">{fmtDate(new Date(Number(label)).toISOString())}</div>
                      {payload.map((p) => (
                        <div key={String(p.dataKey)} className="tip-row">
                          <i style={{ background: p.color }} />
                          <span>{p.name}</span>
                          <b>{fmtNum(Number(p.value), 0)}</b>
                        </div>
                      ))}
                    </div>
                  ) : null
                }
              />
              <Line dataKey="invested" name={t('Total aportado', 'Total contributed')} stroke={pal.muted} strokeDasharray="4 4" dot={false} strokeWidth={1.4} isAnimationActive={false} />
              {lines.map((l) => (
                <Line key={l.key} dataKey={l.key} name={l.label} stroke={l.color} dot={false} strokeWidth={l.w} isAnimationActive={false} />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="chart-note">
          <strong>{t('Como ler.', 'How to read.')}</strong>{' '}
          {t(
            'Escala logarítmica: a mesma distância vertical é a mesma variação percentual. Valores em unidades de aporte (100 por semana). Repare nas quedas de 2018, 2022 e 2026: as linhas que ficam só em BTC caem muito mais, e as que guardam caixa caem menos, mas sobem menos nas altas.',
            'Log scale: the same vertical distance is the same percentage change. Values in contribution units (100 per week). Look at the drops of 2018, 2022 and 2026: the lines fully in BTC fall much further, while those holding cash fall less but also rise less in rallies.',
          )}
        </p>
      </section>

      <section className="section">
        <div className="kicker">{t('Os achados', 'The findings')}</div>
        <h2>{t('O que as simulações mostram', 'What the simulations show')}</h2>
        <ol className="steps">
          <li>
            <strong>{t('No período longo, o DCA ganhou porque o BTC subiu muito.', 'Over the long period, DCA won because BTC rose a lot.')}</strong>{' '}
            {t(
              `De ${startY} a ${endY}, comprar toda semana multiplicou o dinheiro por ${x(dca.multiple)}, contra ${x(modelo.multiple)} das regras do modelo. Num mercado que sobe dezenas de vezes, qualquer estratégia que deixa parte do dinheiro em caixa fica para trás.`,
              `From ${startY} to ${endY}, buying every week multiplied money by ${x(dca.multiple)}, versus ${x(modelo.multiple)} for the model’s rules. In a market that rises dozens of times, any strategy that keeps part of the money in cash falls behind.`,
            )}
          </li>
          <li>
            <strong>{t('O preço do DCA é aguentar quedas enormes.', 'The price of DCA is enduring huge drops.')}</strong>{' '}
            {t(
              `No caminho, o patrimônio de quem comprou toda semana chegou a cair ${drop(dca.maxDrawdown)}. Com as regras do modelo, a pior queda foi ${drop(modelo.maxDrawdown)}. No papel é fácil; na prática, é nessas quedas que muita gente desiste e vende no fundo.`,
              `Along the way, the portfolio of someone buying every week fell as much as ${drop(dca.maxDrawdown)}. With the model’s rules, the worst drop was ${drop(modelo.maxDrawdown)}. It is easy on paper; in practice, these are the drops where many people give up and sell at the bottom.`,
            )}
          </li>
          <li>
            <strong>{t('Comparado com o mesmo risco, o modelo agrega valor.', 'Compared at the same risk, the model adds value.')}</strong>{' '}
            {t(
              `As regras do modelo ficaram, em média, com ${share}% em BTC. Uma carteira fixa com essa mesma fatia multiplicou o dinheiro por ${x(fixa.multiple)}, contra ${x(modelo.multiple)} do modelo. Ou seja, ajustar a fatia pela liquidez agrega valor; só não compensa ter menos BTC num mercado que sobe muito.`,
              `The model’s rules held, on average, ${share}% in BTC. A fixed portfolio with that same share multiplied money by ${x(fixa.multiple)}, versus ${x(modelo.multiple)} for the model. In other words, adjusting the share by liquidity adds value; it just does not make up for holding less BTC in a market that rises a lot.`,
            )}
          </li>
          <li>
            <strong>{t('Começando perto de um topo, o modelo foi melhor.', 'Starting near a top, the model did better.')}</strong>{' '}
            {t(
              `De 2021 a ${endY}, o DCA multiplicou por ${x(oDca.multiple, 2)}, com queda de até ${drop(oDca.maxDrawdown)}; as regras do modelo, por ${x(oModelo.multiple, 2)}, com queda de até ${drop(oModelo.maxDrawdown)}. Quem começa a investir num momento caro sofre bem menos com o modelo.`,
              `From 2021 to ${endY}, DCA multiplied by ${x(oDca.multiple, 2)}, with drops of up to ${drop(oDca.maxDrawdown)}; the model’s rules by ${x(oModelo.multiple, 2)}, with drops of up to ${drop(oModelo.maxDrawdown)}. Someone who starts investing at an expensive moment suffers far less with the model.`,
            )}
          </li>
          <li>
            <strong>{t('O DCA guiado ficou perto do DCA comum.', 'Guided DCA stayed close to plain DCA.')}</strong>{' '}
            {t(
              `Sem nunca vender, comprando mais com a liquidez a favor e menos com ela contra, o DCA guiado pagou em média ${fmtUsd(guiado.avgCost)} por BTC, contra ${fmtUsd(dca.avgCost)} do DCA comum, e rendeu ${x(guiado.multiple)} contra ${x(dca.multiple)} de ${startY} a ${endY}. De 2021 a ${endY}, rendeu ${x(oGuiado.multiple, 2)} contra ${x(oDca.multiple, 2)} do DCA${oCostGain != null ? `, pagando em média ${fmtUsd(oGuiado.avgCost)} por BTC contra ${fmtUsd(oDca.avgCost)}` : ''}. Mudar só o tamanho das compras, sem nunca vender, pouco altera o resultado.`,
              `Without ever selling, buying more with liquidity in favor and less with it against, guided DCA paid on average ${fmtUsd(guiado.avgCost)} per BTC, versus ${fmtUsd(dca.avgCost)} for plain DCA, and returned ${x(guiado.multiple)} versus ${x(dca.multiple)} from ${startY} to ${endY}. From 2021 to ${endY}, it returned ${x(oGuiado.multiple, 2)} versus ${x(oDca.multiple, 2)} for DCA${oCostGain != null ? `, paying on average ${fmtUsd(oGuiado.avgCost)} per BTC versus ${fmtUsd(oDca.avgCost)}` : ''}. Changing only the size of purchases, without ever selling, barely changes the result.`,
            )}
          </li>
        </ol>
      </section>

      <CycleSection m={m} snap={snap} />

      <section className="section">
        <div className="kicker">{t('As possibilidades', 'The possibilities')}</div>
        <h2>{t('Os caminhos entre os dois extremos', 'The paths between the two extremes')}</h2>
        <p className="measure">
          {t(
            'Não existe a melhor estratégia para todo mundo. Cada caminho troca retorno por tranquilidade de um jeito diferente. Estes são os perfis que as simulações sugerem, sem ser recomendação para ninguém:',
            'There is no best strategy for everyone. Each path trades return for peace of mind differently. These are the profiles the simulations suggest, as a recommendation to no one:',
          )}
        </p>
        <div className="essay">
          <div>
            <h3>{t('DCA puro', 'Plain DCA')}</h3>
            <p>
              {t(
                'O mais simples e, num ciclo longo de alta, o que mais rendeu. Combina com quem tem prazo de muitos anos e consegue ver o patrimônio cair 80% sem vender. O modelo, nesse caso, serve só para entender o momento, não para decidir.',
                'The simplest and, over a long bull cycle, the one that returned the most. It fits someone with a horizon of many years who can watch their portfolio fall 80% without selling. In that case, the model only helps to understand the moment, not to decide.',
              )}
            </p>
          </div>
          <div>
            <h3>{t('DCA guiado', 'Guided DCA')}</h3>
            <p>
              {t(
                'Mantém o hábito de comprar sem nunca vender, mas compra mais quando a liquidez está a favor e menos quando está contra. Nas simulações, ficou perto do DCA comum: como nunca vende, a pior queda também fica parecida.',
                'Keeps the habit of buying without ever selling, but buys more when liquidity is in favor and less when it is against. In the simulations, it stayed close to plain DCA: since it never sells, the worst drop is also similar.',
              )}
            </p>
          </div>
          <div>
            <h3>{t('Metade e metade', 'Half and half')}</h3>
            <p>
              {t(
                `Metade do aporte compra sempre e metade segue as regras do modelo. Fica no meio do caminho: ${x(mix.multiple)} com pior queda de ${drop(mix.maxDrawdown)} de ${startY} a ${endY}. É um jeito de não depender só do modelo nem só da sorte de começar na hora certa.`,
                `Half of the contribution always buys and half follows the model’s rules. It lands in the middle: ${x(mix.multiple)} with a worst drop of ${drop(mix.maxDrawdown)} from ${startY} to ${endY}. It is a way to depend neither only on the model nor only on the luck of starting at the right time.`,
              )}
            </p>
          </div>
          <div>
            <h3>{t('Seguir o ciclo, vendendo perto do topo', 'Following the cycle, selling near the top')}</h3>
            <p>
              {t(
                'Foi o que mais rendeu nos testes: comprar mais com MVRV baixo ou na janela de fundo do relógio do halving, e vender em etapas perto do topo. Depende de o próximo ciclo se parecer com os anteriores, e de ter disciplina para vender quando todo mundo está otimista e comprar quando todo mundo tem medo.',
                'It returned the most in the tests: buying more with low MVRV or in the halving clock’s bottom window, and selling in steps near the top. It depends on the next cycle resembling the previous ones, and on the discipline to sell when everyone is optimistic and buy when everyone is afraid.',
              )}
            </p>
          </div>
          <div>
            <h3>{t('Regras do modelo', 'Model rules')}</h3>
            <p>
              {t(
                'Para quem quer quedas menores e aceita render menos nos anos de euforia. Ajusta a fatia em BTC pela liquidez, comprando ou vendendo aos poucos, e guarda caixa. Reduziu a pior queda e protegeu quem começou perto de um topo.',
                'For someone who wants smaller drops and accepts lower returns in euphoric years. It adjusts the BTC share by liquidity, buying or selling gradually, and holds cash. It reduced the worst drop and protected those who started near a top.',
              )}
            </p>
          </div>
        </div>
        <h3 style={{ marginTop: 28 }}>{t('O que ainda dá para testar', 'What could still be tested')}</h3>
        <ul className="bullets measure">
          <li>
            {t(
              'Outros limites de liquidez no lugar de 40 e 60, testados só com dados novos, para não ajustar a regra ao passado.',
              'Other liquidity thresholds instead of 40 and 60, tested only on new data, so the rule is not fitted to the past.',
            )}
          </li>
          <li>{t('Outras proporções na mistura, como 70% DCA e 30% regras do modelo.', 'Other blend ratios, such as 70% DCA and 30% model rules.')}</li>
          <li>{t('Custos, impostos e câmbio, que pesam mais nas estratégias que vendem.', 'Costs, taxes and currency conversion, which weigh more on strategies that sell.')}</li>
          <li>{t('Começar em datas diferentes, para ver quanto o resultado depende do ponto de partida.', 'Different start dates, to see how much the result depends on the starting point.')}</li>
        </ul>
      </section>

      <section className="section">
        <div className="kicker">{t('Cuidados', 'Caveats')}</div>
        <ul className="bullets measure small">
          <li>
            {t(
              'São simulações com dados passados, sem custos nem impostos. Três ciclos completos é pouco para conclusões firmes.',
              'These are simulations on past data, without costs or taxes. Three complete cycles is little for firm conclusions.',
            )}
          </li>
          <li>
            {t(
              `O resultado de ${startY}–${endY} usa um modelo ajustado olhando esses anos e tende a parecer melhor do que seria no futuro.`,
              `The ${startY}–${endY} result uses a model tuned by looking at those years and tends to look better than it would in the future.`,
            )}
          </li>
          <li>
            {t(
              'A mistura "metade e metade" foi calculada somando as duas simulações, cada uma com metade do aporte.',
              'The "half and half" blend was calculated by adding the two simulations, each with half of the contribution.',
            )}
          </li>
        </ul>
        <p className="disclaimer">
          {t(
            'Nada nesta aba é recomendação de investimento. Resultados passados não garantem resultados futuros, e o Bitcoin pode cair muito mais do que nas simulações.',
            'Nothing in this tab is investment advice. Past results do not guarantee future results, and Bitcoin can fall much further than in the simulations.',
          )}
        </p>
      </section>
    </div>
  );
}

