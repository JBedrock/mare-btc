/**
 * Maré BTC — leitura semanal do ciclo do BTC (liquidez + on-chain + estrutura).
 * O modelo é recalculado uma vez por semana, no domingo à noite (horário de Brasília).
 */
import { useEffect, useMemo, useState } from 'react';
import { FlowsChart, LiquidityChart, MvrvChart, PriceChart, ScoreChart } from './components/Charts';
import { About } from './components/About';
import { HowToRead } from './components/HowToRead';
import { History } from './components/History';
import { Limits } from './components/Limits';
import { Indicators } from './components/Indicators';
import { Overview } from './components/Overview';
import { Positioning } from './components/Positioning';
import { Strategies } from './components/Strategies';
import { loadSnapshot } from './data/load';
import type { Snapshot } from './data/types';
import { initialLang, saveLang, setLang, t, type Lang } from './i18n';
import { fmtDate, fmtNum } from './lib/format';
import { runModel } from './model';
import { LOGO_EN, LOGO_PT } from './brand/logo';

const TAB_IDS = ['sobre', 'painel', 'graficos', 'indicadores', 'posicionamento', 'historico', 'estrategias', 'como-ler', 'limites'] as const;
type TabId = (typeof TAB_IDS)[number];
const tabLabel = (id: TabId) =>
  ({
    painel: t('Painel', 'Overview'),
    graficos: t('Gráficos', 'Charts'),
    indicadores: t('Indicadores', 'Indicators'),
    posicionamento: t('O que o modelo faria', 'What the model would do'),
    historico: t('12 anos', '12 years'),
    estrategias: t('Estratégias', 'Strategies'),
    'como-ler': t('Como ler', 'How to read'),
    limites: t('Limites', 'Limits'),
    sobre: t('Sobre', 'About'),
  })[id];

function tabFromHash(): TabId {
  const h = window.location.hash.replace('#', '');
  return (TAB_IDS as readonly string[]).includes(h) ? (h as TabId) : 'painel';
}

/** Próximo domingo depois da coleta (a atualização roda domingo à noite, horário de Brasília) */
function nextSunday(iso: string) {
  const d = new Date(iso);
  const add = (7 - d.getUTCDay()) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

export default function App() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>(tabFromHash);
  const [lang, setLangState] = useState<Lang>(() => {
    const l = initialLang();
    setLang(l);
    return l;
  });

  // tema: escuro por padrão (padrão das ferramentas da comunidade Bitcoin), claro como opção
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('mare-btc-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0b0b' : '#ffffff');
    try {
      localStorage.setItem('mare-btc-theme', theme);
    } catch {
      /* sem armazenamento */
    }
  }, [theme]);

  const changeLang = (l: Lang) => {
    setLang(l);
    saveLang(l);
    setLangState(l);
  };

  useEffect(() => {
    const on = () => setTab(tabFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  // ao abrir sem endereço de aba, mostra direto o quadro da leitura e da nota
  useEffect(() => {
    if (!snap || window.location.hash) return;
    requestAnimationFrame(() => document.getElementById('resumo')?.scrollIntoView({ block: 'start' }));
  }, [snap]);

  useEffect(() => {
    loadSnapshot()
      .then(setSnap)
      .catch((e) => setError((e as Error).message));
  }, []);

  const model = useMemo(() => {
    if (!snap) return null;
    setLang(lang);
    try {
      return runModel(snap);
    } catch (e) {
      console.error(e);
      return null;
    }
  }, [snap, lang]);

  useEffect(() => {
    document.title = t('Maré BTC — leitura semanal do ciclo do Bitcoin', 'Tide BTC — a weekly reading of the Bitcoin cycle');
  }, [lang]);

  const staleSources = snap ? Object.values(snap.sources).filter((s) => s.status !== 'ok') : [];
  const collected = snap ? fmtDate(snap.generatedAt.slice(0, 10)) : '';
  const next = snap ? fmtDate(nextSunday(snap.generatedAt)) : '';

  return (
    <div className="app" key={lang}>
      <header className="masthead">
        <div className="mast-top">
          <h1 className="wordmark" aria-label={t('Maré BTC', 'Tide BTC')}>
            {/* SVG gerado localmente a partir do logo (sem conteúdo de usuário) */}
            <span className="logo" dangerouslySetInnerHTML={{ __html: lang === 'en' ? LOGO_EN : LOGO_PT }} />
          </h1>
          <div className="mast-controls">
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? t('Usar tema claro', 'Use light theme') : t('Usar tema escuro', 'Use dark theme')}
          >
            {theme === 'dark' ? t('Claro', 'Light') : t('Escuro', 'Dark')}
          </button>
          <div className="lang" role="group" aria-label={t('Idioma', 'Language')}>
            <button className={lang === 'pt' ? 'on' : ''} aria-pressed={lang === 'pt'} onClick={() => changeLang('pt')}>
              PT
            </button>
            <button className={lang === 'en' ? 'on' : ''} aria-pressed={lang === 'en'} onClick={() => changeLang('en')}>
              EN
            </button>
          </div>
          </div>
        </div>
        <p className="mast-sub">
          {t(
            'Leitura semanal do ciclo do Bitcoin a partir da liquidez global, dos dados da rede e do gráfico.',
            'A weekly reading of the Bitcoin cycle, built from global liquidity, network data and the price chart.',
          )}
        </p>
        <p className="mast-meta">
          {snap ? (
            <>
              <strong>
                {t(`Coleta de ${collected}`, `Data collected ${collected}`)}
                {snap.blockHeight ? t(` · bloco ${fmtNum(snap.blockHeight, 0)}`, ` · block ${fmtNum(snap.blockHeight, 0)}`) : ''}.
              </strong>{' '}
              {t(
                `O modelo se atualiza todo domingo à noite, no início da semana. Próxima atualização: domingo, ${next}.`,
                `The model updates every Sunday night, at the start of the week. Next update: Sunday, ${next}.`,
              )}
            </>
          ) : (
            t('Carregando…', 'Loading…')
          )}
        </p>
      </header>

      <nav className="tabs" aria-label={t('Seções', 'Sections')}>
        {TAB_IDS.map((id) => (
          <a key={id} href={`#${id}`} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined}>
            {tabLabel(id)}
          </a>
        ))}
      </nav>

      <main className="content">
        {!model && error && (
          <div className="card">
            <h2>{t('Não foi possível carregar os dados', 'Could not load the data')}</h2>
            <p className="small">
              {error}. {t('Verifique se o arquivo', 'Check that the file')} <code>public/data/snapshot.json</code> {t('existe (rode', 'exists (run')}{' '}
              <code>npm run update-data</code>).
            </p>
          </div>
        )}
        {!model && !error && <div className="skeleton">{t('Carregando o modelo…', 'Loading the model…')}</div>}

        {model && (
          <>
            {staleSources.length > 0 && (
              <div className="banner">
                {t(
                  `${staleSources.length} fonte(s) não atualizaram na última coleta e usam o dado anterior: `,
                  `${staleSources.length} source(s) did not update in the last collection and use the previous data: `,
                )}
                {staleSources.map((s) => s.label).join('; ')}.
              </div>
            )}
            {tab === 'painel' && (
              <div className="stack">
                <Overview m={model} />
                <Positioning m={model} compact />
                <div>
                  <a className="btn" href="#posicionamento">
                    {t('Ler o texto completo, com o que o modelo faria se a leitura for invalidada', 'Read the full text, including what the model would do if the reading is invalidated')}
                  </a>
                </div>
                <PriceChart m={model} />
              </div>
            )}
            {tab === 'graficos' && (
              <div className="stack">
                <PriceChart m={model} />
                <MvrvChart m={model} />
                <LiquidityChart m={model} />
                <ScoreChart m={model} />
                <FlowsChart m={model} />
              </div>
            )}
            {tab === 'indicadores' && <Indicators m={model} />}
            {tab === 'posicionamento' && <Positioning m={model} />}
            {tab === 'historico' && snap && <History m={model} snap={snap} />}
            {tab === 'estrategias' && snap && <Strategies m={model} snap={snap} />}
            {tab === 'como-ler' && <HowToRead />}
            {tab === 'limites' && snap && <Limits m={model} snap={snap} />}
            {tab === 'sobre' && <About />}
          </>
        )}
      </main>

      <footer className="footer">
        <p>
          {t(
            'Dados: CoinMetrics Community, BGeometrics, FRED (Fed de St. Louis) e Fiscal Data (Tesouro dos EUA).',
            'Data: CoinMetrics Community, BGeometrics, FRED (St. Louis Fed) and Fiscal Data (US Treasury).',
          )}
          {snap && <> {t(`Coleta de ${collected}; atualização todo domingo à noite.`, `Collected ${collected}; updated every Sunday night.`)}</>}
        </p>
        <p>
          {t('Feito por', 'Made by')} <strong>@Rocha1839</strong> · <a href="#sobre">{t('Sobre o Maré BTC', 'About Tide BTC')}</a> ·{' '}
          <a href="#sobre" onClick={() => setTimeout(() => document.getElementById('apoie')?.scrollIntoView(), 50)}>
            {t('Me pague um café', 'Buy me a coffee')}
          </a>
          .{' '}
          {t(
            'Ferramenta de estudo. Mostra o que as regras do modelo fariam; não é recomendação de investimento.',
            'A study tool. It shows what the model’s rules would do; it is not investment advice.',
          )}
        </p>
      </footer>
    </div>
  );
}
