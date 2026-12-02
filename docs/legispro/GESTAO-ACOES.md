# Gestão de Ações: quadro, filtros e preferências (A5.1C)

Tela: **Painel → Ações** (`AcoesBoard`). A A5.1C muda a apresentação e a organização. Regras de negócio, prazos, etapas, fluxos e automações continuam como estavam.

## Visualizações

| Visualização | O que mostra                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Kanban       | Card completo: tipo, cliente, título, prazo, prioridade, departamento, responsável e "Mais detalhes".                       |
| Compacto     | O mesmo quadro, com cards de cliente, título, prazo e iniciais do responsável (menos da metade da altura).                  |
| Lista        | Tabela de 20 por página, com ordenação pelos cabeçalhos e seletor de etapa por linha. No celular, vira uma lista empilhada. |

"Todas as áreas" só existe na lista, porque etapas de fluxos diferentes não se alinham num quadro. Escolher Kanban ou Compacto nesse estado volta ao fluxo padrão.

## Indicadores

Os indicadores do topo ficam acima da busca e são clicáveis: um clique filtra, o segundo tira o filtro.

| Indicador       | Regra (prazo é dia civil em São Paulo)                        |
| --------------- | ------------------------------------------------------------- |
| Em andamento    | Etapa fora das terminais (`CONCLUIDA`, `CANCELADA`).          |
| Atrasadas       | Em andamento e prazo antes de hoje (mesma regra do `isLate`). |
| Vencem hoje     | Em andamento e prazo hoje.                                    |
| Próximos 7 dias | Em andamento e prazo de amanhã até daqui a 7 dias.            |

- Os quatro contam com o **mesmo escopo e os mesmos filtros** da lista, menos o próprio indicador. Assim, clicar em um não zera os outros.
- O parâmetro antigo `overdue=true` continua valendo como "Atrasadas".

## Filtros

- **Busca:** cliente, empresa, processo ou título.
- **Minhas ações:** o responsável é quem está logado. O servidor usa o id da sessão e ignora `responsibleId` quando `mine=true`.
- **Filtros avançados** (recolhíveis): cliente, tipo, etapa, departamento, responsável, prioridade, faixa de prazo e ordem.
- **Departamento da ação:** o do processo ligado a ela; sem processo, o do cliente. A ação não tem departamento próprio. O card mostra o mesmo departamento usado no filtro.
- **Limpar filtros** zera busca, filtros, indicador e "Minhas ações". Fluxo, visualização e ordem ficam.

## Contagens e limite do quadro

- O cabeçalho de cada etapa mostra o **total real** da etapa (`groupBy` com os filtros e o escopo).
- O quadro carrega até 500 cards, como antes. Quando uma etapa tem mais do que o quadro carregou:
  - o cabeçalho mostra "carregados/total";
  - o fim da coluna oferece "ver na lista", já filtrada pela etapa.
- **Paginação por coluna:** avaliada e não implementada. Com 500 ações sintéticas, o quadro inteiro carrega em cerca de 3 s no build de produção local e as colunas rolam sozinhas. A paginação só passa a ser necessária acima do limite, e o atalho para a lista cobre esse caso sem mudar a ordenação.

## Mover ações

Todos os caminhos chamam a mesma rota (`PATCH /api/painel/acoes/[id]/mover`):

- arrastar com o mouse ou com toque;
- arrastar pelo teclado: espaço pega, ← e → trocam de etapa, Enter solta e Esc cancela;
- menu do card → "Mover para";
- seletor de etapa na lista.

O servidor confere `actions:EDIT`, o escopo da ação, o escopo do processo (A5.1B) e conflito (`fromStageId`). Sem `actions:EDIT`, a tela não mostra o arraste, o "Mover para" nem o seletor; mesmo que alguém chame a rota, ela recusa. "Nova ação" só aparece com `actions:CREATE`, e "Nova etapa" só para o administrador. A tela de Ações não tem exportação.

## Preferências

- Ficam por **usuário e escritório**: visualização, ordem, fluxo (pela `key`) e "Minhas ações".
- O lugar é `User.dashboardPreferences.actionsBoard[<tenantId>]`, sem migration.
- `GET/PATCH /api/painel/acoes/preferencias`:
  - o escritório e o usuário vêm da sessão;
  - o corpo é validado em modo estrito, então campo desconhecido, como `tenantId`, é recusado.
- A gravação é um único `UPDATE` atômico em `jsonb` que troca só a chave do escritório.
- A rota de preferências do dashboard passou a mesclar (`||`). Antes ela regravava o JSON inteiro e apagaria a preferência do quadro.

## Segurança

- Lista, indicadores, contagens por etapa e "Minhas ações" usam o mesmo `where`: os filtros da tela e o escopo, compostos por `AND` (`andWhere`).
- **Correção:** antes, filtros e escopo eram combinados por spread (`{ ...filtros, ...escopo }`). Quando o escopo do processo (A5.1B) vinha como `OR`, ele apagava o `OR` da busca por texto. O resultado continuava dentro do escopo, mas a busca era ignorada. O filtro de departamento teria o mesmo problema.
- Ação ligada a processo fora do escopo não aparece em nenhum número, nem para o responsável pela própria ação.
- As opções dos filtros (`/api/painel/acoes/opcoes`) exigem `actions:VIEW` e listam só departamentos ativos e pessoas ativas do escritório da sessão. Escolher uma opção só estreita o resultado.

## Layout

- O shell do painel tinha só altura mínima. Com 500 ações, a coluna mais longa esticava a página até cerca de 14 mil px: o cabeçalho das etapas saía de vista e o fim da página ficava em branco.
- Agora a tela marca `data-board-viewport` e o `globals.css` prende o shell à altura da janela (`:has`). Cada coluna rola sozinha e o cabeçalho da etapa fica fixo.
- No celular, a barra de cima rola para fora e o quadro ocupa a altura útil inteira.
- O componente continua sem `100dvh` (contrato FQ-008).
