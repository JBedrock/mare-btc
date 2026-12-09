#!/usr/bin/env node
/**
 * update-data.mjs — coleta dados públicos e grava public/data/snapshot.json
 *
 * Fontes (todas gratuitas, sem chave de API):
 *  - CoinMetrics Community API: preço, MVRV, fluxos de corretoras
 *  - BGeometrics (bitcoin-data.com): custo LTH/STH, open interest, funding, fluxo de ETFs spot
 *  - FRED (St. Louis Fed): balanços de Fed/BCE/BoJ, TGA, reverse repo, M2, NFCI,
 *    spread high yield, dólar amplo, juro real de 10 anos, T-bill de 3 meses
 *  - Fiscal Data (Tesouro dos EUA): operações de recompra (buybacks)
 *
 * O script NÃO calcula o modelo: ele só baixa, alinha e grava as séries brutas.
 * O modelo roda no navegador (src/model), o que deixa o cálculo auditável e testável.
 *
 * Robustez: se uma fonte falhar, a série anterior do snapshot é mantida e
 * marcada como "stale" em `sources`, para o app avisar o usuário.
 *
 * Uso:  node scripts/update-data.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'public', 'data', 'snapshot.json');
const START_DAILY = '2012-01-01';
const START_MACRO = '2014-01-01';
const FRED_START = '2013-01-01'; // 1 ano antes da grade macro, para médias e variações

// ---------------------------------------------------------------- utilidades
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (v, d = 4) => (v == null || !Number.isFinite(v) ? null : Number(v.toFixed(d)));

async function get(url, as = 'json', tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'mare-btc/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
      return as === 'json' ? await res.json() : await res.text();
    } catch (e) {
      lastErr = e;
      await sleep(1500 * (i + 1));
    }
  }
  throw lastErr;
}

/** FRED CSV -> [[data, valor]] (ignora valores ausentes ".") */
async function fred(id) {
  const txt = await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`, 'text');
  return txt
    .trim()
    .split('\n')
    .slice(1)
    .map((l) => l.split(','))
    .filter(([d, v]) => d >= FRED_START && v && v !== '.')
    .map(([d, v]) => [d, Number(v)]);
}

/** CoinMetrics community: paginação via next_page_url */
async function coinmetrics(metrics) {
  let url =
    `https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=${metrics.join(',')}` +
    `&frequency=1d&start_time=${START_DAILY}&page_size=10000`;
  const rows = [];
  while (url) {
    const j = await get(url);
    rows.push(...j.data);
    url = j.next_page_url || null;
  }
  return rows;
}

/** BGeometrics: lista de objetos {d, <campo>} */
async function bg(endpoint, field) {
  const j = await get(`https://bitcoin-data.com/v1/${endpoint}`);
  return j
    .filter((r) => r[field] != null && r[field] !== '')
    .map((r) => [String(r.d).slice(0, 10), Number(r[field])]);
}

/** Recompras do Tesouro (valor aceito, US$) */
async function buybacks() {
  const base =
    'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/buybacks_operations' +
    '?fields=operation_date,total_par_amt_accepted&sort=operation_date&page%5Bsize%5D=1000';
  const j = await get(base);
  return j.data
    .filter((r) => r.total_par_amt_accepted && r.total_par_amt_accepted !== 'null')
    .map((r) => [r.operation_date, Number(r.total_par_amt_accepted)]);
}

/** Valor mais recente com data <= d (séries ordenadas) */
function asOf(series) {
  let i = 0;
  return (d) => {
    while (i + 1 < series.length && series[i + 1][0] <= d) i++;
    return series.length && series[i][0] <= d ? series[i][1] : null;
  };
}

/** Agrupa valores diários (soma) — usado para funding (média) e buybacks (soma) */
function dailyAgg(pairs, mode = 'mean') {
  const m = new Map();
  for (const [d, v] of pairs) {
    const k = d.slice(0, 10);
    const a = m.get(k) || [];
    a.push(v);
    m.set(k, a);
  }
  return [...m.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([d, a]) => [d, mode === 'sum' ? a.reduce((x, y) => x + y, 0) : a.reduce((x, y) => x + y, 0) / a.length]);
}

// ------------------------------------------------------------------ coleta
async function main() {
  let prev = null;
  try {
    prev = JSON.parse(await fs.readFile(OUT, 'utf8'));
  } catch {
    /* primeiro run */
  }
  const sources = {};
  const keep = async (key, label, fn) => {
    try {
      const v = await fn();
      sources[key] = { label, status: 'ok', last: lastDate(v) };
      return v;
    } catch (e) {
      console.warn(`! ${label}: ${e.message} — mantendo dado anterior`);
      sources[key] = { label, status: 'stale', error: String(e.message), last: prev?.sources?.[key]?.last ?? null };
      return pick(prev, key);
    }
  };

  // --- BTC (CoinMetrics)
  const cm = await keep('btc', 'CoinMetrics — preço, MVRV, fluxos de corretoras', async () => {
    const rows = await coinmetrics(['PriceUSD', 'CapMVRVCur', 'FlowInExNtv', 'FlowOutExNtv']);
    return rows
      .filter((r) => r.PriceUSD)
      .map((r) => {
        const inn = r.FlowInExNtv != null ? Number(r.FlowInExNtv) : null;
        const out = r.FlowOutExNtv != null ? Number(r.FlowOutExNtv) : null;
        return [
          r.time.slice(0, 10),
          round(Number(r.PriceUSD), 2),
          round(Number(r.CapMVRVCur), 4),
          inn != null && out != null ? round(inn - out, 1) : null,
        ];
      });
  });

  // --- BGeometrics (limite de requisições baixo: chamadas sequenciais)
  const lth = await keep('lth', 'BGeometrics — custo médio LTH', () => bg('lth-realized-price', 'lthRealizedPrice'));
  const sth = await keep('sth', 'BGeometrics — custo médio STH', () => bg('sth-realized-price', 'sthRealizedPrice'));
  const oi = await keep('oi', 'BGeometrics — open interest de futuros', () =>
    bg('open-interest-futures', 'openInterestFutures'),
  );
  const funding = await keep('funding', 'BGeometrics — funding rate', async () =>
    dailyAgg(await bg('funding-rate', 'fundingRate')).map(([d, v]) => [d, round(v * 1e4, 3)]),
  );
  const etf = await keep('etf', 'BGeometrics — fluxo líquido de ETFs spot (BTC)', () => bg('etf-flow-btc', 'etfFlow'));

  // --- Tesouro
  const bb = await keep('buybacks', 'Fiscal Data — recompras do Tesouro', async () =>
    dailyAgg(await buybacks(), 'sum').map(([d, v]) => [d, round(v / 1e9, 3)]),
  );

  // --- FRED
  const fredIds = {
    walcl: 'WALCL', // Fed, total de ativos (US$ mi, semanal)
    tga: 'WTREGEN', // Conta do Tesouro no Fed (US$ mi, semanal)
    rrp: 'RRPONTSYD', // Reverse repo (US$ bi, diário)
    ecb: 'ECBASSETSW', // BCE, total de ativos (€ mi, semanal)
    eurusd: 'DEXUSEU',
    boj: 'JPNASSETS', // BoJ, total de ativos (¥ 100 mi, mensal)
    usdjpy: 'DEXJPUS',
    m2: 'M2SL', // M2 EUA (US$ bi, mensal)
    nfci: 'NFCI',
    hy: 'BAMLH0A0HYM2', // spread high yield (p.p.)
    dxy: 'DTWEXBGS', // dólar amplo
    realYield: 'DFII10', // juro real 10 anos (TIPS)
    tbill: 'DTB3', // T-bill 3 meses
  };
  const fr = {};
  for (const [k, id] of Object.entries(fredIds)) {
    fr[k] = await keep(`fred_${k}`, `FRED — ${id}`, () => fred(id));
  }

  // --- GLI proxy em grade semanal (datas do WALCL, quartas-feiras)
  const grid = fr.walcl.map(([d]) => d).filter((d) => d >= START_MACRO);
  const A = Object.fromEntries(Object.entries(fr).map(([k, s]) => [k, asOf(s)]));
  const macro = grid.map((d) => {
    const fed = A.walcl(d) / 1e6;
    const tga = A.tga(d) / 1e6;
    const rrp = (A.rrp(d) ?? 0) / 1e3;
    const ecbUsd = (A.ecb(d) * A.eurusd(d)) / 1e6;
    const bojUsd = (A.boj(d) * 1e8) / A.usdjpy(d) / 1e12;
    const m2 = A.m2(d) / 1e3;
    const fedNet = fed - tga - rrp;
    return [
      d,
      round(fedNet + ecbUsd + bojUsd + m2, 4), // gli (US$ tri)
      round(fedNet, 4),
      round(ecbUsd, 4),
      round(bojUsd, 4),
      round(m2, 4),
      round(tga * 1000, 1), // TGA em US$ bi
      round(A.nfci(d), 3),
      round(A.hy(d), 2),
      round(A.dxy(d), 3),
      round(A.realYield(d), 2),
      round(A.tbill(d), 2),
    ];
  });

  // --- Power Law: ajuste log-log do preço diário desde 2011 (dias desde o bloco gênese)
  const genesis = Date.UTC(2009, 0, 3);
  const pl = fitPowerLaw(cm.map(([d, p]) => [(Date.parse(d) - genesis) / 864e5, p]));

  // --- altura do bloco no momento da coleta (mempool.space); se falhar, mantém a anterior
  let blockHeight = prev?.blockHeight ?? null;
  try {
    const r = await fetch('https://mempool.space/api/blocks/tip/height');
    if (r.ok) blockHeight = Number(await r.text()) || blockHeight;
  } catch {
    /* mantém a anterior */
  }

  const snapshot = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    blockHeight,
    sources,
    powerLaw: pl,
    btc: { columns: ['date', 'price', 'mvrv', 'exchangeNetflow'], rows: cm },
    lth,
    sth,
    oi: oi.map(([d, v]) => [d, round(v / 1e9, 3)]).filter(([, v]) => v != null), // US$ bi
    funding, // bps por 8h (média diária)
    etf: etf.map(([d, v]) => [d, round(v, 1)]),
    buybacks: bb, // US$ bi aceitos por dia de operação
    macro: {
      columns: ['date', 'gli', 'fedNet', 'ecbUsd', 'bojUsd', 'm2', 'tga', 'nfci', 'hy', 'dxy', 'realYield', 'tbill'],
      rows: macro,
    },
  };
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify(snapshot));
  const stale = Object.values(sources).filter((s) => s.status !== 'ok').length;
  console.log(`snapshot gravado: ${OUT} (${cm.length} dias de BTC, ${macro.length} semanas macro, ${stale} fontes desatualizadas)`);
}

function lastDate(v) {
  if (Array.isArray(v) && v.length) return String(v[v.length - 1][0]);
  return null;
}
function pick(prev, key) {
  if (!prev) throw new Error(`Fonte ${key} indisponível e não há snapshot anterior`);
  if (key === 'btc') return prev.btc.rows;
  if (key.startsWith('fred_')) throw new Error('FRED indisponível'); // séries FRED não são guardadas separadamente
  return prev[key] ?? [];
}

/** Regressão log10(preço) = a + b·log10(dias), com faixas nos percentis 2,5% e 97,5% dos resíduos */
function fitPowerLaw(points) {
  const pts = points.filter(([, p]) => p > 0);
  const xs = pts.map(([t]) => Math.log10(t));
  const ys = pts.map(([, p]) => Math.log10(p));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  const b = sxy / sxx;
  const a = my - b * mx;
  const res = xs.map((x, i) => ys[i] - (a + b * x)).sort((p, q) => p - q);
  const q = (p) => res[Math.floor(p * (n - 1))];
  return { a: round(a, 5), b: round(b, 5), resLow: round(q(0.025), 4), resHigh: round(q(0.975), 4), fittedFrom: START_DAILY };
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
