/** Formatação de números e datas no idioma atual (pt-BR ou en-US) */
import { isEn, locale } from '../i18n';

const nf = (d: number) => new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });

export const fmtNum = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '—' : nf(d).format(v));
export const fmtUsd = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? '—' : isEn() ? `$${nf(0).format(v)}` : `US$ ${nf(0).format(v)}`;
export const fmtUsdShort = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return '—';
  if (Math.abs(v) >= 1e6) return isEn() ? `${nf(2).format(v / 1e6)}M` : `${nf(2).format(v / 1e6)} mi`;
  if (Math.abs(v) >= 1e3) return isEn() ? `${nf(v >= 1e5 ? 0 : 1).format(v / 1e3)}k` : `${nf(v >= 1e5 ? 0 : 1).format(v / 1e3)} mil`;
  return nf(0).format(v);
};
/** Rótulo curto para eixos: 80k, 1,2M */
export const fmtAxisUsd = (v: number) =>
  Math.abs(v) >= 1e6 ? `${nf(1).format(v / 1e6)}M` : Math.abs(v) >= 1e3 ? `${nf(0).format(v / 1e3)}k` : nf(0).format(v);
export const fmtSigned = (v: number | null | undefined, d = 1, suffix = '') =>
  v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${nf(d).format(v)}${suffix}`;

const MES_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortMonths = () => (isEn() ? MES_EN : MES_PT);

export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return isEn() ? `${MES_EN[m - 1]} ${d}, ${y}` : `${String(d).padStart(2, '0')} ${MES_PT[m - 1]} ${y}`;
};
export const fmtMonth = (t: number) => {
  const dt = new Date(t);
  return `${shortMonths()[dt.getUTCMonth()]} ${String(dt.getUTCFullYear()).slice(2)}`;
};
/** mês/ano curto: "dez/2026" ou "Dec 2026" */
export const fmtMonthYear = (iso: string) => {
  const m = Number(iso.slice(5, 7)) - 1;
  return isEn() ? `${MES_EN[m]} ${iso.slice(0, 4)}` : `${MES_PT[m]}/${iso.slice(0, 4)}`;
};

/** Formata o valor de uma métrica conforme a unidade */
export function fmtMetric(v: number | null, unit?: string): string {
  if (v == null || !Number.isFinite(v)) return '—';
  switch (unit) {
    case '%':
      return fmtSigned(v, 1, '%');
    case 'p.p.':
      return fmtSigned(v, 2, isEn() ? ' pp' : ' p.p.');
    case 'US$ bi':
      return isEn() ? `${fmtSigned(v, 0)}B` : `${fmtSigned(v, 0)} bi`;
    case 'BTC':
      return `${fmtSigned(v, 0)} BTC`;
    case 'x':
      return `${fmtNum(v, 2)}×`;
    case 'bps':
      return `${fmtNum(v, 2)} bps`;
    default:
      return fmtNum(v, 2);
  }
}

export const toneOf = (score: number | null | undefined) =>
  score == null ? 'neutral' : score >= 60 ? 'good' : score >= 45 ? 'neutral' : score >= 30 ? 'warn' : 'bad';
