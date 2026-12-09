/**
 * Seção "Seguindo o ciclo": datas e dias entre halving, topo e fundo, e estratégias que compram e vendem
 * pelo ciclo (MVRV e relógio do halving), comparadas com o DCA. Simulações, não recomendação.
 */
import { useMemo } from 'react';
import type { Snapshot } from '../data/types';
import type { ModelOutput } from '../model';
import { CLOCK, NEXT_HALVING_EST, clockPhase, cycleReport, honestWindows, runCycleStrategies, type CycleStrategyId } from '../model/cycles';
import { t } from '../i18n';
import { fmtDate, fmtNum, fmtUsd } from '../lib/format';

const x = (v: number, d = 1) => `${fmtNum(v, v >= 100 ? 0 : d)}×`;
const drop = (v: number) => `${fmtNum(Math.abs(v), 0)}%`;
const range = (a: number[]) => `${fmtNum(Math.min(...a), 0)}–${fmtNum(Math.max(...a), 0)}`;
const year = (d: string) => d.slice(0, 4);

export function CycleSection({ m, snap }: { m: ModelOutput; snap: Snapshot }) {
  const rep = useMemo(() => cycleReport(snap), [snap]);
  const all = useMemo(() => runCycleStrategies(m.rows, rep, '2015-01-01'), [m.rows, rep]);
  const recent = useMemo(() => runCycleStrategies(m.rows, rep, '2021-01-01'), [m.rows, rep]);
  const C = rep.cycles;
  const done = C.filter((c) => c.ended);
  const last3 = done.slice(-3);
  const cur = C[C.length - 1];
  const T = rep.today;
  const clockNow = clockPhase(T.date);
  const hw = honestWindows(rep, cur.halving);
  const S = (list: typeof all, id: CycleStrategyId) => list.find((s) => s.id === id)!;
  const dca = S(all, 'dca');

  const STRATS: { id: CycleStrategyId; label: string; rule: string; note?: string }[] = [
    { id: 'dca', label: t('Comprar toda semana (DCA)', 'Buy every week (DCA)'), rule: t('Compra o aporte inteiro, toda semana. Nunca vende.', 'Buys the whole contribution every week. Never sells.') },
    {
      id: 'mvrv',
      label: t('Zonas de MVRV, sem vender', 'MVRV zones, no selling'),
      rule: t(
        'Compra 2× com MVRV abaixo de 1, 1,5× até 1,5, 1× até 2, 0,5× até 2,6 e pausa acima disso. Nunca vende.',
        'Buys 2× with MVRV below 1, 1.5× up to 1.5, 1× up to 2, 0.5× up to 2.6 and pauses above that. Never sells.',
      ),
    },
    {
      id: 'mvrvVenda',
      label: t('Zonas de MVRV, vendendo no topo', 'MVRV zones, selling at the top'),
      rule: t(
        'Igual à anterior, mas vende 5% do BTC por semana com MVRV acima de 2,6 e usa 10% do caixa por semana com MVRV abaixo de 1.',
        'Same as above, but sells 5% of BTC per week with MVRV above 2.6 and uses 10% of cash per week with MVRV below 1.',
      ),
    },
    {
      id: 'relogioHonesto',
      label: t('Relógio do halving (teste honesto)', 'Halving clock (honest test)'),
      rule: t(
        'Em cada ciclo, usa a média dos ciclos anteriores para prever quantos dias depois do halving vêm o topo e o fundo. Vende 8% do BTC por semana perto do topo previsto, compra 0,5× na queda e 2× (mais 10% do caixa) perto do fundo previsto.',
        'In each cycle, uses the average of previous cycles to predict how many days after the halving the top and bottom come. Sells 8% of BTC per week near the predicted top, buys 0.5× in the decline and 2× (plus 10% of cash) near the predicted bottom.',
      ),
    },
    {
      id: 'relogio',
      label: t('Relógio do halving (janelas ajustadas)', 'Halving clock (fitted windows)'),
      rule: t(
        `As mesmas regras, com janelas fixas tiradas destes ciclos: venda de ${CLOCK.sellFrom} a ${CLOCK.sellTo} dias depois do halving, compra forte de ${CLOCK.bearTo} a ${CLOCK.buyTo} dias.`,
        `The same rules, with fixed windows taken from these cycles: selling from ${CLOCK.sellFrom} to ${CLOCK.sellTo} days after the halving, heavy buying from ${CLOCK.bearTo} to ${CLOCK.buyTo} days.`,
      ),
      note: t('Acerta por construção: as janelas foram escolhidas olhando estes mesmos ciclos.', 'Right by construction: the windows were chosen by looking at these same cycles.'),
    },
    {
      id: 'perfeito',
      label: t('Topo e fundo perfeitos (impossível)', 'Perfect top and bottom (impossible)'),
      rule: t(
        'Vende tudo no dia exato do topo, guarda os aportes e compra tudo no dia exato do fundo. Só é possível olhando para trás; serve como teto.',
        'Sells everything on the exact top day, saves contributions and buys everything on the exact bottom day. Only possible in hindsight; it serves as a ceiling.',
      ),
    },
  ];

  const clockLabel = { alta: t('de alta, com compra normal', 'rally, with normal buying'), venda: t('de janela de topo, com vendas', 'top-window, with selling'), baixa: t('de queda, com compra reduzida', 'decline, with reduced buying'), compra: t('de janela de fundo, com compra forte', 'bottom-window, with heavy buying') }[clockNow];
  const bestReal = [...all].filter((s) => s.id !== 'perfeito' && s.id !== 'relogio').sort((a, b) => b.multiple - a.multiple)[0];

  return (
    <>
      <section className="section">
        <div className="kicker">{t('Seguindo o ciclo', 'Following the cycle')}</div>
        <h2>{t('Os dias entre halving, topo e fundo', 'The days between halving, top and bottom')}</h2>
        <p className="measure">
          {t(
            'O Bitcoin tem um ciclo de cerca de quatro anos ligado ao halving, o corte pela metade na emissão de novas moedas. Esta tabela mede, em cada ciclo, quantos dias passaram do halving até o topo, do topo até o fundo e do fundo até o topo seguinte.',
            'Bitcoin has a cycle of about four years tied to the halving, the cut in half of new coin issuance. This table measures, in each cycle, how many days passed from the halving to the top, from the top to the bottom and from the bottom to the next top.',
          )}
        </p>
        <div className="table-wrap">
          <table className="table cycles-table">
            <thead>
              <tr>
                <th>{t('Halving', 'Halving')}</th>
                <th>{t('Topo', 'Top')}</th>
                <th className="num">{t('Halving → topo (dias)', 'Halving → top (days)')}</th>
                <th>{t('Fundo', 'Bottom')}</th>
                <th className="num">{t('Topo → fundo (dias)', 'Top → bottom (days)')}</th>
                <th className="num">{t('Queda', 'Drop')}</th>
                <th className="num">{t('Fundo → próximo topo (dias)', 'Bottom → next top (days)')}</th>
              </tr>
            </thead>
            <tbody>
              {C.map((c) => (
                <tr key={c.halving}>
                  <td className="strong">{fmtDate(c.halving)}</td>
                  <td>
                    {fmtDate(c.top.date)}
                    <div className="xsmall muted">
                      {fmtUsd(c.top.price)} · MVRV {fmtNum(c.top.mvrv, 1)}
                    </div>
                  </td>
                  <td className="num">{c.daysHalvingToTop}</td>
                  <td>
                    {fmtDate(c.bottom.date)}
                    {c.bottom.provisional && <span className="xsmall tone-good"> {t('(mínima até agora)', '(lowest so far)')}</span>}
                    <div className="xsmall muted">
                      {fmtUsd(c.bottom.price)} · MVRV {fmtNum(c.bottom.mvrv, 2)}
                    </div>
                  </td>
                  <td className="num">
                    {c.daysTopToBottom}
                    {c.bottom.provisional ? '+' : ''}
                  </td>
                  <td className="num">−{drop(c.drawdown)}</td>
                  <td className="num">
                    {c.daysBottomToNextTop ?? '—'}
                    {c.gainBottomToNextTop && <div className="xsmall muted">{x(c.gainBottomToNextTop)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="chart-note">
          {t(
            'Topo: maior preço diário nos 800 dias depois do halving. Fundo: menor preço diário nos 600 dias depois do topo. No ciclo atual, o fundo ainda não está confirmado: é só a mínima até agora.',
            'Top: highest daily price within 800 days after the halving. Bottom: lowest daily price within 600 days after the top. In the current cycle, the bottom is not confirmed: it is only the lowest so far.',
          )}
        </p>

        <h3 style={{ marginTop: 28 }}>{t('Os padrões', 'The patterns')}</h3>
        <ul className="bullets measure">
          <li>
            <strong>{t('Do halving ao topo:', 'Halving to top:')}</strong>{' '}
            {t(
              `${range(C.slice(1).map((c) => c.daysHalvingToTop))} dias nos últimos três ciclos (cerca de 17 a 18 meses). Em 2013 foram ${C[0].daysHalvingToTop}.`,
              `${range(C.slice(1).map((c) => c.daysHalvingToTop))} days in the last three cycles (about 17 to 18 months). In 2013 it was ${C[0].daysHalvingToTop}.`,
            )}
          </li>
          <li>
            <strong>{t('Do topo ao fundo:', 'Top to bottom:')}</strong>{' '}
            {t(
              `${range(done.map((c) => c.daysTopToBottom))} dias, com quedas de ${range(done.map((c) => Math.abs(c.drawdown)))}%. As quedas estão ficando menores a cada ciclo.`,
              `${range(done.map((c) => c.daysTopToBottom))} days, with drops of ${range(done.map((c) => Math.abs(c.drawdown)))}%. The drops are getting smaller each cycle.`,
            )}
          </li>
          <li>
            <strong>{t('Do fundo ao topo seguinte:', 'Bottom to next top:')}</strong>{' '}
            {t(
              `${range(done.filter((c) => c.daysBottomToNextTop).map((c) => c.daysBottomToNextTop!))} dias, quase três anos, nos três ciclos. A alta de fundo a topo caiu de ${x(C[0].gainBottomToNextTop!)} para ${x(last3[last3.length - 1].gainBottomToNextTop ?? C[2].gainBottomToNextTop!)}.`,
              `${range(done.filter((c) => c.daysBottomToNextTop).map((c) => c.daysBottomToNextTop!))} days, almost three years, in all three cycles. The bottom-to-top gain fell from ${x(C[0].gainBottomToNextTop!)} to ${x(last3[last3.length - 1].gainBottomToNextTop ?? C[2].gainBottomToNextTop!)}.`,
            )}
          </li>
          <li>
            <strong>{t('O MVRV no topo está caindo:', 'MVRV at the top is falling:')}</strong>{' '}
            {t(
              `${C.map((c) => fmtNum(c.top.mvrv, 1)).join(' → ')}. Uma regra fixa como "vender quando o MVRV passar de 3" não teria vendido nada em 2021 nem em 2025. Já nos fundos, o MVRV ficou sempre abaixo de 1 (${C.map((c) => fmtNum(c.bottom.mvrv, 2)).join(', ')}).`,
              `${C.map((c) => fmtNum(c.top.mvrv, 1)).join(' → ')}. A fixed rule like "sell when MVRV goes above 3" would have sold nothing in 2021 or 2025. At bottoms, however, MVRV was always below 1 (${C.map((c) => fmtNum(c.bottom.mvrv, 2)).join(', ')}).`,
            )}
          </li>
        </ul>

        <div className="aside-note">
          <h3>{t('Onde estamos hoje', 'Where we are today')}</h3>
          <p>
            {t(
              `Em ${fmtDate(T.date)}: ${T.daysSinceHalving} dias desde o halving de ${year(cur.halving)} e ${T.daysSinceTop} dias desde o topo de ${fmtDate(cur.top.date)}. Nos ciclos anteriores, o fundo veio ${range(done.map((c) => c.daysTopToBottom))} dias depois do topo; o ciclo atual já passou desse intervalo. O MVRV está em ${fmtNum(T.mvrv, 2)}, abaixo de 1, como em todos os fundos anteriores.`,
              `On ${fmtDate(T.date)}: ${T.daysSinceHalving} days since the ${year(cur.halving)} halving and ${T.daysSinceTop} days since the ${fmtDate(cur.top.date)} top. In previous cycles, the bottom came ${range(done.map((c) => c.daysTopToBottom))} days after the top; the current cycle has already gone past that range. MVRV is at ${fmtNum(T.mvrv, 2)}, below 1, as at every previous bottom.`,
            )}
          </p>
          <p>
            {t(
              `Pelo relógio do halving, o ciclo está na fase ${clockLabel}.${hw ? ` Pela média dos ciclos anteriores, a janela de fundo vai de ${Math.round(hw.bearTo)} a ${Math.round(hw.buyTo)} dias depois do halving.` : ''} O próximo halving está estimado para ${fmtDate(NEXT_HALVING_EST)}, daqui a cerca de ${T.daysToNextHalving} dias. Isso descreve o que as regras fariam; não garante que o fundo já passou.`,
              `By the halving clock, the cycle is in the ${clockLabel} phase.${hw ? ` By the average of previous cycles, the bottom window runs from ${Math.round(hw.bearTo)} to ${Math.round(hw.buyTo)} days after the halving.` : ''} The next halving is estimated for ${fmtDate(NEXT_HALVING_EST)}, about ${T.daysToNextHalving} days from now. This describes what the rules would do; it does not guarantee the bottom has passed.`,
            )}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="kicker">{t('Comprar e vender pelo ciclo', 'Buying and selling by the cycle')}</div>
        <h2>{t('Estratégias que seguem o ciclo, testadas', 'Strategies that follow the cycle, tested')}</h2>
        <p className="measure">
          {t(
            'Mesmo aporte semanal para todas, caixa rendendo a T-bill de 3 meses, sem custos nem impostos. Na primeira coluna, desde 2015; na segunda, desde 2021, começando perto de um topo.',
            'Same weekly contribution for all, cash earning the 3-month T-bill, no costs or taxes. First column since 2015; second since 2021, starting near a top.',
          )}
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th rowSpan={2} style={{ minWidth: 260 }}>
                  {t('Estratégia', 'Strategy')}
                </th>
                <th colSpan={2} className="num group">
                  2015–{year(T.date)}
                </th>
                <th colSpan={2} className="num group">
                  2021–{year(T.date)}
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
              {STRATS.map((st) => {
                const a = S(all, st.id);
                const b = S(recent, st.id);
                const ref = st.id === 'perfeito' || st.id === 'relogio';
                return (
                  <tr key={st.id} className={ref ? 'muted' : ''}>
                    <td style={{ minWidth: 260 }}>
                      <span className="strong">{st.label}</span>
                      <div className="xsmall muted" style={{ maxWidth: 460, marginTop: 2 }}>
                        {st.rule}
                      </div>
                      {st.note && <div className="xsmall tone-good" style={{ marginTop: 2 }}>{st.note}</div>}
                    </td>
                    <td className={`num ${st.id === bestReal.id ? 'tone-good' : ''}`}>{x(a.multiple)}</td>
                    <td className="num">{drop(a.maxDrawdown)}</td>
                    <td className="num">{x(b.multiple, 2)}</td>
                    <td className="num">{drop(b.maxDrawdown)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="chart-note">
          {t(
            'As duas últimas linhas, em cinza, são referências e não estratégias possíveis: uma usa janelas escolhidas olhando estes mesmos ciclos, a outra sabe o dia exato do topo e do fundo. Em laranja, o melhor resultado entre as estratégias que dava para seguir em tempo real.',
            'The last two rows, in grey, are references rather than possible strategies: one uses windows chosen by looking at these same cycles, the other knows the exact top and bottom days. In orange, the best result among strategies that could be followed in real time.',
          )}
        </p>

        <h3 style={{ marginTop: 28 }}>{t('O que os testes mostram', 'What the tests show')}</h3>
        <ol className="steps">
          <li>
            <strong>{t('Comprar mais no fundo, sem vender, quase não muda nada.', 'Buying more at the bottom, without selling, barely changes anything.')}</strong>{' '}
            {t(
              `As zonas de MVRV sem venda multiplicaram por ${x(S(all, 'mvrv').multiple)}, praticamente o mesmo que o DCA (${x(dca.multiple)}). O dinheiro poupado nas fases caras volta para o BTC mais tarde, mas perde parte da alta.`,
              `MVRV zones without selling multiplied by ${x(S(all, 'mvrv').multiple)}, practically the same as DCA (${x(dca.multiple)}). The money saved during expensive phases goes back into BTC later, but misses part of the rally.`,
            )}
          </li>
          <li>
            <strong>{t('O que fez diferença foi vender perto do topo.', 'What made the difference was selling near the top.')}</strong>{' '}
            {t(
              `Vendendo aos poucos com MVRV acima de 2,6 e recomprando abaixo de 1, o resultado foi ${x(S(all, 'mvrvVenda').multiple)}, com pior queda de ${drop(S(all, 'mvrvVenda').maxDrawdown)} contra ${drop(dca.maxDrawdown)} do DCA. Mas o limite de 2,6 também foi tirado do passado, e o MVRV no topo vem caindo: em 2025 ele nem chegou lá.`,
              `Selling gradually with MVRV above 2.6 and buying back below 1, the result was ${x(S(all, 'mvrvVenda').multiple)}, with a worst drop of ${drop(S(all, 'mvrvVenda').maxDrawdown)} versus ${drop(dca.maxDrawdown)} for DCA. But the 2.6 limit was also taken from the past, and MVRV at the top keeps falling: in 2025 it did not even get there.`,
            )}
          </li>
          <li>
            <strong>{t('O relógio do halving funcionou, mesmo no teste honesto.', 'The halving clock worked, even in the honest test.')}</strong>{' '}
            {t(
              `Usando só os ciclos anteriores para prever as janelas, multiplicou por ${x(S(all, 'relogioHonesto').multiple)} desde 2015, contra ${x(dca.multiple)} do DCA, porque os três últimos ciclos tiveram durações muito parecidas. Com as janelas ajustadas a estes ciclos, chegaria a ${x(S(all, 'relogio').multiple)}, mas esse número só existe olhando para trás.`,
              `Using only previous cycles to predict the windows, it multiplied by ${x(S(all, 'relogioHonesto').multiple)} since 2015, versus ${x(dca.multiple)} for DCA, because the last three cycles had very similar durations. With windows fitted to these cycles it would reach ${x(S(all, 'relogio').multiple)}, but that number only exists in hindsight.`,
            )}
          </li>
          <li>
            <strong>{t('Nada chega perto do perfeito.', 'Nothing comes close to perfect.')}</strong>{' '}
            {t(
              `Saber o dia exato do topo e do fundo daria ${x(S(all, 'perfeito').multiple)}. A distância entre esse número e qualquer regra real mostra o quanto o ciclo é difícil de acertar na hora.`,
              `Knowing the exact top and bottom days would give ${x(S(all, 'perfeito').multiple)}. The gap between that number and any real rule shows how hard the cycle is to call in real time.`,
            )}
          </li>
          <li>
            <strong>{t('O maior risco é o ciclo mudar.', 'The biggest risk is the cycle changing.')}</strong>{' '}
            {t(
              `Estratégias que vendem no topo dependem de o próximo ciclo repetir os anteriores. São só quatro ciclos, as quedas e as altas estão ficando menores, e o ciclo atual já passou ${T.daysSinceTop - Math.max(...done.map((c) => c.daysTopToBottom))} dias da duração máxima de queda vista até hoje. Se o padrão quebrar, quem vendeu pode ficar de fora de uma alta.`,
              `Strategies that sell at the top depend on the next cycle repeating the previous ones. There are only four cycles, drops and rallies are getting smaller, and the current cycle is already ${T.daysSinceTop - Math.max(...done.map((c) => c.daysTopToBottom))} days past the longest decline seen so far. If the pattern breaks, those who sold may miss a rally.`,
            )}
          </li>
        </ol>
      </section>
    </>
  );
}
