# Maré BTC

Feito por **Rocha**.

> O nome vem da ideia central do modelo: a liquidez global sobe e desce como uma maré e leva o Bitcoin junto, com cerca de 3 meses de atraso. Sem maré de liquidez, não há alta sustentável.

Dashboard web de um modelo para Bitcoin que cruza **liquidez global**, **valuation on-chain** e **estrutura de mercado**.

> Ferramenta de estudo. Não é recomendação de investimento.

O app mostra:

- score composto de 0 a 100, a fase atual (Acumulação, Transição, Markup ou Distribuição) e a postura operacional do modelo;
- gráficos interativos: preço com bandas do preço realizado, MVRV, GLI adiantado 91 dias, score histórico com as fases, fluxos de ETFs e de corretoras;
- painel com todas as métricas, notas e variação semanal;
- **texto de posicionamento gerado automaticamente**, com cenários (base, de alta e de baixa), o que invalida a leitura atual e o que fazer se ela for invalidada;
- a seção "Como ler o modelo".

---

## Rodar localmente

Requisito: Node.js 20 ou mais novo.

```bash
npm install
npm run update-data   # baixa os dados públicos e grava public/data/snapshot.json (opcional: já vem um snapshot)
npm run dev           # abre em http://localhost:5173
```

Outros comandos:

```bash
npm test         # testes do modelo (vitest)
npm run build    # build de produção em dist/
npm run preview  # serve o build localmente
```

## Deploy

O app é um site estático (React + Vite + TypeScript), sem servidor.

**Vercel:** importe o repositório em vercel.com. O `vercel.json` já define o build (`npm run build`) e a pasta de saída (`dist`).

**Netlify:** importe o repositório. O `netlify.toml` já está configurado.

**Render (Static Site):** build command `npm run build`, publish directory `dist`.

**GitHub Pages:** rode `npm run build` e publique `dist/`. O `base: './'` do Vite deixa os caminhos relativos, então funciona em subpastas.

### Dados sempre atualizados

- `.github/workflows/update-data.yml` roda `scripts/update-data.mjs` todo domingo à noite (22:17 de Brasília, início da semana) e faz commit do novo `snapshot.json`. Com o repositório ligado à Vercel ou à Netlify, cada commit gera um deploy novo. Para rodar na hora: aba **Actions → Atualizar dados → Run workflow**.
- O site mostra a data da coleta e a próxima atualização. O modelo é semanal: todos os números vêm do snapshot de domingo, sem atualização ao vivo no navegador.
- Se uma fonte falhar na coleta, o script mantém o dado anterior e o app mostra um aviso.

## Doações ("Me pague um café")

Os endereços ficam em `src/config/donations.ts` (Bitcoin, Lightning e Monero). Deixe um campo vazio para esconder aquela moeda. O QR code é gerado automaticamente a partir do endereço. A seção aparece na aba Sobre e tem um link no rodapé.

## Estrutura

```
scripts/update-data.mjs     coleta e alinha as séries brutas (Node, sem dependências)
public/data/snapshot.json   dados (exemplo real de 07/12/2026)
src/
  data/                     tipos do snapshot e carregamento (snapshot + ao vivo)
  model/
    config.ts               TODOS os pesos, limites e regras (ajuste aqui)
    series.ts               utilidades sem viés de olhar para o futuro (as-of, janelas, SMA, RSI)
    indicators.ts           tabela semanal de indicadores + detecção de range Wyckoff
    scoring.ts              notas por métrica, por bloco e total
    phases.ts               fases, regras de transição e histerese
    risk.ts                 postura operacional e regras de invalidação
    narrative.ts            gerador do texto de posicionamento
    index.ts                runModel(snapshot) -> saída completa
    __tests__/              testes
  components/               telas (Painel, Gráficos, Indicadores, Posicionamento, Como ler)
docs/MODELO.md              explicação detalhada do modelo
```

## Fontes de dados (todas gratuitas, sem chave)

| Fonte | Séries |
|---|---|
| CoinMetrics Community API | preço, MVRV (e daí o preço realizado), fluxos de entrada e saída das corretoras |
| BGeometrics (bitcoin-data.com) | custo LTH e STH, open interest, funding, fluxo dos ETFs spot |
| FRED | WALCL, WTREGEN (TGA), RRPONTSYD, ECBASSETSW, JPNASSETS, DEXUSEU, DEXJPUS, M2SL, NFCI, BAMLH0A0HYM2, DTWEXBGS, DFII10, DTB3 |
| Fiscal Data (Tesouro dos EUA) | operações de recompra de títulos (buybacks) |

O plano gratuito da BGeometrics tem limite baixo de requisições por hora. O script faz uma chamada por série, em sequência.

Veja [docs/MODELO.md](docs/MODELO.md) para a explicação completa do modelo e do gerador de texto.
