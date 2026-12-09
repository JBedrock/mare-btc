/**
 * Seção "Teste fora da amostra": modelo calibrado só com dados até 2020, testado em 2021–2026.
 */
import { useMemo } from 'react';
import type { Snapshot } from '../data/types';
import type { ModelOutput } from '../model';
import { PHASES, type PhaseId } from '../model/phases';
import { runValidation } from '../model/validation';
import { fmtNum, fmtSigned } from '../lib/format';
import { phaseColor, usePalette } from '../lib/palette';
import { isEn, t } from '../i18n';

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mesAno = (iso: string) => (isEn() ? `${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : `${MES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`);
const pct0 = (v: number | null | undefined) => (v == null ? '—' : Math.abs(v) < 0.5 ? '0%' : fmtSigned(v, 0, '%'));
const num2 = (v: number | null | undefined) => (v == null ? '—' : fmtNum(v, 2));

function PhaseStrip({ segs, from, to }: { segs: { phase: PhaseId; start: string; end: string }[]; from: string; to: string }) {
  const pal = usePalette();
  const start0 = Date.parse(from);
  const span = Date.parse(to) - start0;
  return (
    <div className="vstrip">
      {segs.map((s) => {
        const a = (Date.parse(s.start) - start0) / span;
        const b = (Date.parse(s.end) - start0 + 7 * 864e5) / span;
        return (
          <span
            key={s.start}
            title={`${PHASES[s.phase].label}: ${mesAno(s.start)} ${t('a', 'to')} ${mesAno(s.end)}`}
            style={{ left: `${a * 100}%`, width: `${Math.max(0.4, (b - a) * 100)}%`, background: phaseColor(pal, s.phase) }}
          />
        );
      })}
    </div>
  );
}

export function Validation({ m, snap }: { m: ModelOutput; snap: Snapshot }) {
  const v = useMemo(() => runValidation(snap, m), [snap, m]);
  const pal = usePalette();
  const O = v.oos;
  const R = v.ref;
  const band = (b: typeof O, id: string) => b.byBand.find((x) => x.id === id)!;
  const phase = (b: typeof O, id: string) => b.byPhase.find((x) => x.id === id)!;
  const [dca, modelo, fixa] = O.strategies;
  const hi = band(O, '60-75');
  const lo = band(O, '30-45');
  const acc = phase(O, 'acumulacao');
  const mk = phase(O, 'markup');
  const base = O.baseline;
  const years = O.years.map((y) => y.year);
  const lastYear = years[years.length - 1];
  const timingGain = modelo.multiple / fixa.multiple - 1;

  const fixShare = fixa.label.match(/\d+%/)?.[0] ?? '';
  const pos = (x: number | null | undefined) => `${fmtNum(x, 0)}%`;

  return (
    <section className="section" id="validacao">
      <div className="kicker">{t('Teste fora da amostra', 'Out-of-sample test')}</div>
      <h2>{t(`O modelo calibrado só até 2020 funcionou em 2021–${lastYear}?`, `Did the model calibrated only through 2020 work in 2021–${lastYear}?`)}</h2>
      <p className="measure">
        {t(
          'A análise de 12 anos tem um problema: os limites do modelo foram escolhidos olhando esses mesmos anos. Para um teste honesto, recalibramos o modelo usando só dados até 31/12/2020 e o colocamos para funcionar de 2021 até hoje, um período que ele nunca viu. Nesse intervalo houve o topo de 2021, a queda de 2022, a máxima de 2025 e a queda de 2026.',
          'The 12-year analysis has a problem: the model’s thresholds were chosen by looking at those same years. For an honest test, we recalibrated the model using only data through Dec 31, 2020 and ran it from 2021 to today, a period it had never seen. That span includes the 2021 top, the 2022 crash, the 2025 high and the 2026 decline.',
        )}
      </p>

      <details className="small measure" style={{ marginBottom: 16 }}>
        <summary>{t('Como o modelo foi recalibrado', 'How the model was recalibrated')}</summary>
        <ul className="bullets">
          <li>
            <strong>{t('Limites de cada indicador:', 'Each indicator’s thresholds:')}</strong>{' '}
            {t(
              'cada indicador passou a usar a sua própria faixa de 2014–2020. Nota 100 no melhor 10% dos valores do período, nota 0 no pior 10%.',
              'each indicator now uses its own 2014–2020 range. Score 100 at the best 10% of the period’s values, score 0 at the worst 10%.',
            )}
          </li>
          <li>
            <strong>{t('Pesos dos grupos:', 'Group weights:')}</strong>{' '}
            {t(
              'cada grupo recebeu peso proporcional ao quanto sua nota antecipou o retorno do BTC nos 12 meses seguintes, medido só até 2020. Grupos que não ajudaram ficaram com peso zero.',
              'each group was weighted by how well its score anticipated BTC’s return over the next 12 months, measured only through 2020. Groups that did not help got zero weight.',
            )}
          </li>
          <li>
            <strong>{t('Fases:', 'Phases:')}</strong>{' '}
            {t(
              'os limites de MVRV viraram percentis do MVRV de 2014–2020. O corredor Power Law foi reajustado só com preços até 2020.',
              'the MVRV thresholds became percentiles of 2014–2020 MVRV. The Power Law corridor was refitted with prices only through 2020.',
            )}
          </li>
          <li>
            <strong>{t('O que ficou de fora:', 'What was left out:')}</strong>{' '}
            {t(
              `indicadores sem dados antes de 2021 (${v.dataGaps.join(', ').toLowerCase()}) e o filtro pós-topo, criado depois de olhar o repique de 2026.`,
              `indicators with no data before 2021 (${v.dataGaps.join(', ').toLowerCase()}) and the post-top filter, built after seeing the 2026 bounce.`,
            )}
          </li>
        </ul>
      </details>

      <div className="figures figures-sm">
        <div>
          <div className="figure">
            {pct0(hi.median.r52)} <span className="muted" style={{ fontSize: '0.5em' }}>vs {pct0(base.median.r52)}</span>
          </div>
          <div className="small muted">
            {t(
              `retorno mediano em 12 meses com nota entre 60 e 75, contra todas as semanas (${pos(hi.positive52)} das vezes positivo)`,
              `median 12-month return with a score between 60 and 75, versus all weeks (positive ${pos(hi.positive52)} of the time)`,
            )}
          </div>
        </div>
        <div>
          <div className="figure">
            {pct0(acc.median.r52)} <span className="muted" style={{ fontSize: '0.5em' }}>vs {pct0(base.median.r52)}</span>
          </div>
          <div className="small muted">
            {t(
              `retorno mediano em 12 meses a partir de uma semana de Acumulação (${pos(acc.positive52)} das vezes positivo)`,
              `median 12-month return from an Accumulation week (positive ${pos(acc.positive52)} of the time)`,
            )}
          </div>
        </div>
        <div>
          <div className="figure">
            {num2(v.corr.train)} → {num2(v.corr.testCalibrated)}
          </div>
          <div className="small muted">
            {t(
              'correlação entre a nota e o retorno dos 12 meses seguintes: no treino (até 2020) e no teste (2021 em diante)',
              'correlation between the score and the next 12-month return: in training (through 2020) and in the test (2021 onward)',
            )}
          </div>
        </div>
      </div>

      <h3>{t('O que deu certo', 'What worked')}</h3>
      <ul className="bullets measure">
        <li>
          <strong>{t('A nota continuou separando bons e maus momentos.', 'The score kept separating good and bad moments.')}</strong>{' '}
          {t(
            `Em dados que o modelo nunca viu, notas entre 60 e 75 foram seguidas de alta mediana de ${pct0(hi.median.r52)} em 12 meses, contra ${pct0(base.median.r52)} da média do período e ${pct0(lo.median.r52)} nas notas entre 30 e 45.`,
            `On data the model had never seen, scores between 60 and 75 were followed by a median gain of ${pct0(hi.median.r52)} over 12 months, versus ${pct0(base.median.r52)} for the period average and ${pct0(lo.median.r52)} for scores between 30 and 45.`,
          )}
        </li>
        <li>
          <strong>{t('A fase de Acumulação acertou os fundos.', 'The Accumulation phase caught the bottoms.')}</strong>{' '}
          {t(
            `O modelo calibrado até 2020 marcou Acumulação em 2022–23 e em 2026, e o retorno mediano em 12 meses a partir dessas semanas foi ${pct0(acc.median.r52)}.`,
            `The model calibrated through 2020 marked Accumulation in 2022–23 and in 2026, and the median 12-month return from those weeks was ${pct0(acc.median.r52)}.`,
          )}
        </li>
        <li>
          <strong>{t('As regras protegeram nas quedas.', 'The rules protected during declines.')}</strong>{' '}
          {t(
            `Começando em jan/2021, perto de um topo, as regras multiplicaram o dinheiro por ${fmtNum(modelo.multiple, 2)}, contra ${fmtNum(dca.multiple, 2)} de quem comprou BTC toda semana. A pior queda do patrimônio foi ${pct0(modelo.maxDrawdown)}, contra ${pct0(dca.maxDrawdown)}.`,
            `Starting in Jan 2021, near a top, the rules multiplied money by ${fmtNum(modelo.multiple, 2)}, versus ${fmtNum(dca.multiple, 2)} for buying BTC every week. The worst portfolio drawdown was ${pct0(modelo.maxDrawdown)}, versus ${pct0(dca.maxDrawdown)}.`,
          )}
        </li>
      </ul>

      <h3>{t('O que deu errado', 'What did not work')}</h3>
      <ul className="bullets measure">
        <li>
          <strong>{t('O sinal ficou mais fraco.', 'The signal got weaker.')}</strong>{' '}
          {t(
            `A correlação caiu de ${num2(v.corr.train)} no treino para ${num2(v.corr.testCalibrated)} no teste. Mesmo o modelo atual, que já viu esses anos, só chega a ${num2(v.corr.testCurrent)} em 2021–${lastYear}.`,
            `Correlation fell from ${num2(v.corr.train)} in training to ${num2(v.corr.testCalibrated)} in the test. Even the current model, which has seen these years, only reaches ${num2(v.corr.testCurrent)} in 2021–${lastYear}.`,
          )}
        </li>
        <li>
          <strong>{t('Markup falhou sem o filtro pós-topo.', 'Markup failed without the post-top filter.')}</strong>{' '}
          {t(
            `As poucas semanas de Markup (${mk.weeks}) caíram em repiques de 2021, com retorno mediano em 12 meses de ${pct0(mk.median.r52)}. Isso confirma a necessidade do filtro, que ainda precisa ser validado no futuro.`,
            `The few Markup weeks (${mk.weeks}) landed on 2021 bounces, with a median 12-month return of ${pct0(mk.median.r52)}. This confirms the need for the filter, which still has to be validated in the future.`,
          )}
        </li>
        <li>
          <strong>{t('O timing quase não agregou.', 'Timing barely added value.')}</strong>{' '}
          {t(
            `Contra uma carteira com a mesma fatia média de BTC (${fixShare}), as regras renderam só ${fmtSigned(timingGain * 100, 0, '%')} a mais (${fmtNum(modelo.multiple, 2)} contra ${fmtNum(fixa.multiple, 2)}). A maior parte da proteção veio de ter caixa, não de acertar o momento.`,
            `Against a portfolio with the same average BTC share (${fixShare}), the rules returned only ${fmtSigned(timingGain * 100, 0, '%')} more (${fmtNum(modelo.multiple, 2)} versus ${fmtNum(fixa.multiple, 2)}). Most of the protection came from holding cash, not from timing.`,
          )}
        </li>
        <li>
          <strong>{t('Limites fixos sofrem com mudança de regime.', 'Fixed thresholds suffer from regime changes.')}</strong>{' '}
          {t(
            'Em 2014–2020 os juros americanos ficaram quase sempre perto de zero, então o modelo calibrado aprendeu que um T-bill acima de 2% já é "muito alto". De 2022 em diante, com juros de 4% a 5%, esse indicador ficou travado em nota zero.',
            'In 2014–2020 US rates were almost always near zero, so the calibrated model learned that a T-bill above 2% is already "very high". From 2022 on, with rates of 4% to 5%, that indicator was stuck at a score of zero.',
          )}
        </li>
      </ul>

      <h3>{t(`Resultados por faixa de nota, 2021–${lastYear}`, `Results by score band, 2021–${lastYear}`)}</h3>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{t('Nota', 'Score')}</th>
              <th className="num">{t('Semanas (calibrado até 2020)', 'Weeks (calibrated to 2020)')}</th>
              <th className="num">{t('Mediana 12 meses', 'Median 12 months')}</th>
              <th className="num">{t('Subiu em 12 meses', 'Up after 12 months')}</th>
              <th className="num">{t('Semanas (modelo atual)', 'Weeks (current model)')}</th>
              <th className="num">{t('Mediana 12 meses', 'Median 12 months')}</th>
              <th className="num">{t('Subiu em 12 meses', 'Up after 12 months')}</th>
            </tr>
          </thead>
          <tbody>
            {O.byBand.map((b, k) => {
              const r = R.byBand[k];
              return (
                <tr key={b.id}>
                  <td className="strong">{b.label}</td>
                  <td className="num">{b.weeks}</td>
                  <td className={`num ${(b.median.r52 ?? 0) < -0.5 ? 'tone-bad' : ''}`}>{b.weeks ? pct0(b.median.r52) : '—'}</td>
                  <td className="num">{b.positive52 == null ? '—' : pos(b.positive52)}</td>
                  <td className="num muted">{r.weeks}</td>
                  <td className="num muted">{r.weeks ? pct0(r.median.r52) : '—'}</td>
                  <td className="num muted">{r.positive52 == null ? '—' : pos(r.positive52)}</td>
                </tr>
              );
            })}
            <tr>
              <td className="strong">{t('Todas as semanas', 'All weeks')}</td>
              <td className="num">{base.weeks}</td>
              <td className="num">{pct0(base.median.r52)}</td>
              <td className="num">{pos(base.positive52)}</td>
              <td className="num muted" colSpan={3} />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="chart-note">
        {t(
          'As colunas em cinza mostram o modelo atual no mesmo período, só como referência: ele foi ajustado olhando esses anos, então não é um teste justo. Faixas com poucas semanas (como 75–100) não permitem conclusões.',
          'The grey columns show the current model over the same period, for reference only: it was tuned looking at these years, so it is not a fair test. Bands with few weeks (such as 75–100) do not support conclusions.',
        )}
      </p>

      <h3>{t(`Fases marcadas em 2021–${lastYear}`, `Phases marked in 2021–${lastYear}`)}</h3>
      <div className="vstrip-wrap">
        <div className="xsmall muted">{t('Calibrado só até 2020', 'Calibrated only to 2020')}</div>
        <PhaseStrip segs={v.oosSegments} from={v.testFrom} to={m.asOf} />
        <div className="xsmall muted" style={{ marginTop: 10 }}>
          {t('Modelo atual', 'Current model')}
        </div>
        <PhaseStrip segs={v.refSegments} from={v.testFrom} to={m.asOf} />
        <div className="row-between xsmall muted">
          {years.map((y) => (
            <span key={y}>{y}</span>
          ))}
        </div>
        <ul className="legend-inline">
          {(Object.keys(PHASES) as PhaseId[]).map((k) => (
            <li key={k} style={{ display: 'inline-flex', alignItems: 'center' }}>
              <i style={{ background: phaseColor(pal, k) }} />
              {PHASES[k].label}
            </li>
          ))}
        </ul>
      </div>
      <p className="chart-note">
        <strong>{t('Como ler.', 'How to read.')}</strong>{' '}
        {t(
          'Cada faixa é uma linha do tempo de 2021 até hoje, pintada semana a semana com a fase que o modelo marcou. A faixa de cima é a versão calibrada só com dados até 2020, que nunca viu esses anos; a de baixo é o modelo atual, que foi ajustado olhando para eles. Se as duas são parecidas, o modelo atual não depende de ter visto o período para acertar. Repare nos dois blocos laranja (Acumulação): os dois modelos marcaram os fundos de 2022–23 e de 2026.',
          'Each strip is a timeline from 2021 to today, coloured week by week with the phase the model marked. The top strip is the version calibrated only with data through 2020, which never saw these years; the bottom one is the current model, which was tuned looking at them. If the two look alike, the current model does not depend on having seen the period to get it right. Note the two orange blocks (Accumulation): both models marked the 2022–23 and 2026 bottoms.',
        )}
      </p>
      <p className="small">
        {t('Hoje, o modelo calibrado só até 2020 também está em ', 'Today, the model calibrated only through 2020 is also in ')}
        <strong>{PHASES[v.today.phase].label}</strong>
        {t(
          `, com nota ${Math.round(v.today.total ?? 0)} (o modelo atual dá ${Math.round(m.latest.score.total ?? 0)}). As duas versões concordam sobre o momento atual.`,
          `, with a score of ${Math.round(v.today.total ?? 0)} (the current model gives ${Math.round(m.latest.score.total ?? 0)}). Both versions agree about the current moment.`,
        )}
      </p>

      <h3>{t(`Simulação 2021–${lastYear}`, `Simulation 2021–${lastYear}`)}</h3>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{t('Estratégia (modelo calibrado até 2020)', 'Strategy (model calibrated to 2020)')}</th>
              <th className="num">{t('Multiplicou por', 'Multiple')}</th>
              <th className="num">{t('Pior queda do patrimônio', 'Worst portfolio drawdown')}</th>
            </tr>
          </thead>
          <tbody>
            {O.strategies.filter((s) => s.id !== 'guiado').map((s) => (
              <tr key={s.id}>
                <td className="strong">{s.label}</td>
                <td className="num">{fmtNum(s.multiple, 2)}×</td>
                <td className="num tone-bad">{pct0(s.maxDrawdown)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="chart-note">
        {t(
          'Mesmo aporte semanal desde jan/2021, caixa rendendo o T-bill de 3 meses, sem custos nem impostos. O período começa perto do topo de 2021 e termina numa queda, o que é desfavorável para quem compra tudo em BTC.',
          'Same weekly contribution since Jan 2021, cash earning the 3-month T-bill, no costs or taxes. The period starts near the 2021 top and ends in a decline, which is unfavorable for buying everything in BTC.',
        )}
      </p>

      <h3>{t('Parâmetros: escolhidos à mão contra calibrados até 2020', 'Parameters: hand-picked versus calibrated to 2020')}</h3>
      <div className="grid-2">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('Grupo de sinais', 'Signal group')}</th>
                <th className="num">{t('Peso atual', 'Current weight')}</th>
                <th className="num">{t('Peso calibrado', 'Calibrated weight')}</th>
                <th className="num">{t('Correlação no treino', 'Training correlation')}</th>
              </tr>
            </thead>
            <tbody>
              {v.weights.map((w) => (
                <tr key={w.id}>
                  <td>{w.label}</td>
                  <td className="num">{fmtNum(w.current * 100, 0)}%</td>
                  <td className="num strong">{fmtNum(w.calibrated * 100, 0)}%</td>
                  <td className="num">{num2(w.corr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('Regra de fase', 'Phase rule')}</th>
                <th className="num">{t('Atual', 'Current')}</th>
                <th className="num">{t('Calibrado', 'Calibrated')}</th>
              </tr>
            </thead>
            <tbody>
              {v.rules.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td className="num">{num2(r.current)}</td>
                  <td className="num strong">{num2(r.calibrated)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="chart-note">
        {t(
          'Até 2020, "preço versus custo" e "fluxos" foram os grupos que mais ajudaram a antecipar o retorno. O grupo "ciclo" ficou com peso zero. Por isso o modelo atual dá 30% a preço versus custo, 20% a fluxos e 20% à liquidez global, que continua no modelo porque teve correlação positiva e funciona como filtro para a fase de alta.',
          'Through 2020, "price versus cost" and "flows" were the groups that best anticipated returns. The "cycle" group got zero weight. That is why the current model gives 30% to price versus cost, 20% to flows and 20% to global liquidity, which stays in the model because it had a positive correlation and acts as the filter for the rally phase.',
        )}
      </p>

      <h3>{t('Conclusão', 'Conclusion')}</h3>
      <p className="measure">
        {t(
          'O núcleo do modelo resistiu ao teste: em dados que ele nunca viu, preço barato em relação ao custo da rede e nota alta continuaram indicando momentos bem melhores, e a fase de Acumulação marcou os dois fundos do período. Mas o sinal é mais fraco do que a análise de 12 anos sugere, a vantagem de "acertar o momento" foi pequena e a proteção veio principalmente de manter caixa. O modelo serve melhor para dizer quando o BTC está barato ou caro do que para prever a próxima alta.',
          'The model’s core held up: on data it had never seen, a cheap price relative to network cost and a high score kept pointing to much better moments, and the Accumulation phase marked both bottoms of the period. But the signal is weaker than the 12-year analysis suggests, the advantage of "timing" was small and protection came mainly from holding cash. The model is better at saying when BTC is cheap or expensive than at predicting the next rally.',
        )}
      </p>
    </section>
  );
}
