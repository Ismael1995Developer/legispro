# Layout, UX e tela de plano (A5.7)

Padrões do painel e da tela **Upgrade e serviços extras**. As regras comerciais são as
de `LIMITES-PLANOS-COTAS.md` (A5.6); esta entrega não as altera.

## Causa compartilhada corrigida

`globals.css` tinha `header:not([data-panel-header])` com `position: sticky`, `z-index: 50`,
fundo branco e `min-height: 80px`, tudo `!important`. Era do site institucional, hoje em
outro repositório. No painel ele atingia todo `<header>` usado como bloco de título
(Upgrade e extras, Configurações, Marketplace, Suporte, Integrações...), que ficava com
caixa branca por cima de modais e do cabeçalho.

- A regra foi removida. `globals.contract.test.ts` impede voltar: nenhum seletor global
  em tag `header` solta.
- Regra de ouro: **não estilizar tags semânticas (`header`, `nav`, `footer`) no CSS
  global**; use classe. O cabeçalho do painel é o `[data-panel-header]` do `PanelShell`.

## Hotfix de layout estrutural

O cabeçalho sobreposto (Financeiro, Configurações, Marketplace, Suporte...) é a regra
`header:not([data-panel-header])` acima: com ela, o `<header>` de título da página fica
`sticky` com `z-index: 50` e, ao rolar, pinta por cima do cabeçalho do painel (`z-30`).
Reproduzido injetando a regra no build atual; sem ela, nada se sobrepõe. Uma instalação
que ainda mostre o defeito está numa versão anterior à A5.7. O hotfix não repete essa
correção; ele remove as outras regras globais do mesmo tipo e fixa os padrões abaixo.

### Regras globais removidas de `globals.css`

| Regra legada                                                           | Efeito no painel                                                                        |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `p, span, div, a, label, button { font-weight: 400 !important }`       | apagava o peso pedido pela classe                                                       |
| `.font-semibold { 500 !important }`, `.font-bold { 600 !important }`   | o Lato não tem 500: todo `font-semibold` saía Regular                                   |
| `h1…h6 { font-weight: 600 !important }`                                | título não aceitava outro peso (a família Nunito continua)                              |
| `.flex.flex-col { height/min-height: auto !important }`                | anulava `h-full`/`min-h-*` em toda coluna flex; o Kanban precisava de gambiarra         |
| `.min-h-screen { min-height: auto }`                                   | pop-up de lembrete e página 404 não centralizavam                                       |
| `footer, footer * { color: #f9fafb !important }` e afins               | qualquer `<footer>` sairia branco sobre branco                                          |
| `.font-medium.text-xs`, `.text-xs.font-semibold` com cor `!important`  | texto escuro sobre azul-marinho (dia de hoje na Agenda, filtro ativo), contraste 1,05:1 |
| `.inline-flex.items-center.px-1.5.py-0.5` com fundo e cor `!important` | trocava a cor de selos                                                                  |

`globals.contract.test.ts` e `globals.frontend-quality.test.ts` impedem a volta: nada de
regra em tag semântica, de `font-weight !important` em tag ou utilitário de peso, de regra
que anule altura de coluna flex ou de override de `min-h-screen`/`h-full`.

**Ficou de propósito:** `p { margin-bottom: 1em }` e `h1…h6 { margin-bottom: .5em }`.
As telas foram desenhadas com essa margem; tirar mudaria o espaçamento de tudo sem
corrigir defeito medido (só 2 desalinhamentos em Usuários). Está no backlog.

### Camadas (z-index)

| Camada                | Valor             | Quem                                                                            |
| --------------------- | ----------------- | ------------------------------------------------------------------------------- |
| Conteúdo sticky       | `z-10`            | `thead` sticky, elementos da página                                             |
| Popover do conteúdo   | `z-20`            | `HelpHint`, calendário do `BrDateInput`, listas de busca                        |
| Cabeçalho do painel   | `z-30`            | `[data-panel-header]` (sticky). Menus dele usam `z-50` _dentro_ do cabeçalho    |
| Fundo do menu móvel   | `z-40`            | `PanelShell`; pedido de permissões do navegador                                 |
| Menu lateral e modais | `z-50`            | `#panel-sidebar`, gavetas e diálogos `fixed inset-0`, menus flutuantes (portal) |
| Avisos e confirmação  | `z-[55]`–`z-[60]` | anúncios, `ConfirmDialog`, pop-up de lembrete (abrem sobre outro modal)         |

Conteúdo de página (`absolute`/`sticky`) nunca usa `z-30` ou mais: empata ou passa o
cabeçalho e pinta por cima dele ao rolar. Sobreposição de tela inteira com z próprio usa
mais que `z-30`. `layout-camadas.contract.test.ts` confere as duas regras e a ordem do
`PanelShell`.

### Um modal por vez

Pedido que pode esperar não abre por baixo de outro modal. `hasOtherOpenModal`
(`panel-shell-behavior.ts`) diz se há outro `aria-modal="true"` aberto; o pedido de
permissões do navegador espera a configuração inicial do escritório fechar.

### Componentes reutilizados

- Seletor de período (`PeriodFilter`, `DashboardPeriodFilter`): `SegmentedControl` de
  `components/ui`, em grade abaixo de `sm`. Antes era `flex overflow-hidden` e cortava
  "Personalizado" em 320 px.
- Área densa de toque (calendário da Agenda, cabeçalho, menu lateral): `data-compact-touch`
  desliga o mínimo global de 44 px por botão no celular, que fazia 7 colunas passarem de
  320 px.
- Linha de etapas ou chips: `flex-wrap`. O `overflow-x-clip` do shell esconde, sem
  rolagem, o que passar da largura (o assistente de atendimento exigia 490 px).

## Padrões de layout

- Página do painel: bloco de título (`<div>` com seta de voltar + `h1`), seções em cartões
  `rounded-xl border border-gray-200 bg-white p-4/5`, grades `grid gap-4` que empilham em
  320 px e abrem em `sm`/`md`/`xl`.
- Tabela: sempre dentro de `overflow-x-auto` com `min-w-*`; nunca `overflow-hidden`, que
  corta colunas no celular sem rolagem.
- Barra de ações no topo: `flex-col gap-3 sm:flex-row`, botão com `whitespace-nowrap` e
  `shrink-0`.
- Botão só com ícone: `aria-label` com o nome do item (`title` não basta).
- Estado nunca só por cor: texto ("Perto do limite", "Ativo", "Começa na renovação").
- Texto mínimo `text-xs` (12 px); não usar `text-[10px]`.

## Componentes (`src/components/plano/`)

| Componente                                 | Uso                                                                                                  |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `PlanLimitIndicator`                       | Barra de consumo × limite com medidor acessível e rótulo de estado                                   |
| `ResourceUsageCard`                        | Cartão de um recurso: nome, consumo, folga ou excesso, ajuda                                         |
| `PlanComparisonCard`                       | Plano na comparação; marca o atual; só plano acima tem botão                                         |
| `UpgradeDialog`                            | Confirmação antes do checkout: item, valor, periodicidade, aviso de que nada vale antes do pagamento |
| `LimitReachedNotice`                       | Aviso no fluxo da página quando o servidor recusa por cota; administrador vê o link de upgrade       |
| `HelpHint` (já existia, `components/guia`) | Guia Inteligente: `plano.limites`, `plano.extras`, `plano.upgrade`                                   |

Copiar o número do processo usa o `ProcessNumberCopy` que já existia em
`components/painel/identificacao` (PR #103). Não há segunda versão dele.

Onde são usados: `UpgradeExtrasPagina` (indicadores, cartões, comparação, diálogo, ajuda),
`UserManager` e `ProcessoForm` (aviso de limite), `ProcessosList` e `ProcessoDetail`
(copiar número).

A apresentação de limite fica em `lib/modules/limits-view.ts` (puro e testado): nível
(`ok` < 80% `warn` < `full` < `over`), texto da unidade, bytes e folga.

## Regras da tela de upgrade

- Preço, periodicidade, planos, extras e serviços vêm da LeadForge; o consumo vem do banco
  do escritório (`tenantLimitStatus`). Nenhum preço ou limite fixo no LegisPro.
- Contratar é **botão + confirmação + checkout** (nada de interruptor). O diálogo diz que o
  item só vale após a confirmação do pagamento.
- Situação do extra: `Ativo` e `Sai na renovação` valem hoje; `Começa na renovação` e
  `à venda` não. Antes, extra agendado aparecia como "Liberado".
- **Unidade coerente:** se o resumo de um extra fala de outro recurso que o nome (ex.:
  "Processos adicionais" com "+50 Usuários"), o resumo é descartado e a tela diz que o
  conteúdo aparece no checkout (`reconcileSummary`). A correção definitiva é no catálogo
  da LeadForge, que é a fonte.
- Cota atingida mostra o aviso uma vez no topo, não como pop-up.

## Guia Inteligente

Área nova "Plano, limites e extras". O balão abre uma vez por pessoa, só no foco/hover do
ícone, e o ícone sempre reabre a ajuda. Nada de modal repetido.

## Validação

Chromium real, dados sintéticos, larguras 320, 390, 768, 1366 e 1920, 18 telas. O robô
mede rolagem horizontal, botões fora da tela, sobreposição de título e cabeçalho, rolagem
dupla, texto menor que 12 px e erros de console. Evidências antes/depois ficam fora do
repositório.

Diálogo de contratação conferido de novo no Chrome, em 1280 e 390 px: cabe na tela, recebe
o foco, fecha com Esc e com "Agora não" e mostra preço e periodicidade vindos do catálogo.
As páginas públicas (`/` e `/login`) abrem sem erro e sem rolagem horizontal.

### Validação do hotfix de layout estrutural

Mesmo robô, ampliado: 43 rotas do painel em 320, 390, 768, 1024, 1366 e 1920 px a 100%,
mais 390, 1366 e 1920 px a 80% e 125% de zoom (516 medições por rodada). Também a gaveta
móvel (abrir, Esc, redimensionar para desktop e voltar), redimensionamento contínuo da
janela, modais reais e as páginas públicas. O robô passou a medir o estouro escondido pelo
`overflow-x-clip` do shell, cortes, peso de fonte diferente do pedido pela classe,
contraste e diálogos empilhados.

| Indicador                                  | `main` | hotfix |
| ------------------------------------------ | ------ | ------ |
| Sobreposição do cabeçalho (topo e rolando) | 0      | 0      |
| Botões fora da tela                        | 3      | 0      |
| Peso de fonte diferente da classe          | 14 891 | 259    |
| Diálogos empilhados no primeiro acesso     | 2      | 1      |
| Cores apagadas dentro de modais            | 3 a 12 | 0      |
| Erros de console                           | 0      | 0      |

Os 259 de peso são o link ativo do menu (`font-medium` e `font-semibold` juntos), correto.
O único corte que sobra é a rolagem horizontal intencional do quadro de Ações.

A sobreposição relatada no servidor foi reproduzida injetando no build atual a regra
`header:not([data-panel-header]) { position: sticky !important; z-index: 50 !important }`,
que a A5.7 removeu e que o CSS em produção ainda tinha: o título das páginas
(Financeiro, Configurações, Suporte) gruda por cima do cabeçalho do painel ao rolar. Sem a
regra, nada se sobrepõe. Para a correção chegar ao servidor, falta implantar a imagem.

## Backlog separado (fora desta entrega)

- Margem global de `p` e `h1`–`h6` em `globals.css`: medido só 2 desalinhamentos
  (Usuários). Remover pede revisão das páginas públicas.
- Textos de 10 e 11 px em contadores e selos densos (7 no painel).
- Landing: selo "dados de exemplo" com contraste 4,12:1, a tratar na branch da landing.
