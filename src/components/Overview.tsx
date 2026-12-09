/**
 * Painel: abertura (resumo + nota), onda do ciclo, sugestão, fundamentos,
 * grupos de sinais e régua de preços.
 */
import type { ModelOutput } from '../model';
import { BLOCKS } from '../model/config';
import { PHASE_DETAIL, PHASES, transitionLabel, type PhaseId, type PhasePoint } from '../model/phases';
import { fmtDate, fmtNum, fmtSigned, fmtUsd, toneOf } from '../lib/format';
import { t } from '../i18n';
import { phaseColor, usePalette } from '../lib/palette';

// ------------------------------------------------------------------ régua da nota (0–100)
function ScoreRuler({ value }: { value: number }) {
  const ticks = Array.from({ length: 21 }, (_, i) => i * 5);
  return (
    <div className="ruler" aria-hidden>
      {ticks.map((t) => (
        <i key={t} className={t % 25 === 0 ? 'major' : ''} style={{ left: `${t}%` }} />
      ))}
      {[0, 30, 45, 60, 75, 100].map((t) => (
        <span key={t} style={{ left: `${t}%` }}>
          {t}
        </span>
      ))}
      <b style={{ left: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

// ------------------------------------------------------------------ onda do ciclo
/** Posição de cada fase ao longo de um ciclo (0–1000) */
const waveSegments = (): { phase: PhaseId; from: number; to: number; label: string; sub: string; key: string }[] => [
  { key: 'a1', phase: 'acumulacao', from: 0, to: 180, label: t('Acumulação', 'Accumulation'), sub: t('fundo', 'bottom') },
  { key: 't1', phase: 'transicao', from: 180, to: 330, label: t('Transição', 'Transition'), sub: t('saindo do fundo', 'leaving the bottom') },
  { key: 'm', phase: 'markup', from: 330, to: 450, label: 'Markup', sub: t('alta', 'rally') },
  { key: 'd', phase: 'distribuicao', from: 450, to: 600, label: t('Distribuição', 'Distribution'), sub: t('topo', 'top') },
  { key: 't2', phase: 'transicao', from: 600, to: 830, label: t('Transição', 'Transition'), sub: t('pós-topo', 'post-top') },
  { key: 'a2', phase: 'acumulacao', from: 830, to: 1000, label: '', sub: '' },
];
const waveY = (x: number) => 110 + 75 * Math.cos((2 * Math.PI * x) / 1000); // 0 = fundo, 500 = topo
function markerX(p: PhasePoint): number {
  if (p.phase === 'acumulacao') return 80;
  if (p.phase === 'markup') return 390;
  if (p.phase === 'distribuicao') return 515;
  return p.previous === 'markup' || p.previous === 'distribuicao' ? 715 : 255;
}

function TideDiagram({ phase }: { phase: PhasePoint }) {
  const pal = usePalette();
  const H = 220;
  const path = (from: number, to: number) => {
    const pts: string[] = [];
    for (let x = from; x <= to; x += 5) pts.push(`${x},${waveY(x).toFixed(1)}`);
    return 'M' + pts.join(' L');
  };
  const WAVE_SEGMENTS = waveSegments();
  const mx = markerX(phase);
  const my = waveY(mx);
  return (
    <>
    <div className="tide" role="img" aria-label={t(`Ciclo do Bitcoin desenhado como uma onda; hoje o modelo está em ${transitionLabel(phase)}`, `The Bitcoin cycle drawn as a wave; today the model is in ${transitionLabel(phase)}`)}>
      <svg viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none">
        <line x1="0" x2="1000" y1="110" y2="110" stroke={pal.hair} strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
        {WAVE_SEGMENTS.map((s) => (
          <path key={s.key} d={path(s.from, s.to)} fill="none" stroke={phaseColor(pal, s.phase)} strokeWidth={8} vectorEffect="non-scaling-stroke" strokeLinecap="butt" />
        ))}
        <line x1={mx} x2={mx} y1={my} y2={H} stroke={pal.ink} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="tide-dot" style={{ left: `${mx / 10}%`, top: `${(my / H) * 100}%` }} />
      <div className={`tide-flag ${mx < 250 ? 'from-left' : mx > 750 ? 'from-right' : ''}`} style={{ left: `${mx / 10}%`, top: `${(my / H) * 100}%` }}>
        <strong>{t('Estamos aqui', 'We are here')}</strong>
        {t('desde', 'since')} {fmtDate(phase.since)}
      </div>
      {WAVE_SEGMENTS.filter((s) => s.label).map((s) => (
        <div key={s.key} className="tide-label" style={{ left: `${(s.from + s.to) / 20}%`, borderTopColor: phaseColor(pal, s.phase) }}>
          {s.label}
          <small>{s.sub}</small>
        </div>
      ))}
    </div>
      {/* em telas estreitas os rótulos sobre a onda viram uma legenda em lista */}
      <ul className="tide-legend">
        {WAVE_SEGMENTS.filter((s) => s.label).map((s) => (
          <li key={s.key}>
            <i style={{ background: phaseColor(pal, s.phase) }} />
            <b>{s.label}</b> {s.sub}
          </li>
        ))}
      </ul>
    </>
  );
}

// ------------------------------------------------------------------ régua de preços
interface Rung {
  name: string;
  v: number;
  kind?: 'price' | 'floor';
}
function PriceLadder({ price, rungs }: { price: number; rungs: Rung[] }) {
  const pal = usePalette();
  const H = 400;
  const all: Rung[] = [...rungs, { name: t('Preço atual', 'Current price'), v: price, kind: 'price' as const }].sort((a, b) => b.v - a.v);
  const lo = Math.log10(Math.min(...all.map((r) => r.v)) * 0.95);
  const hi = Math.log10(Math.max(...all.map((r) => r.v)) * 1.04);
  const y = (v: number) => 8 + ((hi - Math.log10(v)) / (hi - lo)) * (H - 16);
  // rótulos curtos (só o valor) com espaçamento mínimo, ligados à posição real por um fio
  const gap = 22;
  const pos = all.map((r) => ({ ...r, y: y(r.v), ly: y(r.v) }));
  for (let i = 1; i < pos.length; i++) pos[i].ly = Math.max(pos[i].ly, pos[i - 1].ly + gap);
  const over = pos[pos.length - 1].ly - (H - 8);
  if (over > 0) {
    pos[pos.length - 1].ly -= over;
    for (let i = pos.length - 2; i >= 0; i--) pos[i].ly = Math.min(pos[i].ly, pos[i + 1].ly - gap);
  }
  const colorOf = (r: Rung) => (r.kind === 'price' ? pal.blue : r.kind === 'floor' ? pal.red : pal.ink);
  const short = (v: number) => `${fmtNum(v / 1000, 1)}k`;

  return (
    <div className="ladder2">
      {/* escala proporcional: cada traço está na altura real do nível (escala log) */}
      <svg className="ladder-scale" width="120" height={H} role="img" aria-label={t('Escala com a posição de cada nível de preço', 'Scale with the position of each price level')}>
        <line x1="22" x2="22" y1="0" y2={H} stroke={pal.ink} strokeWidth={2} />
        {pos.map((r, i) => {
          const c = colorOf(r);
          const isP = r.kind === 'price';
          return (
            <g key={r.name}>
              <line x1={isP ? 6 : 14} x2="30" y1={r.y} y2={r.y} stroke={c} strokeWidth={isP ? 4 : 2} />
              <polyline points={`30,${r.y} 40,${r.y} 50,${r.ly}`} fill="none" stroke={c} strokeWidth={1} />
              <circle cx="56" cy={r.ly} r="8" fill={isP ? c : pal.paper} stroke={c} strokeWidth={1.5} />
              <text x="56" y={r.ly + 3.5} textAnchor="middle" fontSize="10" fontWeight={700} fill={isP ? pal.paper : c}>
                {i + 1}
              </text>
              <text x="68" y={r.ly + 4} fontSize="12" fontWeight={isP ? 800 : 500} fill={c}>
                {short(r.v)}
              </text>
            </g>
          );
        })}
      </svg>
      {/* lista em fluxo normal: os textos nunca se sobrepõem */}
      <ol className="ladder-list">
        {all.map((r, i) => {
          const c = colorOf(r);
          return (
            <li key={r.name} className={r.kind ?? ''} style={{ borderLeftColor: r.kind ? c : undefined }}>
              <span className="n" style={{ color: c, borderColor: c, background: r.kind === 'price' ? c : undefined }}>
                <b style={{ color: r.kind === 'price' ? pal.paper : c }}>{i + 1}</b>
              </span>
              <span className="name" style={{ color: r.kind ? c : undefined }}>
                {r.name}
              </span>
              <span className="val" style={{ color: r.kind ? c : undefined }}>
                {fmtUsd(r.v)}
                {r.kind !== 'price' && <small>{t('preço', 'price')} {fmtSigned((price / r.v - 1) * 100, 1, '%')}</small>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ------------------------------------------------------------------ painel
export function Overview({ m }: { m: ModelOutput }) {
  const pal = usePalette();
  const { row, score, phase, band } = m.latest;
  const prev = m.previousWeek?.score.total ?? null;
  const delta = score.total != null && prev != null ? score.total - prev : null;
  const ph = PHASES[phase.phase];
  const P = m.posture;
  const N = m.narrative;
  const last52 = m.phases.slice(-52);
  const liqScore = score.blocks.liquidez ?? 50;
  const flowScore = score.blocks.fluxos ?? 50;

  const rungs: Rung[] = ([
    { name: t('Preço médio de quem comprou nos últimos 5 meses (custo STH)', 'Average cost of buyers from the last 5 months (STH cost)'), v: m.levels.sth ?? NaN },
    { name: t('Média das últimas 200 semanas', '200-week average'), v: m.levels.ma200w ?? NaN },
    { name: t('Piso da tendência de longo prazo (Power Law)', 'Long-term trend floor (Power Law)'), v: m.levels.plFloor },
    { name: t('Preço médio de todas as moedas (preço realizado)', 'Average price of all coins (realized price)'), v: m.levels.realized ?? NaN },
    { name: t('Preço médio de quem segura há mais de 5 meses (custo LTH)', 'Average cost of holders over 5 months (LTH cost)'), v: m.levels.lth ?? NaN },
    { name: t('Nível que invalida a tese de fundo', 'Level that invalidates the bottom thesis'), v: m.levels.structuralFloor ?? NaN, kind: 'floor' },
  ] as Rung[]).filter((r) => Number.isFinite(r.v));

  return (
    <div className="stack">
      {/* ------------------------------------------------ abertura */}
      <section className="opening" id="resumo">
        <div className="opening-text">
          <div className="kicker">{t('Leitura de', 'Reading of')} {fmtDate(row.date)}</div>
          <div className="price-line">
            <span className="px">₿ {fmtUsd(row.price)}</span>
            <span className="sats">
              1 US$ = {fmtNum(1e8 / row.price, 0)} sats
            </span>
          </div>
          <p className="opening-lead">{N.plain.oneLine}</p>
          <p className="xsmall muted">{t('Esta leitura descreve onde o mercado está hoje; não prevê o preço. Gerada por regras a partir dos dados, não é recomendação de investimento.', 'This reading describes where the market stands today; it does not forecast the price. Generated by rules from the data, it is not investment advice.')}</p>
        </div>
        <div className="score-field" id="score">
          <div>
            <div className="label">{t('Nota do momento, de 0 a 100', 'Current score, 0 to 100')}</div>
            <div className="score-big">
              {Math.round(score.total ?? 0)}
              <small>/100</small>
            </div>
            <div className="score-band">{band.label}</div>
            <ScoreRuler value={score.total ?? 0} />
          </div>
          <dl className="score-facts">
            <div>
              <dt>{t('Fase', 'Phase')}</dt>
              <dd>{ph.label}</dd>
            </div>
            <div>
              <dt>{t('Liquidez', 'Liquidity')}</dt>
              <dd>
                {fmtNum(liqScore, 0)} · {liqScore < 40 ? t('contra', 'against') : liqScore < 60 ? t('neutra', 'neutral') : t('a favor', 'in favor')}
              </dd>
            </div>
            {row.mvrv != null && (
              <div>
                <dt>{t('Preço x custo (MVRV)', 'Price vs cost (MVRV)')}</dt>
                <dd>
                  {fmtNum(row.mvrv, 2)} · {row.mvrv < 1 ? t('abaixo do custo', 'below cost') : row.mvrv < 1.5 ? t('perto do custo', 'near cost') : row.mvrv < 2.4 ? t('acima do custo', 'above cost') : t('caro', 'expensive')}
                </dd>
              </div>
            )}
            <div>
              <dt>{t('Fluxos (ETFs, corretoras)', 'Flows (ETFs, exchanges)')}</dt>
              <dd>
                {fmtNum(flowScore, 0)} · {flowScore < 40 ? t('vendendo', 'selling') : flowScore < 60 ? t('equilibrados', 'balanced') : t('comprando', 'buying')}
              </dd>
            </div>
            <div>
              <dt>{t('O modelo faria', 'The model would')}</dt>
              <dd>
                {t(`${fmtNum(P.dcaMultiplier, P.dcaMultiplier % 1 ? 1 : 0)}× nas compras · ${P.cashReserve[0]}–${P.cashReserve[1]}% guardado`, `${fmtNum(P.dcaMultiplier, P.dcaMultiplier % 1 ? 1 : 0)}× purchases · ${P.cashReserve[0]}–${P.cashReserve[1]}% in cash`)}
              </dd>
            </div>
          </dl>
          <p className="score-note">
            {N.scoreMeaning}
            {delta != null && t(` Variação em 7 dias: ${fmtSigned(delta, 1)} ${Math.abs(delta) >= 2 ? 'pontos' : 'ponto'}.`, ` Change over 7 days: ${fmtSigned(delta, 1)} ${Math.abs(delta) >= 2 ? 'points' : 'point'}.`)}
          </p>
        </div>
      </section>

      <section className="cols-4" aria-label={t('Resumo em linguagem simples', 'Plain-language summary')}>
        {N.plain.sections.map((x) => (
          <div key={x.title}>
            <h3>{x.title}</h3>
            <p className="small">{x.text}</p>
          </div>
        ))}
      </section>

      {/* ------------------------------------------------ fase */}
      <section className="section" id="fase">
        <div className="kicker">{t('Fase do ciclo', 'Cycle phase')}</div>
        <TideDiagram phase={phase} />
        <div className="phase-grid">
          <div>
            <div className="phase-title" style={{ color: phaseColor(pal, phase.phase) }}>
              {transitionLabel(phase)}
            </div>
            <p>{ph.summary}</p>
            <details className="small">
              <summary>{t('O que é esta fase para o modelo', 'What this phase means for the model')}</summary>
              <p>{PHASE_DETAIL[phase.phase].what}</p>
              <p>
                <strong>{t('Sai desta fase quando:', 'Leaves this phase when:')}</strong> {PHASE_DETAIL[phase.phase].exit}
              </p>
              <p>
                <a href="#como-ler">{t('Ver as quatro fases', 'See the four phases')}</a>
              </p>
            </details>
          </div>
          <div>
            <h3>{t('Por que o modelo está nesta fase', 'Why the model is in this phase')}</h3>
            <ul className="reasons">
              {phase.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <div className="phase-strip" aria-label={t('Fases nas últimas 52 semanas', 'Phases over the last 52 weeks')}>
              {last52.map((p) => (
                <span key={p.date} title={`${fmtDate(p.date)}: ${PHASES[p.phase].label}`} style={{ background: phaseColor(pal, p.phase) }} />
              ))}
            </div>
            <div className="row-between xsmall muted">
              <span>{t('52 semanas atrás', '52 weeks ago')}</span>
              <span>{t('hoje', 'today')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ sugestão */}
      <section className="section" id="postura">
        <div className="kicker">{t('O que o modelo faria', 'What the model would do')}</div>
        <h2>{P.title}</h2>
        <p className="small muted">
          {t(
            'É o que as regras do modelo fariam hoje, numa simulação. Não é recomendação de investimento: o modelo não conhece a sua renda, o seu prazo nem a sua tolerância a risco.',
            'This is what the model’s rules would do today, in a simulation. It is not investment advice: the model does not know your income, time horizon or risk tolerance.',
          )}
        </p>
        <div className="figures">
          <div>
            <div className="figure">{P.dcaMultiplier === 0 ? t('pausa', 'pause') : `${fmtNum(P.dcaMultiplier, P.dcaMultiplier % 1 ? 2 : 0)}×`}</div>
            <div className="small muted">{t('valor de cada compra; 1× é o valor normal de cada parcela de um plano mensal', 'size of each purchase; 1× is the normal installment of a monthly plan')}</div>
          </div>
          <div>
            <div className="figure">
              {P.cashReserve[0]}–{P.cashReserve[1]}%
            </div>
            <div className="small muted">{t('do dinheiro destinado ao BTC ficaria guardado para quedas', 'of the money set aside for BTC would stay in cash for dips')}</div>
          </div>
          <div>
            <div className="figure">0</div>
            <div className="small muted">{t('alavancagem: o modelo nunca usa dinheiro emprestado', 'leverage: the model never uses borrowed money')}</div>
          </div>
        </div>
        <ul className="bullets">
          {P.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        {P.profitTaking && <p className="small note">{P.profitTaking}</p>}
        <div className="aside-note">
          <h3>{t('Por que essas posturas', 'Why these stances')}</h3>
          <p>
            {t(
              'Nos testes com dados de 2015 a 2026, liquidez crescendo veio, em média, antes de retornos melhores, e liquidez encolhendo, antes de retornos piores. Mas o sinal é fraco e erra com frequência. Por isso o modelo muda o tamanho da aposta conforme a liquidez, sem nunca apostar tudo nela.',
              'In tests with data from 2015 to 2026, growing liquidity came, on average, before better returns, and shrinking liquidity before worse returns. But the signal is weak and often wrong. That is why the model changes the size of the bet with liquidity, without ever betting everything on it.',
            )}
          </p>
          <ul className="bullets">
            <li>
              <strong>{t('Liquidez contra (nota abaixo de 40): 0,5× e 40–50% guardado.', 'Liquidity against (score below 40): 0.5× and 40–50% in cash.')}</strong>{' '}
              {t(
                'Foi nesses períodos que ter menos Bitcoin mais ajudou: no teste, o investidor que seguiu a liquidez ficou em 2022 com menos de um quarto do dinheiro em BTC e caiu bem menos. O modelo não para de comprar porque o sinal falha muitas vezes; em 2024, o preço subiu justamente com a liquidez fraca.',
                'These were the periods when holding less Bitcoin helped most: in the test, the investor who followed liquidity held less than a quarter of the money in BTC in 2022 and fell much less. The model does not stop buying because the signal often fails; in 2024, price rose precisely with weak liquidity.',
              )}
            </li>
            <li>
              <strong>{t('Liquidez neutra (entre 40 e 60): 1× e 25–35% guardado.', 'Neutral liquidity (between 40 and 60): 1× and 25–35% in cash.')}</strong>{' '}
              {t('A liquidez não diz nada claro, então o modelo não tem motivo para mudar o plano e segue o ritmo normal.', 'Liquidity says nothing clear, so the model has no reason to change the plan and keeps the normal pace.')}
            </li>
            <li>
              <strong>{t('Liquidez a favor (acima de 60): 1,5× e 10–20% guardado.', 'Liquidity in favor (above 60): 1.5× and 10–20% in cash.')}</strong>{' '}
              {t(
                'É o ambiente que, em média, veio antes de retornos melhores, então o modelo aumenta a exposição. Não vai a 100% porque a liquidez a favor também já enganou: em 2020, o salto de dinheiro fez esperar retornos muito maiores do que os que vieram.',
                'It is the environment that, on average, came before better returns, so the model increases exposure. It does not go to 100% because favorable liquidity has also misled: in 2020, the surge of money led to expecting far larger returns than those that came.',
              )}
            </li>
          </ul>
          <p className="small muted">
            {t(
              'Os cortes em 40 e 60 e os valores 0,5×, 1× e 1,5× são escolhas simples e simétricas, não otimizadas nos dados, para não ajustar a regra ao passado. O que os testes sustentam é a direção, não esses números exatos.',
              'The cutoffs at 40 and 60 and the values 0.5×, 1× and 1.5× are simple, symmetric choices, not optimized on the data, so the rule is not fitted to the past. What the tests support is the direction, not these exact numbers.',
            )}
          </p>
        </div>
      </section>

      {/* ------------------------------------------------ fundamentos */}
      <Fundamentos />

      {/* ------------------------------------------------ sinais */}
      <section className="section" id="blocos">
        <div className="kicker">{t('Os seis grupos de sinais', 'The six signal groups')}</div>
        <h2>{t('De onde vem a nota', 'Where the score comes from')}</h2>
        <p className="small muted">
          {t('Cada grupo recebe uma nota de 0 a 100. Laranja: favorável. Cinza: neutro. Marrom: desfavorável.', 'Each group gets a score from 0 to 100. Orange: favorable. Grey: neutral. Brown: unfavorable.')}
        </p>
        <div className="signals">
          {BLOCKS.map((b) => {
            const v = score.blocks[b.id];
            const tone = toneOf(v);
            return (
              <div key={b.id} className="signal" title={b.description}>
                <div className="signal-name">
                  {b.label} <small>· {t('peso', 'weight')} {Math.round(b.weight * 100)}%</small>
                </div>
                <div className={`signal-score tone-${tone}`}>{v == null ? '—' : Math.round(v)}</div>
                <div className="bar">
                  <i style={{ width: `${v ?? 0}%`, background: `var(--${tone})` }} />
                </div>
                <p>{N.blockReadings[b.id]}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ------------------------------------------------ níveis */}
      <section className="section" id="niveis">
        <div className="kicker">{t('Régua de preços', 'Price ladder')}</div>
        <div className="ladder-wrap">
          <div>
            <h2>{t('Onde está o preço em relação aos níveis importantes', 'Where price sits relative to the key levels')}</h2>
            <p className="small">
              {t(
                'Na escala, cada traço fica na altura real de um nível que o modelo acompanha; a lista ao lado traz o nome e o valor de cada um, com a mesma numeração. Os níveis acima do preço atual tendem a funcionar como teto até serem recuperados; os de baixo, como piso.',
                'On the scale, each tick sits at the real height of a level the model tracks; the list beside it gives each name and value with the same numbering. Levels above the current price tend to act as a ceiling until recovered; those below, as a floor.',
              )}
            </p>
            <p className="small">
              {(() => {
                const ref = rungs.filter((r) => r.kind !== 'floor');
                const above = ref.filter((r) => r.v > row.price).length;
                return above >= ref.length - 1
                  ? t(`Hoje o BTC, a ${fmtUsd(row.price)}, está abaixo de ${above} dos ${ref.length} níveis. Isso é típico de fundos de ciclo e explica a nota alta do grupo "preço versus custo".`, `Today BTC, at ${fmtUsd(row.price)}, is below ${above} of the ${ref.length} levels. This is typical of cycle bottoms and explains the high score of the "price versus cost" group.`)
                  : above === 0
                    ? t(`Hoje o BTC, a ${fmtUsd(row.price)}, está acima de todos os níveis: o mercado está longe da zona de fundo.`, `Today BTC, at ${fmtUsd(row.price)}, is above every level: the market is far from the bottom zone.`)
                    : t(`Hoje o BTC, a ${fmtUsd(row.price)}, está acima de ${ref.length - above} e abaixo de ${above} dos ${ref.length} níveis.`, `Today BTC, at ${fmtUsd(row.price)}, is above ${ref.length - above} and below ${above} of the ${ref.length} levels.`);
              })()}{' '}
              {t('Em marrom, o nível que, se perdido num fechamento semanal, invalida a leitura de fundo.', 'In brown, the level that, if lost on a weekly close, invalidates the bottom reading.')}
            </p>
            <p className="xsmall muted">{t('Escala logarítmica: distâncias iguais na régua representam variações percentuais iguais.', 'Log scale: equal distances on the ladder represent equal percentage changes.')}</p>
          </div>
          <PriceLadder price={row.price} rungs={rungs} />
        </div>
      </section>
    </div>
  );
}

/** Premissas, ideias e história macroeconômica que fundamentam o app (texto fixo) */
function Fundamentos() {
  return (
    <section className="section" id="fundamentos">
      <div className="kicker">{t('Fundamentos', 'Foundations')}</div>
      <h2>{t('Por que o modelo olha para a liquidez', 'Why the model looks at liquidity')}</h2>
      <div className="essay">
        <div>
          <h3>{t('A hipótese', 'The hypothesis')}</h3>
          <p>
            {t(
              'A quantidade de dinheiro disponível no mundo é uma das forças que movem o preço do Bitcoin. Como a oferta é fixa em 21 milhões de moedas, ele costuma reagir com força à expansão e à contração dessa liquidez.',
              'The amount of money available in the world is one of the forces that move Bitcoin’s price. Because supply is fixed at 21 million coins, it tends to react strongly to the expansion and contraction of that liquidity.',
            )}
          </p>
          <p>
            {t(
              'Quando o Fed, o Banco Central Europeu, o Banco do Japão e o crédito privado aumentam a liquidez, parte do dinheiro procura ativos escassos, e o Bitcoin tende a subir. Quando a liquidez encolhe, tende a cair. A relação é real, mas parcial: nos testes, ela explica uma fração pequena do movimento do preço.',
              'When the Fed, the European Central Bank, the Bank of Japan and private credit add liquidity, part of the money looks for scarce assets, and Bitcoin tends to rise. When liquidity shrinks, it tends to fall. The relationship is real but partial: in tests, it explains a small fraction of the price’s moves.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('O que a história mostra', 'What history shows')}</h3>
          <p>
            {t(
              'O Bitcoin nasceu em janeiro de 2009, no meio da crise financeira, quando os bancos centrais começaram a criar dinheiro em escala inédita para salvar o sistema (o chamado afrouxamento quantitativo).',
              'Bitcoin was born in January 2009, in the middle of the financial crisis, when central banks began creating money on an unprecedented scale to rescue the system (so-called quantitative easing).',
            )}
          </p>
          <p>
            {t(
              'Em 2020, os bancos centrais injetaram trilhões de dólares contra a pandemia, e o BTC saiu de cerca de US$ 5 mil para quase US$ 69 mil. Em 2022, o Fed subiu os juros de perto de zero para mais de 4% e passou a enxugar o próprio balanço, e o BTC perdeu mais de 75%. Em 2024, o BTC subiu com a liquidez ainda fraca, puxado pelos ETFs à vista: a liquidez ajuda, mas não é a única força.',
              'In 2020, central banks injected trillions of dollars against the pandemic, and BTC went from about $5,000 to nearly $69,000. In 2022, the Fed raised rates from near zero to over 4% and began shrinking its balance sheet, and BTC lost more than 75%. In 2024, BTC rose with liquidity still weak, pulled by spot ETFs: liquidity helps, but it is not the only force.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('As duas outras camadas', 'The two other layers')}</h3>
          <p>
            <strong>{t('Dados da rede (on-chain).', 'Network data (on-chain).')}</strong>{' '}
            {t(
              'Como cada movimentação fica registrada, é possível saber quanto os investidores pagaram, em média, pelas suas moedas. Os fundos de ciclo aconteceram quando o preço caiu para perto ou abaixo desse custo.',
              'Because every transaction is recorded, it is possible to know how much investors paid, on average, for their coins. Cycle bottoms happened when price fell close to or below that cost.',
            )}
          </p>
          <p>
            <strong>{t('Estrutura de mercado.', 'Market structure.')}</strong>{' '}
            {t(
              'Ciclos de cerca de quatro anos, ligados aos halvings, e padrões de acumulação e distribuição no gráfico, no estilo Wyckoff.',
              'Cycles of about four years, linked to the halvings, and accumulation and distribution patterns on the chart, in the Wyckoff style.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('A ideia que une tudo', 'The idea that ties it together')}</h3>
          <p>
            {t('Preço barato e gráfico favorável dizem se o momento é ', 'A cheap price and a favorable chart tell you whether the moment is ')}
            <em>{t('caro ou barato', 'expensive or cheap')}</em>
            {t('. A liquidez diz se o ambiente está ', '. Liquidity tells you whether the environment is ')}
            <em>{t('a favor ou contra', 'for or against')}</em>
            {t(' quem tem risco.', ' those holding risk.')}
          </p>
          <p>
            {t(
              'Nenhuma das duas marca a data da alta. Nos testes de 2015 a 2026, a liquidez em alta foi seguida, em média, por retornos melhores, mas o atraso mudou de um período para outro e não houve um prazo fixo, nem de três meses nem de dois. O uso que os dados sustentam é dosar o risco: mais exposição quando a liquidez cresce, menos quando ela encolhe.',
              'Neither one marks the date of the rally. In tests from 2015 to 2026, rising liquidity was followed, on average, by better returns, but the lag changed from one period to another and there was no fixed delay, neither three months nor two. The use the data support is sizing risk: more exposure when liquidity grows, less when it shrinks.',
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
