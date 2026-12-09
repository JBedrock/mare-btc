/**
 * Formato do arquivo public/data/snapshot.json, gerado por scripts/update-data.mjs.
 * Séries simples são pares [data ISO, valor].
 */
export type Pair = [string, number];

export interface SourceStatus {
  label: string;
  status: 'ok' | 'stale';
  last: string | null;
  error?: string;
}

export interface Snapshot {
  schema: number;
  generatedAt: string;
  /** altura do bloco do Bitcoin no momento da coleta */
  blockHeight?: number | null;
  sources: Record<string, SourceStatus>;
  /** Ajuste log10(preço) = a + b·log10(dias desde a gênese); faixas por percentis dos resíduos */
  powerLaw: { a: number; b: number; resLow: number; resHigh: number; fittedFrom: string };
  /** Linhas diárias: [data, preço US$, MVRV, fluxo líquido p/ corretoras em BTC (entrada − saída)] */
  btc: { columns: string[]; rows: [string, number, number | null, number | null][] };
  lth: Pair[]; // custo médio dos holders de longo prazo (US$)
  sth: Pair[]; // custo médio dos holders de curto prazo (US$)
  oi: Pair[]; // open interest agregado de futuros (US$ bi)
  funding: Pair[]; // funding médio diário (bps por 8h)
  etf: Pair[]; // fluxo líquido diário dos ETFs spot dos EUA (BTC)
  buybacks: Pair[]; // recompras do Tesouro aceitas (US$ bi)
  /** Linhas semanais: [data, gli, fedNet, ecbUsd, bojUsd, m2, tga(US$ bi), nfci, hy, dxy, realYield, tbill] */
  macro: { columns: string[]; rows: (string | number | null)[][] };
}
