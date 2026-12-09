/**
 * Carregamento de dados.
 *
 * 1) snapshot.json (gerado por scripts/update-data.mjs, atualizado diariamente pelo GitHub Actions)
 * 2) atualização ao vivo dos dados diários do BTC pela API pública da CoinMetrics,
 *    que permite chamadas direto do navegador (CORS liberado).
 *    As séries macro (FRED) não permitem chamadas do navegador e vêm só do snapshot.
 */
import type { Snapshot } from './types';

const CM_URL =
  'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc' +
  '&metrics=PriceUSD,CapMVRVCur,FlowInExNtv,FlowOutExNtv&frequency=1d&page_size=100';

export async function loadSnapshot(): Promise<Snapshot> {
  const url = `${import.meta.env.BASE_URL}data/snapshot.json?v=${Date.now()}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Não foi possível carregar os dados (${res.status})`);
  const snap = (await res.json()) as Snapshot;
  if (snap.schema !== 1) throw new Error('Formato de dados desconhecido');
  return snap;
}

interface CmRow {
  time: string;
  PriceUSD?: string;
  CapMVRVCur?: string;
  FlowInExNtv?: string;
  FlowOutExNtv?: string;
}

/**
 * Busca os últimos ~60 dias de preço/MVRV/fluxos e mescla no snapshot.
 * Devolve um novo snapshot (não altera o original). Lança erro se a API falhar.
 */
export async function mergeLiveBtc(snap: Snapshot, timeoutMs = 10_000): Promise<{ snap: Snapshot; lastDate: string }> {
  const start = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${CM_URL}&start_time=${start}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`CoinMetrics respondeu ${res.status}`);
    const json = (await res.json()) as { data: CmRow[] };
    const byDate = new Map(snap.btc.rows.map((r) => [r[0], r] as const));
    for (const r of json.data) {
      if (!r.PriceUSD) continue;
      const d = r.time.slice(0, 10);
      const inn = r.FlowInExNtv != null ? Number(r.FlowInExNtv) : null;
      const out = r.FlowOutExNtv != null ? Number(r.FlowOutExNtv) : null;
      const prev = byDate.get(d);
      byDate.set(d, [
        d,
        Number(r.PriceUSD),
        r.CapMVRVCur != null ? Number(r.CapMVRVCur) : (prev?.[2] ?? null),
        inn != null && out != null ? inn - out : (prev?.[3] ?? null),
      ]);
    }
    const rows = [...byDate.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    return { snap: { ...snap, btc: { ...snap.btc, rows } }, lastDate: rows[rows.length - 1][0] };
  } finally {
    clearTimeout(timer);
  }
}
