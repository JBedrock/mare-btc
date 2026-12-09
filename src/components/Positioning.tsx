/**
 * Bloco de texto de posicionamento, gerado dinamicamente pelo modelo (src/model/narrative.ts).
 */
import type { ModelOutput } from '../model';
import { fmtDate } from '../lib/format';
import { t } from '../i18n';

const kinds = (): Record<string, { label: string; cls: string }> => ({
  base: { label: t('Cenário base', 'Base case'), cls: 'tone-neutral' },
  alta: { label: t('Alternativo de alta', 'Upside alternative'), cls: 'tone-good' },
  baixa: { label: t('Alternativo de baixa', 'Downside alternative'), cls: 'tone-bad' },
});
const statuses = (): Record<string, { label: string; cls: string }> => ({
  ativada: { label: t('ativada', 'triggered'), cls: 'tone-bad' },
  proxima: { label: t('perto de ativar', 'close to triggering'), cls: 'tone-warn' },
  distante: { label: t('distante', 'far'), cls: 'tone-good' },
});

export function Positioning({ m, compact = false }: { m: ModelOutput; compact?: boolean }) {
  const n = m.narrative;
  const KIND = kinds();
  const STATUS = statuses();

  return (
    <article className="positioning section" id="posicionamento">
      <div className="row-between wrap">
        <div>
          <div className="kicker">{t('O que o modelo faria', 'What the model would do')} · {t('dados até', 'data to')} {fmtDate(m.asOf)}</div>
          <h2 className="headline">{n.headline}</h2>
        </div>
      </div>
      <p className="lead">{n.summary}</p>

      <section>
        <h3>{t('O que os dados mostram hoje', 'What the data shows today')}</h3>
        <ul className="bullets">
          {n.context.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      <section>
        <h3>{t('O que pode acontecer', 'What may happen')}</h3>
        <div className="scenarios">
          {n.scenarios.map((s) => (
            <div key={s.kind}>
              <div className={`scenario-kind ${KIND[s.kind].cls}`}>{KIND[s.kind].label}</div>
              <div className="scenario-title">{s.title}</div>
              <p className="small">{s.body}</p>
              <p className="small meaning">{s.meaning}</p>
              <div className="xsmall muted">{t('Sinais de que este cenário está acontecendo', 'Signs this scenario is playing out')}: {s.signals.join('; ')}.</div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3>{t('O que invalida a leitura atual', 'What invalidates the current reading')}</h3>
        <p className="small">{n.invalidationIntro}</p>
        <ul className="rules">
          {n.invalidations.map((i) => (
            <li key={i.id}>
              <span className={`tag ${STATUS[i.status].cls}`}>{STATUS[i.status].label}</span>
              <div>
                <div>{i.text}</div>
                <div className="xsmall muted">{i.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {!compact && (
        <section>
          <h3>{t('O que o modelo faria se a leitura for invalidada', 'What the model would do if the reading is invalidated')}</h3>
          <div className="playbook">
            {n.ifInvalidated.map((b) => (
              <div key={b.title}>
                <div className="strong">{b.title}</div>
                <ul className="bullets small">
                  {b.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {!compact && (
        <section>
          <h3>{t('O que acompanhar nas próximas semanas', 'What to watch over the coming weeks')}</h3>
          <ul className="bullets small">
            {n.watchlist.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      <p className="disclaimer">{n.disclaimer}</p>
    </article>
  );
}
