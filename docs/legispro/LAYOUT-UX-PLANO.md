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

## Backlog separado (fora desta entrega)

- Tipografia global: tamanhos e pesos de título variam entre telas.
- Contraste: revisar textos secundários e selos sobre fundo claro.
- Sequência dos modais: no primeiro acesso, a configuração inicial e o aviso seguinte abrem
  um depois do outro e cobrem a página, inclusive a de contratação.
