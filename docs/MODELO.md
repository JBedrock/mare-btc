# Como o Maré BTC funciona

## Princípio

O Maré BTC combina liquidez macro (GLI com cerca de 90 dias de atraso), dados on-chain e estrutura de mercado no estilo Wyckoff, com a estrutura sempre subordinada ao regime de liquidez. A regra central: **sem expansão de liquidez não há alta sustentável**.

Além desse núcleo, o modelo inclui:

1. **Liquidez fiscal:** variação da conta do Tesouro no Fed (TGA) e recompras de títulos (buybacks/OTR).
2. **Fluxos de ETFs spot** e saldo das corretoras como medida de demanda.
3. **Competição por capital:** juro real de 10 anos, T-bill de 3 meses e dólar.
4. **Bloco de ciclo:** tempo desde a máxima histórica e tamanho da queda.
5. **Fases com regras explícitas e histerese**, com o filtro de liquidez embutido.
6. **Regras objetivas de invalidação** e um plano do que fazer quando elas são ativadas.
7. **Texto de posicionamento** gerado a partir dos dados.

## 1. Dados e alinhamento

`scripts/update-data.mjs` baixa as séries brutas. O modelo roda no navegador (`src/model`) sobre uma grade semanal (fechamento de domingo, mais a última data disponível). Cada valor numa data usa só observações até aquela data (funções "as of" em `series.ts`), então o score histórico não usa dados do futuro.

Exceção conhecida: o ajuste da Power Law é feito uma vez com todo o histórico, o que adiciona um pequeno viés ao corredor nos anos antigos.

**GLI proxy (US$ tri)** = balanço do Fed − TGA − reverse repo + balanço do BCE (em US$) + balanço do BoJ (em US$) + M2 dos EUA.

## 2. Score composto (0–100)

Cada métrica vira uma nota por interpolação linear entre dois limites (`x100` recebe 100 e `x0` recebe 0), com corte em 0 e 100. Nota alta significa condição historicamente favorável para acumular. Métricas sem dado são ignoradas e os pesos são renormalizados.

| Bloco | Peso | Métricas (peso no bloco) |
|---|---|---|
| Liquidez global | 30% | GLI var. 13 sem. (30), GLI vs média 26 sem. (15), NFCI (15), NFCI var. 13 sem. (10), spread HY var. 13 sem. (10), TGA var. 13 sem. (12), recompras 13 sem. (8) |
| Competição por capital | 10% | juro real 10a var. 13 sem. (40), T-bill 3m (25), dólar var. 13 sem. (35) |
| Valuation on-chain | 25% | MVRV (35), preço/custo LTH (25), preço/custo STH (15), posição no corredor Power Law (25) |
| Fluxos e demanda | 15% | ETFs 30 dias (40), corretoras 30 dias (35), funding 30 dias (25) |
| Estrutura de mercado | 10% | range Wyckoff (40), RSI semanal (30), preço/média 200 semanas (30) |
| Ciclo | 10% | meses desde a máxima (50), queda desde a máxima (50) |

Os limites estão em `src/model/config.ts`.

**Offset de 91 dias:** a variação do GLI nas últimas 13 semanas é tratada como o impulso que deve chegar ao preço no próximo trimestre. O gráfico "GLI +91 dias" mostra essa projeção à direita de "hoje".

**Estrutura (Wyckoff simplificado):** o range é definido pelas mínimas e máximas de fechamento semanal numa janela de 39 semanas que termina 6 semanas atrás. As 6 semanas recentes classificam o estado:

- rompimento (SOS): nota 80;
- spring, ou seja, perfuração de pelo menos 2% do suporte seguida de volta ao range: nota 90;
- dentro do range: de 75 na base a 45 no topo;
- abaixo do range: nota 45.

## 3. Fases e transições

Regras avaliadas a cada fechamento semanal, nesta ordem:

1. **Distribuição:** MVRV ≥ 2,6, ou valuation < 25 com liquidez < 45.
2. **Acumulação:** MVRV < 1,3, ou preço abaixo do custo STH com valuation ≥ 60 e preço/custo LTH < 1,5.
3. **Markup:** preço acima do custo STH e da média de 200 dias, média de 200 dias subindo **e bloco de liquidez ≥ 50**.
4. **Transição:** todo o resto.

**Histerese:** a fase só muda depois de 2 semanas seguidas com a nova condição. Extremos de MVRV (≥ 3 ou ≤ 1) mudam a fase na hora.

**Filtro pós-topo:** depois de um topo (uma Distribuição ou uma queda de mais de 30% desde a máxima histórica), um novo Markup só é aceito se o preço estiver a menos de 10% da máxima ou se o mercado tiver passado pelo menos 26 semanas em Acumulação. Sem isso, a alta é tratada como repique (Transição). No teste histórico, essa regra reduziu os períodos de Markup que falharam (preço menor 6 meses depois) de 5 para 2.

**Filtro de liquidez:** sem liquidez ≥ 50, o máximo é Transição, mesmo com o preço em tendência. A Transição também é rotulada pela fase anterior ("saindo da acumulação" ou "pós-topo").

## 4. Postura e gestão de risco

A postura é expressa em relação ao plano do próprio investidor e nunca usa alavancagem.

| Fase | Condição | Ritmo de compra | Caixa |
|---|---|---|---|
| Acumulação | liquidez < 40 | 1× | 40–50% |
| Acumulação | liquidez 40–55 | 1,25× | 30–40% |
| Acumulação | liquidez ≥ 55 | 1,5× | 15–25% |
| Transição | saindo da acumulação | 0,75× | 30–45% |
| Transição | pós-topo | 0,25× | 50–70% |
| Markup | — | 0,5× (só em recuos) | 20–35% |
| Distribuição | — | pausado + realização escalonada | 50–80% |

**Regras de invalidação** (verificadas no fechamento semanal, com status "ativada", "perto de ativar" ou "distante"):

- Acumulação e Transição:
  - fechamento abaixo do piso estrutural (85% do menor entre preço realizado e custo LTH);
  - contração forte de liquidez (GLI −3% em 13 semanas com NFCI > 0);
  - distribuição ativa (ETFs −50 mil BTC e corretoras +40 mil BTC em 30 dias).
- Markup:
  - 2 fechamentos abaixo do custo STH com liquidez < 45;
  - liquidez < 40;
  - MVRV ≥ 2,6.
- Distribuição: MVRV volta abaixo de 2 com liquidez > 55.

## 5. Como o texto de posicionamento é gerado

`src/model/narrative.ts` monta o texto por regras. Não há números fixos no texto: todo valor citado vem da saída do modelo.

1. **Contexto:** MVRV e sua faixa histórica, direção do GLI e até quando o atraso de 91 dias o faz pesar no preço, notas dos blocos e fluxos de 30 dias.
2. **O que pode acontecer:** três cenários por fase (base, de alta e de baixa). Os níveis citados são escolhidos automaticamente.
   - Os níveis on-chain (preço realizado, custo LTH/STH, média de 200 semanas, piso Power Law, range) são separados em suportes (abaixo do preço) e resistências (acima). O cenário base usa o suporte e a resistência mais próximos.
   - Na Acumulação, se a liquidez estiver ≥ 55, o cenário de saída passa a ser o base.
   - Os cenários são qualitativos. O modelo não atribui probabilidades numéricas, para não sugerir uma precisão que não tem.
3. **O que invalida:** as regras de invalidação da fase, com status e distância atual.
4. **O que fazer se for invalidada:** um plano para cada regra (reduzir ritmo, preservar caixa, condição objetiva de retomada) e uma regra geral: a fase é recalculada na semana seguinte e a postura acompanha.
5. **O que acompanhar:** os 3–4 gatilhos mais próximos.
6. **Aviso:** o texto não é recomendação de investimento.

O botão "Copiar texto" exporta tudo em Markdown.

## 6. Teste histórico (2015–2026)

`src/model/backtest.ts` recalcula o modelo semana a semana e compara o que ele dizia com o que o BTC fez depois. Os resultados aparecem na aba "12 anos" do app e são recalculados a cada atualização dos dados. Na leitura de 07/12/2026:

| Nota | Retorno mediano em 12 meses | Vezes em que subiu em 12 meses |
|---|---|---|
| 30–45 | −7% | 47% |
| 45–60 | +61% | 70% |
| 60–75 | +144% | 97% |
| 75–100 | +156% | 100% |

- **Por fase:** Acumulação teve retorno mediano de +90% em 12 meses (95% das vezes positivo). Distribuição teve −11%.
- **Simulação** com o mesmo aporte semanal, caixa rendendo T-bill e sem custos:
  - compra fixa de BTC: multiplicou o dinheiro por 26,7, com queda máxima de −83%;
  - postura do modelo: multiplicou por 15,0, com queda máxima de −55%;
  - fatia fixa de 59% em BTC (a média do modelo): multiplicou por 8,9.

  O modelo rende menos que estar 100% em BTC porque mantém caixa, mas o timing rende mais do que uma fatia fixa equivalente.
- **Cuidado:** o teste é dentro da amostra (os limites foram escolhidos olhando esse período), cobre só três ciclos completos, e as janelas semanais se sobrepõem.

### Teste fora da amostra (calibrado até 2020, testado em 2021–2026)

`src/model/validation.ts` recalibra o modelo usando só dados até 31/12/2020:
- limites de cada indicador nos percentis 10% e 90% de 2014–2020;
- pesos dos blocos proporcionais à correlação de Spearman com o retorno de 12 meses, só com resultados conhecidos até 2020;
- limites de MVRV das fases por percentis;
- Power Law reajustado com preços até 2020.

Ficam de fora os indicadores sem histórico antes de 2021 e o filtro pós-topo. Depois, o modelo calibrado roda em 2021–2026. Na leitura de 07/12/2026:

- **Correlação** entre a nota e o retorno dos 12 meses seguintes: 0,51 no treino e 0,23 no teste. O modelo atual chega a 0,20 nesse mesmo período.
- **Faixas de nota:** nota 60–75 teve retorno mediano de +80% em 12 meses (79% positivo), contra +12% de todas as semanas e −7% na faixa 30–45.
- **Fases:** Acumulação teve +77% em 12 meses (89% positivo). Markup sem o filtro pós-topo teve −59% (só 10 semanas, em repiques de 2021).
- **Simulação** de jan/2021 até hoje:
  - postura do modelo: 1,23× o dinheiro, com queda máxima de −28%;
  - compra fixa de BTC: 1,10×, com −58%;
  - fatia fixa de 49% em BTC: 1,20×, com −25%.
- **Conclusão:** o núcleo do modelo (valuation e liquidez) se sustenta fora da amostra, mas o sinal é mais fraco e o ganho de timing foi pequeno. Limites fixos sofrem com mudança de regime: o T-bill calibrado num mundo de juro zero ficou travado com os juros de 2022 em diante.

## 7. Limitações conhecidas

- O GLI é um proxy: não inclui o banco central da China nem o M2 de outros países, que fazem parte da GLI proprietária da CrossBorder Capital.
- O custo LTH/STH e os fluxos de ETF vêm de um agregador gratuito (BGeometrics) com histórico curto (LTH/STH desde dez/2022 no plano grátis). Antes disso, o bloco de valuation usa só MVRV e Power Law.
- Os limites das notas são escolhas do modelo, calibradas olhando os ciclos de 2015–2025. Há risco de sobreajuste.
- A detecção de range é uma simplificação de Wyckoff: identifica spring e rompimento, mas não rotula todos os eventos (PS, SC, AR, ST, LPS).

## 8. Sugestões de melhorias futuras

1. **GLI mais completo:** somar PBoC e M2 de China, zona do euro e Japão; testar a defasagem ótima por janela móvel em vez de fixar 91 dias.
2. **Calibração móvel:** recalcular limites e pesos periodicamente com uma janela que anda no tempo (walk-forward), para lidar com mudanças de regime como a alta dos juros em 2022; análise de sensibilidade dos pesos.
3. **Calibração por percentis móveis** em vez de limites fixos, para o modelo se adaptar a ciclos com quedas menores.
4. **Fontes pagas opcionais** (Glassnode, CryptoQuant) via backend com chave: demanda aparente spot, cohorts de LTH e realized cap por idade.
5. **Rotulagem Wyckoff completa** (PS, SC, AR, ST, spring, LPS, SOS) com volume.
6. **Alertas** por e-mail ou Telegram quando a fase mudar ou uma regra de invalidação ficar "perto de ativar".
7. **Simulador de plano:** o usuário informa aporte e capital, e o app converte a postura em valores concretos.
8. **Histórico de leituras:** guardar o texto de cada semana para auditar o que o modelo disse e o que aconteceu.
