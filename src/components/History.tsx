/**
 * Aba "12 anos": análise pregressa do modelo (backtest) de 2015 até hoje.
 */
import { CartesianGrid, ComposedChart, Legend, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ModelOutput } from '../model';
import type { Snapshot } from '../data/types';
import { Validation } from './Validation';
import { HORIZONS, type GroupStats } from '../model/backtest';
import { PHASES, type PhaseId } from '../model/phases';
import { fmtAxisUsd, fmtDate, fmtMonth, fmtNum, fmtSigned, fmtUsd } from '../lib/format';
import { phaseColor, usePalette } from '../lib/palette';
import { isEn, t } from '../i18n';

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mesAno = (iso: string) => (isEn() ? `${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : `${MES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`);
const pct0 = (v: number | null | undefined) => (v == null ? '—' : Math.abs(v) < 0.5 ? '0%' : fmtSigned(v, 0, '%'));

const cycles = () => [
  {
    from: '2015-01-01',
    to: '2017-12-31',
    title: t('2015–2017: do fundo pós-Mt. Gox à euforia', '2015–2017: from the post-Mt. Gox bottom to euphoria'),
    context:
      t('O ciclo começa com o BTC ainda se recuperando da quebra da corretora Mt. Gox, num mundo de juros perto de zero, com o Banco Central Europeu e o Banco do Japão imprimindo dinheiro. A liquidez farta ajudou a levar o BTC de cerca de US$ 200 a quase US$ 20 mil em dezembro de 2017.', 'The cycle begins with BTC still recovering from the collapse of the Mt. Gox exchange, in a world of near-zero rates, with the European Central Bank and the Bank of Japan printing money. Abundant liquidity helped take BTC from about $200 to nearly $20,000 in December 2017.'),
  },
  {
    from: '2018-01-01',
    to: '2021-12-31',
    title: t('2018–2021: o inverno, a pandemia e o topo duplo', '2018–2021: the winter, the pandemic and the double top'),
    context:
      t('Em 2018 o Fed subiu os juros e começou a enxugar o balanço, e o BTC caiu mais de 80%. A virada veio com a pandemia: em 2020 os bancos centrais fizeram a maior injeção de liquidez da história, e o BTC subiu de cerca de US$ 5 mil para US$ 64 mil em abril de 2021 e US$ 69 mil em novembro.', 'In 2018 the Fed raised rates and began shrinking its balance sheet, and BTC fell more than 80%. The turn came with the pandemic: in 2020 central banks made the largest liquidity injection in history, and BTC rose from about $5,000 to $64,000 in April 2021 and $69,000 in November.'),
  },
  {
    from: '2022-01-01',
    to: '2025-12-31',
    title: t('2022–2025: o aperto mais rápido em décadas e a era dos ETFs', '2022–2025: the fastest tightening in decades and the ETF era'),
    context:
      t('Em 2022 o Fed subiu os juros no ritmo mais rápido em quarenta anos, e as quebras da Terra/Luna e da FTX levaram o BTC a cerca de US$ 15,5 mil. O socorro aos bancos regionais americanos em 2023, os ETFs à vista em 2024 e a volta da liquidez levaram à máxima de US$ 126 mil em outubro de 2025.', 'In 2022 the Fed raised rates at the fastest pace in forty years, and the collapses of Terra/Luna and FTX took BTC to about $15,500. The rescue of US regional banks in 2023, spot ETFs in 2024 and the return of liquidity led to the $126,000 high in October 2025.'),
  },
  {
    from: '2026-01-01',
    to: '2099-12-31',
    title: t('2026: o ciclo atual', '2026: the current cycle'),
    context:
      t('Desde a máxima de outubro de 2025, o dólar se fortaleceu, o crédito ficou mais caro e os ETFs passaram a vender. A queda se acelerou em dezembro de 2026, levando o preço para abaixo do custo médio de todas as moedas em circulação.', 'Since the October 2025 high, the dollar strengthened, credit became more expensive and ETFs turned sellers. The decline accelerated in December 2026, taking price below the average cost of all coins in circulation.'),
  },
];

function StatsTable({ rows, first }: { rows: GroupStats[]; first: string }) {
  const max52 = Math.max(...rows.map((r) => Math.abs(r.median.r52 ?? 0)), 1);
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>{first}</th>
            <th className="num">{t('Semanas', 'Weeks')}</th>
            {HORIZONS.map((h) => (
              <th key={h.key} className="num">
                {t('Mediana', 'Median')} {h.label}
              </th>
            ))}
            <th aria-label={t('Barra do retorno em 12 meses', '12-month return bar')} />
            <th className="num">{t('Subiu em 12 meses', 'Up after 12 months')}</th>
            <th className="num">{t('Pior queda em 6 meses', 'Worst drop in 6 months')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const v = r.median.r52 ?? 0;
            return (
              <tr key={r.id}>
                <td className="strong">{r.label}</td>
                <td className="num">
                  {r.weeks} <span className="muted xsmall">({fmtNum(r.share, 0)}%)</span>
                </td>
                {HORIZONS.map((h) => (
                  <td key={h.key} className={`num ${(r.median[h.key] ?? 0) > -0.5 ? '' : 'tone-bad'}`}>
                    {r.weeks ? pct0(r.median[h.key]) : '—'}
                  </td>
                ))}
                <td style={{ minWidth: 70 }}>
                  {r.weeks > 0 && (
                    <div className="bar" style={{ width: 64, marginTop: 8 }}>
                      <i style={{ width: `${(Math.abs(v) / max52) * 100}%`, background: v >= 0 ? 'var(--blue)' : 'var(--red)' }} />
                    </div>
                  )}
                </td>
                <td className="num">{r.positive52 == null ? '—' : `${fmtNum(r.positive52, 0)}%`}</td>
                <td className="num">{pct0(r.medianDrawdown26)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function History({ m, snap }: { m: ModelOutput; snap: Snapshot }) {
  const pal = usePalette();
  const B = m.backtest;
  const B0 = m.backtestNoFilter;
  const band = (id: string) => B.byBand.find((b) => b.id === id)!;
  const phase = (id: string, b = B) => b.byPhase.find((p) => p.id === id)!;
  const [dca, modelo, fixa] = B.strategies;

  // ------------------------------------------------ linha do tempo das fases
  const rows = m.rows.filter((r) => r.date >= B.from);
  const segs: { x1: number; x2: number; phase: PhaseId }[] = [];
  m.phases.forEach((p, i) => {
    const tm = m.rows[i].t;
    if (m.rows[i].date < B.from) return;
    const last = segs[segs.length - 1];
    if (last && last.phase === p.phase) last.x2 = tm;
    else segs.push({ x1: last ? last.x2 : tm, x2: tm, phase: p.phase });
  });

  // ------------------------------------------------ estratégias
  const stratData = dca.series.map((d, k) => ({ t: d.t, dca: d.value, modelo: modelo.series[k].value, fixa: fixa.series[k].value, invested: d.invested }));

  // ------------------------------------------------ fases por ciclo
  const segmentsIn = (from: string, to: string) => {
    const out: { phase: PhaseId; start: string; end: string }[] = [];
    m.phases.forEach((p) => {
      if (p.date < from || p.date > to) return;
      const last = out[out.length - 1];
      if (last && last.phase === p.phase) last.end = p.date;
      else out.push({ phase: p.phase, start: p.date, end: p.date });
    });
    return out.filter((s) => s.start !== s.end);
  };

  const hiBand = band('60-75');
  const loBand = band('30-45');
  const acc = phase('acumulacao');
  const dist = phase('distribuicao');
  const mk = phase('markup');
  const mk0 = phase('markup', B0);

  return (
    <div className="stack">
      <section className="section">
        <div className="kicker">{t('Análise pregressa', 'Look-back analysis')} · {mesAno(B.from)} {t('a', 'to')} {mesAno(B.to)}</div>
        <h2 className="headline">{t('12 anos do modelo: o que ele teria dito e o que aconteceu depois', '12 years of the model: what it would have said and what happened next')}</h2>
        <p className="lead">
          {t(
            `O modelo foi recalculado semana a semana desde 2015, usando em cada semana só os dados disponíveis até ali. Depois, comparamos o que ele dizia com o que o BTC fez nos 3, 6 e 12 meses seguintes. São ${B.totalWeeks} semanas e três ciclos completos.`,
            `The model was recalculated week by week since 2015, using in each week only the data available up to that point. We then compared what it said with what BTC did over the next 3, 6 and 12 months. That is ${B.totalWeeks} weeks and three complete cycles.`,
          )}
        </p>
      </section>

      <section className="cols-4" aria-label={t('Principais resultados', 'Main results')}>
        <div>
          <h3>{t('A nota separou bem os bons e os maus momentos', 'The score separated good and bad moments well')}</h3>
          <p>
            {t(
              `Com a nota entre 60 e 75, o BTC subiu nos 12 meses seguintes em ${fmtNum(hiBand.positive52, 0)}% das vezes, com alta mediana de ${pct0(hiBand.median.r52)}. Com a nota entre 30 e 45, o retorno mediano foi ${pct0(loBand.median.r52)}, e só ${fmtNum(loBand.positive52, 0)}% das vezes foi positivo.`,
              `With the score between 60 and 75, BTC rose over the next 12 months ${fmtNum(hiBand.positive52, 0)}% of the time, with a median gain of ${pct0(hiBand.median.r52)}. With the score between 30 and 45, the median return was ${pct0(loBand.median.r52)}, and only ${fmtNum(loBand.positive52, 0)}% of the time was it positive.`,
            )}
          </p>
        </div>
        <div>
          <h3>{t('Acumulação teve os melhores retornos seguintes; Distribuição, os piores', 'Accumulation had the best subsequent returns; Distribution, the worst')}</h3>
          <p>
            {t(
              `Depois de uma semana de Acumulação, o BTC estava mais alto 12 meses depois em ${fmtNum(acc.positive52, 0)}% das vezes (mediana ${pct0(acc.median.r52)}). Depois de uma semana de Distribuição, o retorno mediano em 12 meses foi ${pct0(dist.median.r52)}, com queda máxima mediana de ${pct0(dist.medianDrawdown26)} nos 6 meses seguintes.`,
              `After an Accumulation week, BTC was higher 12 months later ${fmtNum(acc.positive52, 0)}% of the time (median ${pct0(acc.median.r52)}). After a Distribution week, the median 12-month return was ${pct0(dist.median.r52)}, with a median maximum drop of ${pct0(dist.medianDrawdown26)} over the next 6 months.`,
            )}
          </p>
        </div>
        <div>
          <h3>{t('Seguir as regras rendeu menos que comprar tudo, mas com quedas menores', 'Following the rules returned less than buying everything, but with smaller drops')}</h3>
          <p>
            {t(
              `Com o mesmo aporte semanal, comprar BTC toda semana multiplicou o dinheiro por ${fmtNum(dca.multiple, 1)}, com queda máxima de ${pct0(dca.maxDrawdown)} no patrimônio. Seguir as regras do modelo multiplicou por ${fmtNum(modelo.multiple, 1)}, com queda máxima de ${pct0(modelo.maxDrawdown)}. A diferença vem do caixa: as regras mantiveram, em média, só ${fmtNum(B.avgBtcShare, 0)}% em BTC.`,
              `With the same weekly contribution, buying BTC every week multiplied money by ${fmtNum(dca.multiple, 1)}, with a maximum drawdown of ${pct0(dca.maxDrawdown)}. Following the model’s rules multiplied it by ${fmtNum(modelo.multiple, 1)}, with a maximum drawdown of ${pct0(modelo.maxDrawdown)}. The difference comes from cash: the rules kept, on average, only ${fmtNum(B.avgBtcShare, 0)}% in BTC.`,
            )}
          </p>
        </div>
        <div>
          <h3>{t('O timing agregou valor', 'Timing added value')}</h3>
          <p>
            {t(
              `Uma carteira com a mesma fatia média de BTC (${fmtNum(B.avgBtcShare, 0)}%), mas sem olhar o mercado, multiplicou o dinheiro por ${fmtNum(fixa.multiple, 1)}, contra ${fmtNum(modelo.multiple, 1)} das regras do modelo. Ou seja, mudar a fatia de BTC conforme a liquidez rendeu mais do que manter uma fatia fixa.`,
              `A portfolio with the same average BTC share (${fmtNum(B.avgBtcShare, 0)}%), but ignoring the market, multiplied money by ${fmtNum(fixa.multiple, 1)}, versus ${fmtNum(modelo.multiple, 1)} for the model’s rules. In other words, changing the BTC share by liquidity returned more than keeping a fixed share.`,
            )}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="kicker">{t('Linha do tempo', 'Timeline')}</div>
        <h2>{t('As fases que o modelo marcou, desde 2015', 'The phases the model marked, since 2015')}</h2>
        <div className="chart-box tall">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows.map((r) => ({ t: r.t, price: r.price }))} margin={{ top: 8, right: 8, bottom: 0, left: 4 }}>
              <CartesianGrid stroke={pal.hair} vertical={false} />
              {segs.map((s) => (
                <ReferenceArea key={s.x1} x1={s.x1} x2={s.x2} fill={phaseColor(pal, s.phase)} fillOpacity={0.22} ifOverflow="hidden" />
              ))}
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtMonth} stroke={pal.ink} tick={{ fontSize: 13, fill: pal.ink }} minTickGap={56} padding={{ left: 14, right: 18 }} tickMargin={8} />
              <YAxis scale="log" domain={['auto', 'auto']} tickFormatter={fmtAxisUsd} stroke={pal.ink} tick={{ fontSize: 13, fill: pal.ink }} width={64} />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length || label == null) return null;
                  const i = m.rows.findIndex((r) => r.t === label);
                  return (
                    <div className="tip">
                      <div className="strong">{fmtDate(new Date(Number(label)).toISOString())}</div>
                      <div>{t('Preço', 'Price')}: {fmtUsd(Number(payload[0].value))}</div>
                      {i >= 0 && (
                        <div>
                          {t('Fase', 'Phase')}: {PHASES[m.phases[i].phase].label} · {t('nota', 'score')} {Math.round(m.scores[i].total ?? 0)}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Line dataKey="price" name={t('Preço do BTC', 'BTC price')} stroke={pal.ink} dot={false} strokeWidth={1.8} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="legend-inline">
          {(Object.keys(PHASES) as PhaseId[]).map((k) => (
            <span key={k}>
              <i style={{ background: phaseColor(pal, k), opacity: 0.6 }} />
              {PHASES[k].label}
            </span>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="kicker">{t('Por faixa de nota', 'By score band')}</div>
        <h2>{t('O que aconteceu depois de cada faixa de nota', 'What happened after each score band')}</h2>
        <StatsTable rows={B.byBand} first={t('Nota do modelo', 'Model score')} />
        <p className="chart-note">
          <strong>{t('Como ler.', 'How to read.')}</strong>{' '}
          {t(
            `Em cada semana, anotamos a nota do modelo e quanto o BTC variou nos meses seguintes. "Mediana" é o retorno típico (metade das vezes foi melhor, metade pior). "Subiu em 12 meses" é a porcentagem de vezes em que o preço estava mais alto um ano depois. "Pior queda em 6 meses" é a queda mediana até o ponto mais baixo nos 6 meses seguintes. Para comparar: considerando todas as semanas, o retorno mediano em 12 meses foi ${pct0(B.baseline.median.r52)}.`,
            `For each week, we recorded the model’s score and how much BTC moved over the following months. "Median" is the typical return (half the time better, half worse). "Up after 12 months" is the share of times price was higher a year later. "Worst drop in 6 months" is the median decline to the lowest point over the next 6 months. For comparison: across all weeks, the median 12-month return was ${pct0(B.baseline.median.r52)}.`,
          )}
        </p>
      </section>

      <section className="section">
        <div className="kicker">{t('Por fase', 'By phase')}</div>
        <h2>{t('O que aconteceu depois de cada fase', 'What happened after each phase')}</h2>
        <StatsTable rows={B.byPhase} first={t('Fase', 'Phase')} />
      </section>

      <section className="section">
        <div className="kicker">{t('Simulação', 'Simulation')}</div>
        <h2>{t('Três formas de investir o mesmo dinheiro', 'Three ways to invest the same money')}</h2>
        <p className="small" style={{ maxWidth: '70ch' }}>
          {t(
            `As três recebem o mesmo aporte toda semana desde ${mesAno(B.from)}, e o dinheiro em caixa rende o juro do título americano de 3 meses. Não há custos nem impostos.`,
            `All three receive the same contribution every week since ${mesAno(B.from)}, and cash earns the 3-month US T-bill rate. No costs or taxes.`,
          )}
        </p>
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={stratData} margin={{ top: 8, right: 8, bottom: 0, left: 4 }}>
              <CartesianGrid stroke={pal.hair} vertical={false} />
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtMonth} stroke={pal.ink} tick={{ fontSize: 13, fill: pal.ink }} minTickGap={56} padding={{ left: 14, right: 18 }} tickMargin={8} />
              <YAxis scale="log" domain={['auto', 'auto']} tickFormatter={(v) => fmtAxisUsd(v)} stroke={pal.ink} tick={{ fontSize: 13, fill: pal.ink }} width={64} />
              <Tooltip
                content={({ active, payload, label }) =>
                  active && payload?.length && label != null ? (
                    <div className="tip">
                      <div className="strong">{fmtDate(new Date(Number(label)).toISOString())}</div>
                      {payload.map((p) => (
                        <div key={String(p.dataKey)}>
                          <i style={{ background: p.color }} /> {p.name}: {fmtNum(Number(p.value), 0)}
                        </div>
                      ))}
                    </div>
                  ) : null
                }
              />
              <Legend wrapperStyle={{ fontSize: 13 }} />
              <Line dataKey="dca" name={dca.label} stroke={pal.grey} dot={false} strokeWidth={1.6} isAnimationActive={false} />
              <Line dataKey="modelo" name={modelo.label} stroke={pal.blue} dot={false} strokeWidth={2.4} isAnimationActive={false} />
              <Line dataKey="fixa" name={fixa.label} stroke={pal.yellow} dot={false} strokeWidth={1.6} isAnimationActive={false} />
              <Line dataKey="invested" name={t('Total aportado', 'Total contributed')} stroke={pal.ink} strokeDasharray="3 3" dot={false} strokeWidth={1} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="table">
            <thead>
              <tr>
                <th>{t('Estratégia', 'Strategy')}</th>
                <th className="num">{t('Total aportado', 'Total contributed')}</th>
                <th className="num">{t('Valor final', 'Final value')}</th>
                <th className="num">{t('Multiplicou por', 'Multiple')}</th>
                <th className="num">{t('Pior queda do patrimônio', 'Worst portfolio drawdown')}</th>
              </tr>
            </thead>
            <tbody>
              {B.strategies.filter((s) => s.id !== 'guiado').map((s) => (
                <tr key={s.id}>
                  <td className="strong">{s.label}</td>
                  <td className="num">{fmtNum(s.invested, 0)}</td>
                  <td className="num">{fmtNum(s.finalValue, 0)}</td>
                  <td className="num strong">{fmtNum(s.multiple, 1)}×</td>
                  <td className="num tone-bad">{pct0(s.maxDrawdown)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="chart-note">
          <strong>{t('Como cada estratégia funciona.', 'How each strategy works.')}</strong>{' '}
          {t(
            `A compra fixa compra BTC com todo o aporte, toda semana. As regras do modelo miram uma fatia de BTC definida pela liquidez (55% com liquidez fraca, 70% com liquidez neutra e 85% com liquidez forte) e andam um oitavo da distância até ela por semana, comprando ou vendendo. A fatia fixa mantém sempre ${fmtNum(B.avgBtcShare, 0)}% em BTC, a média do modelo, sem olhar o mercado. Valores em unidades de aporte (100 por semana).`,
            `Weekly buying puts the whole contribution into BTC every week. The model’s rules target a BTC share set by liquidity (55% with weak liquidity, 70% with neutral liquidity and 85% with strong liquidity) and move one eighth of the way toward it each week, buying or selling. The fixed share always keeps ${fmtNum(B.avgBtcShare, 0)}% in BTC, the model’s average, ignoring the market. Values in contribution units (100 per week).`,
          )}{' '}
          <a href="#estrategias">{t('Comparação completa, com o DCA guiado e a mistura metade e metade, na aba Estratégias.', 'Full comparison, with guided DCA and the half-and-half blend, in the Strategies tab.')}</a>
        </p>
      </section>

      <section className="section">
        <div className="kicker">{t('Correção aplicada', 'Correction applied')}</div>
        <h2>{t('Menos sinais falsos de alta', 'Fewer false rally signals')}</h2>
        <p style={{ maxWidth: '70ch' }}>
          {t(
            'A análise mostrou que o modelo às vezes marcava Markup (alta) em repiques no meio de mercados de baixa. Foi o caso de setembro de 2026. A correção: depois de um topo, seja uma Distribuição ou uma queda de mais de 30% desde a máxima, o modelo só aceita uma nova fase de alta se o preço voltar para perto da máxima ou se o mercado tiver passado pelo menos 26 semanas em Acumulação.',
            'The analysis showed that the model sometimes marked Markup (rally) on bounces in the middle of bear markets. September 2026 was one such case. The fix: after a top, either a Distribution or a decline of more than 30% from the high, the model only accepts a new rally phase if price returns close to the high or the market has spent at least 26 weeks in Accumulation.',
          )}
        </p>
        <div className="figures figures-sm">
          <div>
            <div className="figure">
              {B0.falseMarkups.length} → {B.falseMarkups.length}
            </div>
            <div className="small muted">{t('períodos de Markup em que o preço estava mais baixo 6 meses depois', 'Markup periods in which price was lower 6 months later')}</div>
          </div>
          <div>
            <div className="figure">
              {pct0(mk0.median.r52)} → {pct0(mk.median.r52)}
            </div>
            <div className="small muted">{t('retorno mediano em 12 meses a partir de uma semana de Markup', 'median 12-month return from a Markup week')}</div>
          </div>
          <div>
            <div className="figure">
              {fmtNum(mk0.positive52, 0)}% → {fmtNum(mk.positive52, 0)}%
            </div>
            <div className="small muted">{t('vezes em que o preço estava mais alto 12 meses depois de um Markup', 'share of times price was higher 12 months after a Markup')}</div>
          </div>
        </div>
        {B.falseMarkups.length > 0 && (
          <p className="small muted">
            {t('Sinais falsos que continuam', 'Remaining false signals')}: {B.falseMarkups.map((f) => `${mesAno(f.from)} (${pct0(f.ret26)} ${t('em 6 meses', 'over 6 months')})`).join('; ')}.
          </p>
        )}
      </section>

      <Validation m={m} snap={snap} />

      <section className="section">
        <div className="kicker">{t('Ciclo a ciclo', 'Cycle by cycle')}</div>
        <h2>{t('O que o modelo disse em cada ciclo', 'What the model said in each cycle')}</h2>
        <div className="essay">
          {cycles().map((c) => {
            const segsC = segmentsIn(c.from, c.to);
            return (
              <div key={c.from}>
                <h3>{c.title}</h3>
                <p>{c.context}</p>
                <p className="small">
                  <strong>{t('Fases marcadas pelo modelo:', 'Phases marked by the model:')}</strong>{' '}
                  {segsC.map((s, k) => (
                    <span key={k}>
                      <span style={{ color: phaseColor(pal, s.phase), fontWeight: 700 }}>{PHASES[s.phase].label}</span> ({mesAno(s.start)}–{mesAno(s.end)})
                      {k < segsC.length - 1 ? ', ' : '.'}
                    </span>
                  ))}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="kicker">{t('Ano a ano', 'Year by year')}</div>
        <h2>{t('Retorno do BTC e leitura do modelo em cada ano', 'BTC return and the model’s reading each year')}</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('Ano', 'Year')}</th>
                <th className="num">{t('Retorno do BTC', 'BTC return')}</th>
                <th className="num">{t('Nota média', 'Average score')}</th>
                <th>{t('Fases ao longo do ano', 'Phases during the year')}</th>
              </tr>
            </thead>
            <tbody>
              {B.years.map((y) => (
                <tr key={y.year}>
                  <td className="strong">{y.year}</td>
                  <td className={`num ${(y.btcReturn ?? 0) >= 0 ? '' : 'tone-bad'}`}>{pct0(y.btcReturn)}</td>
                  <td className="num">{fmtNum(y.avgScore, 0)}</td>
                  <td style={{ minWidth: 220 }}>
                    <div className="year-bar" aria-label={y.phases.map((p) => `${PHASES[p.phase].label} ${fmtNum(p.share, 0)}%`).join(', ')}>
                      {y.phases.map((p) => (
                        <span key={p.phase} style={{ width: `${p.share}%`, background: phaseColor(pal, p.phase) }} title={`${PHASES[p.phase].label}: ${fmtNum(p.share, 0)}% ${t('do ano', 'of the year')}`} />
                      ))}
                    </div>
                    <div className="xsmall muted">{y.phases.map((p) => `${PHASES[p.phase].label} ${fmtNum(p.share, 0)}%`).join(' · ')}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section prose">
        <div className="kicker">{t('Limites desta análise', 'Limits of this analysis')}</div>
        <h2>{t('Como ler esses números com cuidado', 'How to read these numbers carefully')}</h2>
        <ul className="bullets">
          <li>
            <strong>{t('Teste dentro da amostra.', 'In-sample test.')}</strong>{' '}
            {t(
              'Os limites e pesos do modelo foram escolhidos olhando estes mesmos anos. Isso tende a deixar o resultado melhor do que seria em anos futuros. Por isso, a seção “Teste fora da amostra”, acima, recalibra o modelo só com dados até 2020 e o testa em 2021–2026.',
              'The model’s thresholds and weights were chosen by looking at these same years. This tends to make results look better than they would in future years. That is why the “Out-of-sample test” section above recalibrates the model with data only through 2020 and tests it on 2021–2026.',
            )}
          </li>
          <li>
            <strong>{t('Poucos ciclos.', 'Few cycles.')}</strong>{' '}
            {t('Doze anos parecem muito, mas são só três ciclos completos do Bitcoin. Padrões vistos três vezes podem não se repetir.', 'Twelve years sounds like a lot, but it is only three complete Bitcoin cycles. Patterns seen three times may not repeat.')}
          </li>
          <li>
            <strong>{t('Semanas não são independentes.', 'Weeks are not independent.')}</strong>{' '}
            {t('As janelas de 12 meses se sobrepõem, então 600 semanas valem bem menos que 600 observações independentes.', 'The 12-month windows overlap, so 600 weeks are worth far less than 600 independent observations.')}
          </li>
          <li>
            <strong>{t('Dados parciais no passado.', 'Partial data in the past.')}</strong>{' '}
            {t(
              'O custo médio dos holders de longo e curto prazo só existe a partir de dez/2022, e os fluxos de ETF a partir de jan/2024. Antes disso, o modelo funcionava com menos informação. O corredor Power Law foi ajustado com todo o histórico.',
              'Long- and short-term holder costs only exist from Dec 2022, and ETF flows from Jan 2024. Before that, the model ran on less information. The Power Law corridor was fitted on the full history.',
            )}
          </li>
          <li>
            <strong>{t('Sem custos.', 'No costs.')}</strong>{' '}
            {t('A simulação não inclui taxas, spreads nem impostos, que pesam mais na estratégia que compra e vende.', 'The simulation excludes fees, spreads and taxes, which weigh more on the strategy that buys and sells.')}
          </li>
        </ul>
        <p className="small muted">{t('Resultados passados não garantem resultados futuros. Não é recomendação de investimento.', 'Past results do not guarantee future results. Not investment advice.')}</p>
      </section>
    </div>
  );
}
