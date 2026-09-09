# UX Migration Plan — Telas Piloto (OSS-UX-01)

> **Proposta técnica. Nada aqui foi implementado.** Cobre as 5 telas piloto pedidas: Meu Dia (nova), Dashboard, Cliente/Processo, Kanban, Financeiro. Cada seção tem antes/depois técnico e a régua de produtividade aplicada. Sem redesign global — as outras ~45 telas do painel continuam como estão até (e se) alguém decidir estendê-las, tela a tela, reaproveitando os mesmos primitivos.

## Ordem de execução proposta (quando a implementação for aprovada)

A ordem importa porque as 5 telas piloto **dependem** dos primitivos definidos em `LEGISPRO_DESIGN_SYSTEM.md` §6 — implementá-las fora de ordem significa reimplementar o primitivo dentro da tela e depois refatorar.

```
Fase 0 — Fundação (pré-requisito de tudo abaixo, sem valor visível isolado)
  0.1  Tokens de cor (§2) — troca de valor de --brand-primary, zero mudança estrutural
  0.2  Tipografia (§3) — next/font/google escopado ao painel
  0.3  <DataTable>, <Modal>/<Drawer>, <StatusBadge>, <EmptyState> — componentes novos,
       ainda não usados em nenhuma tela real (podem ser construídos e testados isolados)

Fase 1 — Financeiro (maior tabela, maior ganho de consolidação, risco médio)
Fase 2 — Cliente / Processo (telas mais visitadas, tabs internas usam a tabela nova)
Fase 3 — Kanban (unifica AcoesBoard + Agenda — só depois que Cliente/Processo validou o padrão)
Fase 4 — Dashboard (menor mudança estrutural — já tem bom estado, só adota tokens/skeleton)
Fase 5 — Meu Dia (tela NOVA — só depois que os primitivos já passaram por 4 telas reais)
```

Financeiro primeiro porque é onde `<DataTable>` paga o maior dividendo imediato (maior tabela, uso de `tabular-nums` mais crítico) e porque validar o componente contra o caso mais exigente primeiro reduz risco de retrabalho nas fases seguintes. "Meu Dia" por último porque é a única tela sem equivalente atual — menor risco de regressão (não existe nada para quebrar), mas também precisa que os primitivos já estejam maduros (ela vai consumir dados de Agenda + Processos + Lembretes simultaneamente, então depende de tudo que vier antes ter uma API visual estável).

**Rollout**: cada fase é um PR pequeno e independente, sem feature flag necessária para as fases 1-4 (são trocas de implementação com o mesmo comportamento observável — usuário não perde nenhuma função, só ganha consistência). Fase 5 (Meu Dia) é aditiva (rota nova, item de nav novo) — pode ficar atrás de uma permission/flag simples até validação com um tenant piloto, sem exigir nada tão elaborado quanto o `TOTP_2FA_ENABLED` (não é uma feature de segurança).

---

## 1. Meu Dia (tela nova)

### Estado atual

Não existe (`UX_AUDIT.md` achado #10). O usuário monta sua própria visão do dia navegando Agenda → Processos → Lembretes separadamente.

### Proposta

Rota nova `src/app/painel/(protected)/meu-dia/page.tsx`, item de nav novo em `PanelNav.tsx` (seção "Gestão", topo — antes de Dashboard, já que é a tela de entrada do dia a dia, não a de análise gerencial). Composição, reaproveitando dados/endpoints que **já existem** (nenhuma API nova necessária para o MVP):

- **Compromissos de hoje** — mesma fonte de dados da view "Lista" da Agenda (`AgendaView.tsx`), filtrada para o dia corrente, ordenada por horário.
- **Prazos vencendo hoje/próximos 3 dias** — mesma fonte que já alimenta `DEADLINE_META` no Dashboard (`DashboardHome.tsx:49-59`), mas focada só no que é responsabilidade do usuário logado (`responsibleDeadlines`, já existe no schema — `User.responsibleDeadlines`).
- **Lembretes pendentes atribuídos a mim** — `EntityReminder` já filtrável por `assignedReminders` do usuário.
- **Ações urgentes/atrasadas** (do Kanban de Ações) atribuídas a mim.

Layout: 3-4 seções empilhadas verticalmente em mobile, grid 2 colunas em desktop (`lg:grid-cols-2`), cada seção usando `<EmptyState>` quando vazia ("Nenhum compromisso hoje — bom dia tranquilo") em vez de simplesmente não renderizar a seção (dá confirmação positiva, não silêncio ambíguo).

### Por que reduz cliques/troca de contexto

Hoje: 3-4 navegações separadas (Agenda, Processos ordenados por prazo, Lembretes) para responder "o que eu preciso fazer agora". Depois: 1 tela, 1 carregamento. Esta é a mudança de maior ganho de produtividade das 5 pilotos, precisamente por não ter equivalente hoje.

### Risco

Baixo — aditiva, não modifica nenhuma tela existente. Único cuidado: escopo de tenant/RBAC idêntico ao já usado pelas fontes de dados reaproveitadas (nenhuma query nova a validar do zero).

---

## 2. Dashboard

### Estado atual

`DashboardHome.tsx` (726 linhas) — já bem estruturado: state machine explícita (`loading|ready|error|forbidden`), período configurável, cards executivos, gráficos. Usa `Button` da lib compartilhada; não usa `Card`; cores de badge de prazo são hardcoded locais (`DEADLINE_META`).

### Proposta (mudança pequena, deliberadamente)

- KPIs passam a usar `tabular-nums` (§3.2) — hoje números de card não garantem alinhamento.
- `DEADLINE_META` (cores hardcoded) passa a consumir os 5 tokens semânticos de `LEGISPRO_DESIGN_SYSTEM.md` §2.3, em vez de valores locais — mesma cor de "atrasado" no Dashboard e no Kanban (hoje divergem, achado #4).
- O skeleton que já existe (`DashboardHome.tsx` é 1 dos 2 arquivos do painel que já usa `animate-pulse`) vira o padrão de referência para as outras telas, em vez de precisar ser reinventado — Dashboard **ensina** o padrão às fases seguintes, não o contrário.
- Não migra para `<DataTable>` — o Dashboard não tem tabela, é cards+gráfico; sem mudança estrutural aqui.

### Por que

- Melhora identificação de prioridade: cor de "atrasado" consistente com o resto do sistema.
- Puramente estético (fonte/token): sim, mas de custo quase zero (troca de valor, não de estrutura) — feito nesta fase por ser barato, não por ser prioritário isoladamente.

### Risco

Muito baixo — menor mudança estrutural das 5 telas.

---

## 3. Cliente / Processo (detalhe)

### Estado atual

Dois arquivos grandes e paralelos: `ClienteDetail.tsx` (429 linhas, tabs: Cadastro/Processos/Ações/Acordos/Financeiro/Documentos/Agenda/Histórico) e `ProcessoDetail.tsx` (377 linhas, composição de `ProcessoDeadlines`/`ProcessoHearings`/`ProcessoHonorarios`/etc). Cada tab renderiza um sub-componente próprio; `ProcessoDetail` é o único "Detail" com `<table>` cru direto.

### Proposta

- Tab interna com listagem (Processos do cliente, Ações do cliente, prazos do processo) migra para `<DataTable>` — ganho direto de consolidação já que cada sub-aba hoje reimplementa a mesma receita de tabela.
- Estado `notFound` (já existe em ambos) continua; adiciona `<EmptyState>` real para tabs sem conteúdo (ex.: cliente sem processos ainda) em vez do vazio ad-hoc atual.
- Modais de edição embutidos (ex. `AcordoDetail.tsx` tem modal inline) migram para `<Modal>` (§6.2 do Design System) — ganho direto de acessibilidade (focus trap, `role="dialog"`) sem mudar nenhuma lógica de negócio.
- **Não muda**: a estrutura de tabs em si (já é o padrão certo — carrega só a aba ativa), a divisão em sub-componentes por seção (já é boa separação de responsabilidade).

### Por que

- Reduz erro: tabela consolidada corrige bug uma vez para as duas telas (e para toda tab de listagem dentro delas) em vez de N vezes.
- Melhora acessibilidade: modal com focus trap real em telas que hoje concentram boa parte dos 13 modais sem `role="dialog"` do sistema.
- Melhora mobile: `<DataTable>` traz `overflow-x-auto` de graça em telas que hoje quebram layout em mobile (Processos/Ações listadas dentro do Cliente, por exemplo).

### Risco

Médio — são as duas telas mais visitadas do sistema (todo atendimento passa por Cliente ou Processo); qualquer regressão é visível rápido. Mitigação: migrar tab por tab (ex.: só a tab "Processos" de `ClienteDetail` primeiro), não o arquivo inteiro de uma vez.

---

## 4. Kanban

### Estado atual

Dois boards independentes (`AcoesBoard.tsx`, `agenda/KanbanBoard.tsx`), ambos sobre `@dnd-kit/core`, cores de estágio/prioridade hardcoded e divergentes entre os dois (achado #4).

### Proposta

- Extrair `<KanbanBoard>` compartilhado (§6.7) — colunas/cores vêm dos tokens semânticos (§2.3), `renderCard` continua customizável por consumidor (Ações mostra campos diferentes de Agenda/CRM, isso não muda).
- `AcoesBoard` e `agenda/KanbanBoard` passam a ser wrappers finos sobre `<KanbanBoard>` com sua própria config de colunas/renderCard, não implementações duplicadas de drag-and-drop.
- Cards ganham indicador de prioridade com ícone+cor (nunca só cor, §2.3) — hoje é só a borda colorida.

### Por que

- Reduz erro: um bug de drag-and-drop (ex.: item perdido ao soltar fora de uma coluna) corrigido uma vez, não duas.
- Melhora identificação de prioridade: mesma paleta em ambos os boards — hoje "urgente" pode ter cores diferentes dependendo de qual board o usuário está olhando.

### Risco

Médio-alto — drag-and-drop é a interação mais frágil a regredir silenciosamente (perda de item, estado dessincronizado). Mitigação: migrar primeiro o board menos crítico (`agenda/KanbanBoard`, um dos vários view-modes da Agenda, não a única forma de ver aquele dado) antes de tocar `AcoesBoard` (que é a única interface do módulo Ações).

---

## 5. Financeiro

### Estado atual

`FinanceiroList.tsx` (624 linhas) — `<table>` cru, busca com debounce, filtros sincronizados na URL, paginação local, grupos de parcelas expansíveis. Já usa `Button`/`FilterSelect` compartilhados. `FinanceiroForm.tsx` já usa react-hook-form (um dos 4 arquivos que já usa).

### Proposta

- `<table>` cru → `<DataTable>`, preservando toda a lógica existente (busca/filtro/paginação/expansão de parcelas continuam no componente pai — `<DataTable>` só recebe `rows` já filtradas, não reimplementa filtro).
- Coluna de valor usa `align: "right"` + `tabular-nums` automaticamente (ganho direto de legibilidade em uma tela onde comparar valores em coluna é a tarefa central).
- Status (Pago/Pendente/Atrasado) migra de classe ad-hoc para `<StatusBadge>` — mesma cor semântica usada em Dashboard/Kanban agora.
- `FinanceiroForm.tsx` (já react-hook-form) ganha `<FormField>` (§6.4) só nos campos tocados por outro motivo — não é reescrito só por isso.

### Por que

- Melhora leitura: `tabular-nums` em uma tela cujo propósito inteiro é comparar valores numéricos.
- Reduz erro: maior tabela do sistema (maior superfície de bug), primeira a se beneficiar da consolidação.
- Melhora mobile: `overflow-x-auto` nativo do `<DataTable>` — hoje é a tabela mais larga do painel (múltiplas colunas monetárias), a que mais sofre em mobile.

### Risco

Médio — tem lógica de negócio real embutida na tabela (grupos de parcela expansíveis, paginação). Mitigação: `<DataTable>` deve suportar `expandedRow?: (row) => ReactNode` desde o design (não descoberto como necessidade só ao migrar Financeiro) — por isso Financeiro é a Fase 1: valida o componente contra o caso mais exigente primeiro.

---

## Critério de "pronto" por fase

Cada fase só é considerada concluída quando:

1. A tela migrada passa nos 8 requisitos de acessibilidade de `LEGISPRO_DESIGN_SYSTEM.md` §9 (checklist, não "parece acessível").
2. Nenhuma função existente foi removida (paridade de comportamento — filtros, ordenação, ações continuam todas presentes).
3. Testado em viewport mobile real (não só DevTools) — pelo menos a tela de menor largura suportada.
4. Revisão humana antes de merge (mesmo padrão de todas as fases anteriores deste projeto — nenhuma fase de design é auto-aprovada).

## O que este plano explicitamente não cobre

- As ~45 telas do painel fora das 5 pilotos — ficam como estão até uma decisão explícita de estender a migração.
- Cronograma/prazo — decisão de produto, não de design.
- Command Palette / atalhos / Fuse.js / react-window (`LEGISPRO_DESIGN_SYSTEM.md` §8) — arquitetura de intenção, não parte destas 5 fases.
