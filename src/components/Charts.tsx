/**
 * Gráficos interativos (Recharts).
 * Revisão: menos linhas por padrão, fonte 13 px, títulos nos eixos, eixo pintado na cor da série
 * que ele mede, fundo de fases opcional e textos em PT/EN.
 */
import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ModelOutput } from '../model';
import { BLOCKS } from '../model/config';
import { PHASES, type PhaseId } from '../model/phases';
import { t } from '../i18n';
import { fmtAxisUsd, fmtDate, fmtMonth, fmtNum, fmtUsd } from '../lib/format';
import { phaseColor, usePalette, type Palette } from '../lib/palette';

const FONT = 13;
const RANGES = [
  { id: '1y', weeks: 52 },
  { id: '2y', weeks: 104 },
  { id: '4y', weeks: 208 },
  { id: '8y', weeks: 416 },
  { id: 'all', weeks: Infinity },
] as const;
type RangeId = (typeof RANGES)[number]['id'];
const rangeLabel = (id: RangeId) =>
  ({ '1y': t('1 ano', '1 yr'), '2y': t('2 anos', '2 yrs'), '4y': t('4 anos', '4 yrs'), '8y': t('8 anos', '8 yrs'), all: t('Tudo', 'All') })[id];

const blockColor = (p: Palette, id: string) =>
  ({ liquidez: p.blue, competicao: p.grey, valuation: p.red, fluxos: p.muted, estrutura: p.hair, ciclo: p.yellow })[id] ?? p.grey;

function RangePicker({ value, onChange }: { value: RangeId; onChange: (r: RangeId) => void }) {
  return (
    <div className="seg" role="group" aria-label={t('Período', 'Period')}>
      {RANGES.map((r) => (
        <button key={r.id} className={value === r.id ? 'on' : ''} aria-pressed={value === r.id} onClick={() => onChange(r.id)}>
          {rangeLabel(r.id)}
        </button>
      ))}
    </div>
  );
}

/** Segmentos contínuos de fase para pintar o fundo dos gráficos */
function phaseSegments(m: ModelOutput, from: number) {
  const segs: { x1: number; x2: number; phase: PhaseId }[] = [];
  m.phases.forEach((p, i) => {
    const time = m.rows[i].t;
    if (time < from) return;
    const last = segs[segs.length - 1];
    if (last && last.phase === p.phase) last.x2 = time;
    else segs.push({ x1: last ? last.x2 : time, x2: time, phase: p.phase });
  });
  return segs;
}

/** Legenda própria: um item por série, com amostra da linha ou da área */
type Key = { label: string; color: string; kind?: 'line' | 'dash' | 'area' | 'bar' | 'thick' };
function KeyRow({ items }: { items: Key[] }) {
  return (
    <ul className="chart-key">
      {items.map((k) => (
        <li key={k.label}>
          <i className={`k-${k.kind ?? 'line'}`} style={{ ['--c' as string]: k.color }} />
          {k.label}
        </li>
      ))}
    </ul>
  );
}
function PhaseKey() {
  const pal = usePalette();
  return (
    <KeyRow
      items={(Object.keys(PHASES) as PhaseId[]).map((k) => ({ label: `${t('Fundo', 'Background')}: ${PHASES[k].label}`, color: phaseColor(pal, k), kind: 'area' as const }))}
    />
  );
}

interface TipItem {
  name?: string | number;
  value?: unknown;
  color?: string;
  dataKey?: unknown;
}

function makeTooltip(fmt: (key: string, v: number) => string, extra?: (time: number) => string | null) {
  return function Tip({ active, payload, label }: { active?: boolean; payload?: TipItem[]; label?: number }) {
    if (!active || !payload?.length || label == null) return null;
    const ex = extra?.(label);
    return (
      <div className="tip">
        <div className="tip-date">{fmtDate(new Date(label).toISOString())}</div>
        {payload
          .filter((p) => p.value != null && !Array.isArray(p.value))
          .map((p) => (
            <div key={String(p.dataKey)} className="tip-row">
              <i style={{ background: p.color }} />
              <span>{p.name}</span>
              <b>{fmt(String(p.dataKey), Number(p.value))}</b>
            </div>
          ))}
        {ex && <div className="tip-extra">{ex}</div>}
      </div>
    );
  };
}

const logTicks = (min: number, max: number) =>
  [100, 200, 500, 1e3, 2e3, 5e3, 1e4, 2e4, 3e4, 5e4, 7e4, 1e5, 1.5e5, 2e5, 3e5, 5e5, 1e6].filter((v) => v >= min && v <= max);

const tick = (fill: string) => ({ fontSize: FONT, fill });
const axisLabel = (value: string, fill: string, side: 'left' | 'right' = 'left') => ({
  value,
  angle: side === 'left' ? -90 : 90,
  position: side === 'left' ? ('insideLeft' as const) : ('insideRight' as const),
  style: { fontSize: 12, fill, textAnchor: 'middle' as const, fontWeight: 600 },
  offset: 6,
});

function Toggle({ on, onChange, children }: { on: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className={`chip ${on ? 'on' : ''}`}>
      <input type="checkbox" checked={on} onChange={onChange} /> {children}
    </label>
  );
}

// ---------------------------------------------------------------------------------- preço
export function PriceChart({ m }: { m: ModelOutput }) {
  const pal = usePalette();
  const [range, setRange] = useState<RangeId>('4y');
  const [show, setShow] = useState({ lth: false, sth: false, ma200w: false, bands: true, phases: false });
  const weeks = RANGES.find((r) => r.id === range)!.weeks;
  const rows = weeks === Infinity ? m.rows : m.rows.slice(-weeks);
  const from = rows[0].t;
  const data = useMemo(
    () =>
      rows.map((r) => ({
        t: r.t,
        price: r.price,
        realized: r.realized,
        lth: r.lth,
        sth: r.sth,
        ma200w: r.ma200w,
        valueZone: r.realized ? [0.75 * r.realized, r.realized] : null,
        euphoria: r.realized ? [2.6 * r.realized, 3.5 * r.realized] : null,
      })),
    [rows],
  );
  const segs = phaseSegments(m, from);
  const vals = data
    .flatMap((d) => [d.price, d.realized ? d.realized * 0.75 : null, show.bands && d.realized ? d.realized * 3.5 : null])
    .filter((v): v is number => v != null && v > 0);
  const min = Math.min(...vals) * 0.9;
  const max = Math.max(...vals) * 1.1;
  const Tip = makeTooltip(
    (_k, v) => fmtUsd(v),
    (time) => {
      const i = m.rows.findIndex((r) => r.t === time);
      return i >= 0 ? `MVRV ${fmtNum(m.rows[i].mvrv, 2)} · ${t('fase', 'phase')}: ${PHASES[m.phases[i].phase].label}` : null;
    },
  );
  const toggle = (k: keyof typeof show) => setShow((s) => ({ ...s, [k]: !s[k] }));
  const keys: Key[] = [
    { label: t('Preço do BTC', 'BTC price'), color: pal.ink, kind: 'thick' },
    { label: t('Preço realizado (custo médio de todas as moedas)', 'Realized price (average cost of all coins)'), color: pal.blue },
  ];
  if (show.bands)
    keys.push(
      { label: t('Zona de valor: 0,75 a 1× o preço realizado', 'Value zone: 0.75 to 1× realized price'), color: pal.blue, kind: 'area' },
      { label: t('Zona de euforia: 2,6 a 3,5× o preço realizado', 'Euphoria zone: 2.6 to 3.5× realized price'), color: pal.red, kind: 'area' },
    );
  if (show.lth) keys.push({ label: t('Custo de quem segura há mais de 5 meses (LTH)', 'Cost of holders over 5 months (LTH)'), color: pal.blue, kind: 'dash' });
  if (show.sth) keys.push({ label: t('Custo de quem comprou nos últimos 5 meses (STH)', 'Cost of buyers from the last 5 months (STH)'), color: pal.red });
  if (show.ma200w) keys.push({ label: t('Média de 200 semanas', '200-week average'), color: pal.grey });

  return (
    <section className="section chart-section" id="grafico-preco">
      <div className="row-between wrap">
        <h2>{t('Preço do BTC e o custo médio dos investidores', 'BTC price and investors’ average cost')}</h2>
        <RangePicker value={range} onChange={setRange} />
      </div>
      <div className="chips">
        <Toggle on={show.bands} onChange={() => toggle('bands')}>{t('Zonas de valor e euforia', 'Value and euphoria zones')}</Toggle>
        <Toggle on={show.lth} onChange={() => toggle('lth')}>{t('Custo LTH', 'LTH cost')}</Toggle>
        <Toggle on={show.sth} onChange={() => toggle('sth')}>{t('Custo STH', 'STH cost')}</Toggle>
        <Toggle on={show.ma200w} onChange={() => toggle('ma200w')}>{t('Média 200 semanas', '200-week average')}</Toggle>
        <Toggle on={show.phases} onChange={() => toggle('phases')}>{t('Fases no fundo', 'Phases in background')}</Toggle>
      </div>
      <KeyRow items={keys} />
      <div className="chart-box tall">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 12, bottom: 4, left: 10 }}>
            <CartesianGrid stroke={pal.hair} vertical={false} />
            {show.phases &&
              segs.map((s) => <ReferenceArea key={s.x1} x1={s.x1} x2={s.x2} fill={phaseColor(pal, s.phase)} fillOpacity={0.1} ifOverflow="hidden" />)}
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtMonth} stroke={pal.ink} tick={tick(pal.ink)} minTickGap={56} padding={{ left: 14, right: 18 }} tickMargin={8} />
            <YAxis
              scale="log"
              domain={[min, max]}
              ticks={logTicks(min, max)}
              tickFormatter={fmtAxisUsd}
              stroke={pal.ink}
              tick={tick(pal.ink)}
              width={68}
              allowDataOverflow
              label={axisLabel(t('US$ (escala log)', 'US$ (log scale)'), pal.muted)}
            />
            <Tooltip content={<Tip />} />
            {show.bands && <Area dataKey="valueZone" name={t('Zona de valor', 'Value zone')} stroke="none" fill={pal.blue} fillOpacity={0.2} isAnimationActive={false} />}
            {show.bands && <Area dataKey="euphoria" name={t('Zona de euforia', 'Euphoria zone')} stroke="none" fill={pal.red} fillOpacity={0.16} isAnimationActive={false} />}
            <Line dataKey="realized" name={t('Preço realizado', 'Realized price')} stroke={pal.blue} dot={false} strokeWidth={2} isAnimationActive={false} />
            {show.lth && <Line dataKey="lth" name={t('Custo LTH', 'LTH cost')} stroke={pal.blue} strokeDasharray="7 4" dot={false} strokeWidth={1.6} isAnimationActive={false} connectNulls />}
            {show.sth && <Line dataKey="sth" name={t('Custo STH', 'STH cost')} stroke={pal.red} dot={false} strokeWidth={2} isAnimationActive={false} connectNulls />}
            {show.ma200w && <Line dataKey="ma200w" name={t('Média 200 semanas', '200-week average')} stroke={pal.grey} dot={false} strokeWidth={1.6} isAnimationActive={false} />}
            <Line dataKey="price" name={t('Preço do BTC', 'BTC price')} stroke={pal.ink} dot={false} strokeWidth={2.6} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {show.phases && <PhaseKey />}
      <p className="chart-note">
        <strong>{t('Como ler.', 'How to read.')}</strong>{' '}
        {t(
          'A linha mais grossa é o preço. A linha laranja é o preço médio pago por todas as moedas (preço realizado). Quando o preço entra na faixa laranja, está abaixo desse custo médio: é onde ficaram os fundos históricos. Na faixa marrom, está 2,6 a 3,5 vezes acima: onde ficaram os topos. Use os botões para ligar as outras linhas.',
          'The thickest line is price. The orange line is the average price paid for all coins (realized price). When price enters the orange band, it is below that average cost: where historical bottoms formed. In the brown band, it is 2.6 to 3.5 times above: where the tops formed. Use the buttons to turn on the other lines.',
        )}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------------- MVRV
export function MvrvChart({ m }: { m: ModelOutput }) {
  const pal = usePalette();
  const [range, setRange] = useState<RangeId>('8y');
  const weeks = RANGES.find((r) => r.id === range)!.weeks;
  const rows = weeks === Infinity ? m.rows : m.rows.slice(-weeks);
  const data = rows.map((r) => ({ t: r.t, mvrv: r.mvrv }));
  const Tip = makeTooltip((_k, v) => fmtNum(v, 2));
  const max = Math.max(3.6, ...data.map((d) => d.mvrv ?? 0)) * 1.05;
  return (
    <section className="section chart-section" id="grafico-mvrv">
      <div className="row-between wrap">
        <h2>{t('MVRV: preço dividido pelo custo médio', 'MVRV: price divided by average cost')}</h2>
        <RangePicker value={range} onChange={setRange} />
      </div>
      <KeyRow
        items={[
          { label: 'MVRV', color: pal.ink, kind: 'thick' },
          { label: t('Abaixo de 1: zona de fundo', 'Below 1: bottom zone'), color: pal.blue, kind: 'area' },
          { label: t('Acima de 2,6: zona de topo', 'Above 2.6: top zone'), color: pal.red, kind: 'area' },
        ]}
      />
      <div className="chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 12, bottom: 4, left: 10 }}>
            <CartesianGrid stroke={pal.hair} vertical={false} />
            <ReferenceArea y1={0} y2={1} fill={pal.blue} fillOpacity={0.16} ifOverflow="hidden" />
            <ReferenceArea y1={2.6} y2={max} fill={pal.red} fillOpacity={0.13} ifOverflow="hidden" />
            <ReferenceLine y={1} stroke={pal.blue} strokeWidth={1.5} />
            <ReferenceLine y={2.6} stroke={pal.red} strokeWidth={1.5} />
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtMonth} stroke={pal.ink} tick={tick(pal.ink)} minTickGap={56} padding={{ left: 14, right: 18 }} tickMargin={8} />
            <YAxis
              domain={[0, max]}
              ticks={[0, 1, 2.6, 4].filter((v) => v <= max)}
              stroke={pal.ink}
              tick={tick(pal.ink)}
              tickFormatter={(v) => fmtNum(v, 1)}
              width={56}
              label={axisLabel(t('vezes o custo médio', 'times average cost'), pal.muted)}
            />
            <Tooltip content={<Tip />} />
            <Line dataKey="mvrv" name="MVRV" stroke={pal.ink} dot={false} strokeWidth={2.2} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-note">
        <strong>{t('Como ler.', 'How to read.')}</strong>{' '}
        {t(
          'O MVRV divide o preço atual pelo preço médio pago por todas as moedas. Abaixo de 1, quem tem BTC está, em média, no prejuízo: aconteceu perto dos fundos de 2015, 2018–19 e 2022. Acima de 2,6, o lucro médio é muito alto: região dos topos de 2013, 2017 e 2021. O topo de 2025 aconteceu com MVRV de 2,3: cada topo vem num nível mais baixo.',
          'MVRV divides the current price by the average price paid for all coins. Below 1, holders are on average at a loss: this happened near the bottoms of 2015, 2018–19 and 2022. Above 2.6, the average profit is very high: the region of the 2013, 2017 and 2021 tops. The 2025 top happened at an MVRV of 2.3: each top comes at a lower level.',
        )}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------------- painéis empilhados
/** Um painel de um gráfico em várias faixas: rótulo próprio, altura própria, eixo X compartilhado via syncId */
function Panel({ label, height, children }: { label: string; height: number; children: React.ReactElement }) {
  return (
    <div className="panel">
      <div className="panel-label">{label}</div>
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
const xAxisProps = (pal: Palette, hideTicks = false) => ({
  dataKey: 't',
  type: 'number' as const,
  scale: 'time' as const,
  domain: ['dataMin', 'dataMax'] as [string, string],
  tickFormatter: fmtMonth,
  stroke: pal.ink,
  tick: hideTicks ? false : tick(pal.ink),
  height: hideTicks ? 6 : 30,
  minTickGap: 56,
  padding: { left: 14, right: 18 },
  tickMargin: 8,
});
const Y_W = 64;

// ---------------------------------------------------------------------------------- score
export function ScoreChart({ m }: { m: ModelOutput }) {
  const pal = usePalette();
  const [range, setRange] = useState<RangeId>('4y');
  const [blocks, setBlocks] = useState(false);
  const weeks = RANGES.find((r) => r.id === range)!.weeks;
  const start = weeks === Infinity ? 0 : Math.max(0, m.rows.length - weeks);
  const data = m.rows.slice(start).map((r, i) => {
    const s = m.scores[start + i];
    return { t: r.t, total: s.total, price: r.price, ...s.blocks };
  });
  const Tip = makeTooltip((k, v) => (k === 'price' ? fmtUsd(v) : fmtNum(v, 0)));
  const keys: Key[] = [
    { label: t('Nota geral (0–100)', 'Overall score (0–100)'), color: pal.ink, kind: 'thick' },
    { label: t('60 ou mais: favorável', '60 or more: favorable'), color: pal.blue, kind: 'area' },
    { label: t('Abaixo de 30: risco elevado', 'Below 30: high risk'), color: pal.red, kind: 'area' },
  ];
  if (blocks) BLOCKS.forEach((b) => keys.push({ label: b.label, color: blockColor(pal, b.id) }));
  return (
    <section className="section chart-section" id="grafico-score">
      <div className="row-between wrap">
        <h2>{t('A nota do modelo ao longo do tempo', 'The model’s score over time')}</h2>
        <RangePicker value={range} onChange={setRange} />
      </div>
      <div className="chips">
        <Toggle on={blocks} onChange={() => setBlocks(!blocks)}>{t('Os seis grupos', 'The six groups')}</Toggle>
      </div>
      <KeyRow items={keys} />
      <div className="panels">
        <Panel label={t('Preço do BTC, US$ (escala log)', 'BTC price, US$ (log scale)')} height={150}>
          <ComposedChart data={data} syncId="score" margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={pal.hair} vertical={false} />
            <XAxis {...xAxisProps(pal, true)} />
            <YAxis scale="log" domain={['auto', 'auto']} tickFormatter={fmtAxisUsd} stroke={pal.ink} tick={tick(pal.ink)} width={Y_W} tickCount={3} />
            <Tooltip content={<Tip />} />
            <Line dataKey="price" name={t('Preço', 'Price')} stroke={pal.ink} dot={false} strokeWidth={1.6} isAnimationActive={false} />
          </ComposedChart>
        </Panel>
        <Panel label={t('Nota do modelo, 0 a 100', 'Model score, 0 to 100')} height={300}>
          <ComposedChart data={data} syncId="score" margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={pal.hair} vertical={false} />
            <ReferenceArea y1={60} y2={100} fill={pal.blue} fillOpacity={0.14} />
            <ReferenceArea y1={0} y2={30} fill={pal.red} fillOpacity={0.1} />
            <XAxis {...xAxisProps(pal)} />
            <YAxis domain={[0, 100]} ticks={[0, 30, 60, 100]} stroke={pal.ink} tick={tick(pal.ink)} width={Y_W} />
            <Tooltip content={<Tip />} />
            {blocks &&
              BLOCKS.map((b) => (
                <Line key={b.id} dataKey={b.id} name={b.label} stroke={blockColor(pal, b.id)} dot={false} strokeWidth={1.2} isAnimationActive={false} />
              ))}
            <Line dataKey="total" name={t('Nota geral', 'Overall score')} stroke={pal.ink} dot={false} strokeWidth={2.4} isAnimationActive={false} />
          </ComposedChart>
        </Panel>
      </div>
      <p className="chart-note">
        <strong>{t('Como ler.', 'How to read.')}</strong>{' '}
        {t(
          'Em cima, o preço; embaixo, a nota geral do modelo, recalculada semana a semana com as mesmas regras de hoje. Os dois painéis usam a mesma linha do tempo. Acima de 60 (faixa laranja), a maioria dos sinais é favorável; abaixo de 30 (faixa marrom), o risco é elevado.',
          'Top, price; bottom, the model’s overall score, recalculated week by week with today’s rules. Both panels share the same timeline. Above 60 (orange band), most signals are favorable; below 30 (brown band), risk is high.',
        )}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------------- liquidez
export function LiquidityChart({ m }: { m: ModelOutput }) {
  const pal = usePalette();
  const rows = m.rows.filter((r) => r.date >= '2019-01-01');
  // estende o eixo 91 dias à frente com a liquidez que ainda vai "chegar" ao preço
  const lastT = rows[rows.length - 1].t;
  const future = m.rows
    .filter((r) => r.gli != null && r.t > lastT - 91 * 864e5)
    .map((r) => ({ t: r.t + 91 * 864e5, price: null as number | null, gliLead: r.gli }));
  const data = [...rows.map((r) => ({ t: r.t, price: r.price as number | null, gliLead: r.gliLead })), ...future];
  const endT = data[data.length - 1].t;
  const Tip = makeTooltip((k, v) => (k === 'price' ? fmtUsd(v) : t(`US$ ${fmtNum(v, 2)} tri`, `$${fmtNum(v, 2)} trillion`)));
  const today = (
    <ReferenceLine
      x={lastT}
      stroke={pal.ink}
      strokeDasharray="3 3"
    />
  );
  return (
    <section className="section chart-section" id="grafico-liquidez">
      <h2>{t('Liquidez global, adiantada 3 meses, e o preço do BTC', 'Global liquidity, shifted 3 months ahead, and BTC price')}</h2>
      <KeyRow
        items={[
          { label: t('Preço do BTC', 'BTC price'), color: pal.ink, kind: 'thick' },
          { label: t('Liquidez global, deslocada 91 dias para a frente', 'Global liquidity, shifted 91 days ahead'), color: pal.blue, kind: 'thick' },
          { label: t('Depois da linha tracejada (hoje): liquidez que ainda deve chegar ao preço', 'After the dashed line (today): liquidity still expected to reach price'), color: pal.blue, kind: 'area' },
        ]}
      />
      <div className="panels">
        <Panel label={t('Preço do BTC, US$ (escala log)', 'BTC price, US$ (log scale)')} height={240}>
          <ComposedChart data={data} syncId="liq" margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={pal.hair} vertical={false} />
            <ReferenceArea x1={lastT} x2={endT} fill={pal.blue} fillOpacity={0.08} />
            {today}
            <XAxis {...xAxisProps(pal, true)} />
            <YAxis scale="log" domain={['auto', 'auto']} tickFormatter={fmtAxisUsd} stroke={pal.ink} tick={tick(pal.ink)} width={Y_W} />
            <Tooltip content={<Tip />} />
            <Line dataKey="price" name="BTC" stroke={pal.ink} dot={false} strokeWidth={2} isAnimationActive={false} />
          </ComposedChart>
        </Panel>
        <Panel label={t('Liquidez global +91 dias, US$ trilhões', 'Global liquidity +91 days, US$ trillions')} height={220}>
          <ComposedChart data={data} syncId="liq" margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={pal.hair} vertical={false} />
            <ReferenceArea x1={lastT} x2={endT} fill={pal.blue} fillOpacity={0.08} />
            {today}
            <XAxis {...xAxisProps(pal)} />
            <YAxis domain={['auto', 'auto']} tickFormatter={(v) => fmtNum(v, 0)} stroke={pal.ink} tick={tick(pal.ink)} width={Y_W} tickCount={4} />
            <Tooltip content={<Tip />} />
            <Line dataKey="gliLead" name={t('Liquidez +91 dias', 'Liquidity +91 days')} stroke={pal.blue} dot={false} strokeWidth={2.4} isAnimationActive={false} connectNulls />
          </ComposedChart>
        </Panel>
      </div>
      <p className="chart-note">
        <strong>{t('Como ler.', 'How to read.')}</strong>{' '}
        {t(
          'Em cima, o preço do BTC. Embaixo, o dinheiro em circulação no mundo: quanto os bancos centrais dos EUA, da Europa e do Japão injetam no sistema, mais o dinheiro na economia americana (M2). Compare a direção das duas linhas: quando a de baixo sobe, a de cima costuma subir alguns meses depois.',
          'Top, BTC price. Bottom, the money circulating in the world: how much the central banks of the US, Europe and Japan inject into the system, plus the money in the US economy (M2). Compare the direction of the two lines: when the bottom one rises, the top one usually rises a few months later.',
        )}
      </p>
      <div className="aside-note">
        <h3>{t('Por que 91 dias?', 'Why 91 days?')}</h3>
        <p>
          {t(
            'Dinheiro novo não chega ao preço do Bitcoin no mesmo dia. Quando um banco central injeta recursos, eles passam primeiro pelos bancos, pelo crédito e pelos títulos, e só depois chegam aos ativos de risco. Por isso a linha da liquidez foi empurrada para a frente: o que aparece hoje no painel de baixo é a liquidez de três meses atrás, e o que aparece depois da linha tracejada é a liquidez que já aconteceu, mas ainda não deveria ter chegado ao preço.',
            'New money does not reach Bitcoin’s price on the same day. When a central bank injects funds, they pass first through banks, credit and bonds, and only later reach risk assets. That is why the liquidity line is pushed forward: what the bottom panel shows today is liquidity from three months ago, and what appears after the dashed line is liquidity that has already happened but should not yet have reached price.',
          )}
        </p>
        <p>
          {t(
            'O número 91 é uma convenção, não uma descoberta deste app. São 13 semanas, um trimestre, o atraso que analistas de liquidez global como Michael Howell (CrossBorder Capital) usam em seus gráficos. Outros analistas falam em algo entre 2 e 3 meses.',
            'The number 91 is a convention, not a finding of this app. It is 13 weeks, one quarter: the lag that global liquidity analysts such as Michael Howell (CrossBorder Capital) use in their charts. Other analysts put it between 2 and 3 months.',
          )}
        </p>
        <p>
          {t(
            'Nos testes com os dados deste app, de 2015 a 2026, nenhum atraso se destacou de forma confiável: o melhor mudava conforme o prazo analisado, e nenhum passou num teste que desconta a chance de achar um bom atraso por acaso. O deslocamento de 91 dias fica no gráfico só para facilitar a comparação visual. Use o gráfico para ver a direção da maré, não como um relógio que marca a data da próxima alta.',
            'In tests with this app’s data, from 2015 to 2026, no lag stood out reliably: the best one changed with the horizon studied, and none passed a test that discounts the chance of finding a good lag by luck. The 91-day shift stays on the chart only to make the visual comparison easier. Use the chart to see which way the tide is moving, not as a clock that marks the date of the next rally.',
          )}
        </p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------- fluxos
export function FlowsChart({ m }: { m: ModelOutput }) {
  const pal = usePalette();
  const data = m.rows
    .filter((r) => r.date >= '2024-01-14')
    .map((r) => {
      const nf = r.netflow30 == null ? null : -r.netflow30;
      const pos = (v: number | null) => (v == null ? null : Math.max(v, 0));
      const neg = (v: number | null) => (v == null ? null : Math.min(v, 0));
      return { t: r.t, etf30: r.etf30, etfPos: pos(r.etf30), etfNeg: neg(r.etf30), netflow30: nf, nfPos: pos(nf), nfNeg: neg(nf) };
    });
  const Tip = makeTooltip((_k, v) => `${fmtNum(v, 0)} BTC`);
    const yk = (v: number) => `${fmtNum(v / 1000, 0)}k`;
  return (
    <section className="section chart-section" id="grafico-fluxos">
      <h2>{t('Quem está comprando: ETFs e corretoras (30 dias)', 'Who is buying: ETFs and exchanges (30 days)')}</h2>
      <KeyRow
        items={[
          { label: t('Acima de zero: demanda', 'Above zero: demand'), color: pal.blue, kind: 'area' },
          { label: t('Abaixo de zero: oferta', 'Below zero: supply'), color: pal.red, kind: 'area' },
        ]}
      />
      <div className="panels">
        <Panel label={t('ETFs à vista dos EUA: BTC comprados (+) ou vendidos (−)', 'US spot ETFs: BTC bought (+) or sold (−)')} height={200}>
          <ComposedChart data={data} syncId="flows" margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={pal.hair} vertical={false} />
            <ReferenceLine y={0} stroke={pal.ink} />
            <XAxis {...xAxisProps(pal, true)} />
            <YAxis domain={[-130000, 130000]} ticks={[-100000, 0, 100000]} tickFormatter={yk} stroke={pal.ink} tick={tick(pal.ink)} width={Y_W} allowDataOverflow />
            <Tooltip content={<Tip />} />
            <Area dataKey="etfPos" stroke="none" fill={pal.blue} fillOpacity={0.6} isAnimationActive={false} tooltipType="none" />
            <Area dataKey="etfNeg" stroke="none" fill={pal.red} fillOpacity={0.55} isAnimationActive={false} tooltipType="none" />
            <Line dataKey="etf30" name="ETFs" stroke={pal.ink} strokeWidth={1.2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </Panel>
        <Panel label={t('Corretoras: moedas saindo (+) ou entrando (−)', 'Exchanges: coins leaving (+) or entering (−)')} height={220}>
          <ComposedChart data={data} syncId="flows" margin={{ top: 6, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={pal.hair} vertical={false} />
            <ReferenceLine y={0} stroke={pal.ink} />
            <XAxis {...xAxisProps(pal)} />
            <YAxis domain={[-130000, 130000]} ticks={[-100000, 0, 100000]} tickFormatter={yk} stroke={pal.ink} tick={tick(pal.ink)} width={Y_W} allowDataOverflow />
            <Tooltip content={<Tip />} />
            <Area dataKey="nfPos" stroke="none" fill={pal.blue} fillOpacity={0.6} isAnimationActive={false} tooltipType="none" />
            <Area dataKey="nfNeg" stroke="none" fill={pal.red} fillOpacity={0.55} isAnimationActive={false} tooltipType="none" />
            <Line dataKey="netflow30" name={t('Corretoras', 'Exchanges')} stroke={pal.ink} strokeWidth={1.2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </Panel>
      </div>
      <p className="chart-note">
        <strong>{t('Como ler.', 'How to read.')}</strong>{' '}
        {t(
          'Os dois painéis usam a mesma escala e a mesma linha do tempo. Laranja, acima de zero, é demanda: ETFs comprando, ou moedas saindo das corretoras para serem guardadas. Marrom, abaixo de zero, é oferta: ETFs vendendo, ou moedas entrando nas corretoras para possível venda. Os dois em laranja ao mesmo tempo indicam demanda forte.',
          'Both panels use the same scale and timeline. Orange, above zero, is demand: ETFs buying, or coins leaving exchanges to be held. Brown, below zero, is supply: ETFs selling, or coins entering exchanges for possible sale. Both orange at once signal strong demand.',
        )}
      </p>
    </section>
  );
}
