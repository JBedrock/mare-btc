/**
 * Painel de indicadores: todas as métricas do score, agrupadas por bloco,
 * com valor atual, nota 0–100 e variação da nota na semana.
 */
import type { ModelOutput } from '../model';
import { BLOCKS } from '../model/config';
import type { StructureState } from '../model/indicators';
import { fmtMetric, fmtNum, fmtSigned, toneOf } from '../lib/format';
import { t } from '../i18n';

const structLabel = (s: StructureState) =>
  ({
    rompimento: t('Rompimento do intervalo (SOS)', 'Range breakout (SOS)'),
    spring: t('Spring: perfurou o suporte e voltou', 'Spring: broke support and came back'),
    'abaixo-do-range': t('Abaixo do intervalo', 'Below the range'),
    'dentro-do-range': t('Dentro do intervalo', 'Inside the range'),
    indefinido: t('Sem intervalo definido', 'No defined range'),
  })[s];

export function Indicators({ m }: { m: ModelOutput }) {
  const cur = m.latest.score.metrics;
  const prev = m.previousWeek?.score.metrics ?? [];
  const r = m.latest.row;

  const valueText = (key: string, v: number | null, unit?: string) => {
    if (key === 'structure') return `${structLabel(r.structure)}${r.rangeLow ? ` (${fmtNum(r.rangeLow / 1000, 1)}k–${fmtNum((r.rangeHigh ?? 0) / 1000, 1)}k)` : ''}`;
    if (key === 'monthsSinceAth') return `${fmtNum(v, 1)} ${t('meses', 'months')}`;
    if (key === 'plPosition') return `${fmtNum((v ?? 0) * 100, 0)}% ${t('do corredor', 'of the corridor')}`;
    if (key === 'gliMom13' || key === 'gliDev26' || key === 'dxyChg13') return fmtSigned(v, 2, '%');
    return fmtMetric(v, unit);
  };

  return (
    <div className="stack">
      <div className="section">
        <h2>{t('Indicadores do modelo', 'Model indicators')}</h2>
        <p className="small muted">
          {t(
            'Cada métrica vira uma nota de 0 a 100 (100 = condição historicamente favorável para acumular). A nota do grupo é a média ponderada das métricas; a nota geral pondera os grupos.',
            'Each metric becomes a score from 0 to 100 (100 = a condition historically favorable for accumulating). The group score is the weighted average of its metrics; the overall score weights the groups.',
          )}
        </p>
      </div>
      {BLOCKS.map((b) => {
        const rows = cur.filter((x) => x.block === b.id);
        const bs = m.latest.score.blocks[b.id];
        return (
          <div className="section" key={b.id} id={`bloco-${b.id}`}>
            <div className="row-between">
              <h3>
                {b.label} <span className="muted small">· {t('peso', 'weight')} {Math.round(b.weight * 100)}%</span>
              </h3>
              <span className={`signal-score tone-${toneOf(bs)}`}>{bs == null ? '—' : Math.round(bs)}/100</span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('Métrica', 'Metric')}</th>
                    <th className="num">{t('Leitura atual', 'Current reading')}</th>
                    <th>{t('Nota', 'Score')}</th>
                    <th className="num">{t('Δ semana', 'Δ week')}</th>
                    <th className="num">{t('Peso', 'Weight')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x) => {
                    const p = prev.find((y) => y.key === x.key);
                    const d = x.score != null && p?.score != null ? x.score - p.score : null;
                    return (
                      <tr key={x.key} title={x.help}>
                        <td>
                          {x.label}
                          <div className="xsmall muted help">{x.help}</div>
                        </td>
                        <td className="num">{valueText(x.key, x.value, x.unit)}</td>
                        <td className="score-cell">
                          <div className="bar small-bar">
                            <i style={{ width: `${x.score ?? 0}%`, background: `var(--${toneOf(x.score)})` }} />
                          </div>
                          <span className={`tone-${toneOf(x.score)}`}>{x.score == null ? t('sem dado', 'no data') : Math.round(x.score)}</span>
                        </td>
                        <td className={`num ${d == null || Math.abs(d) < 0.5 ? 'muted' : d > 0 ? 'tone-good' : 'tone-bad'}`}>{d == null ? '—' : fmtSigned(d, 0)}</td>
                        <td className="num muted">{Math.round(x.weight * 100)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
