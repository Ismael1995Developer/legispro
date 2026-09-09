# Focus — Productivity Spec (proposta) — OSS-PROD-01 / PROD-11

> **Proposta técnica. Nada implementado.** Evolui a proposta inicial de `docs/legispro/design/UX_MIGRATION_PLAN.md` §1 (que já cobria a existência da tela e sua composição básica, então com o nome de trabalho "Meu Dia" — renomeada para **Focus**, decisão de produto CONS-05, ver `docs/legispro/adr/ADR-0003-focus-vs-dashboard.md`) com o requisito explícito desta fase: **cada item precisa de um CTA executável — Focus não pode virar um dashboard passivo.**

## 0. Dashboard ≠ Focus — definição oficial

|                       | Dashboard                                                                                                   | Focus                                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Objetivo              | Visão gerencial e analítica                                                                                 | Execução operacional                                                                                                                      |
| Pergunta que responde | "Como o negócio está indo?"                                                                                 | "O que exige minha atenção agora?"                                                                                                        |
| Contém                | KPIs, indicadores, gráficos, métricas, performance, financeiro resumido, visões explicáveis                 | Prioridades, tarefas atrasadas, prazos, audiências, retornos, processos com movimentação, clientes que precisam de atenção, ações rápidas |
| Cada item é...        | Um número/gráfico que se explica                                                                            | Uma ação executável (CTA), nunca só leitura                                                                                               |
| Implementação atual   | `DashboardHome.tsx` (726 linhas, já existe e já é bem estruturado — ver `docs/legispro/design/UX_AUDIT.md`) | Não existe hoje — tela nova (ver §1)                                                                                                      |

**Regra explícita**: Focus nunca vira um segundo Dashboard. Se uma seção de Focus só mostra um número sem CTA associado, ela está no documento errado — pertence ao Dashboard, não aqui.

## 1. As 7 perguntas que a tela precisa responder

Requisito literal do briefing — cada seção da tela mapeia 1:1 a uma pergunta, nunca uma métrica solta sem ação associada:

| #   | Pergunta                         | Seção                                                                                                                          | CTA por item                                                                                                                                     |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | O que preciso fazer agora?       | Tarefas/Ações de hoje, ordenadas por hora/prioridade                                                                           | "Marcar concluído" inline, "Abrir" (vai para o Processo/Cliente, ou abre no painel de contexto do workspace — `LEGAL_WORKSPACE_ARCHITECTURE.md`) |
| 2   | O que está atrasado?             | Prazos vencidos, Ações vencidas                                                                                                | "Abrir" + indicador de quantos dias atrasado — nunca só "atrasado" sem quantificar                                                               |
| 3   | O que vence hoje?                | Prazos com vencimento = hoje                                                                                                   | "Abrir", "Marcar cumprido"                                                                                                                       |
| 4   | Quem preciso retornar?           | Contatos/leads/clientes com retorno pendente (campo já existente no CRM, se aplicável)                                         | "Ligar" (abre discagem se mobile/integração futura), "Registrar contato"                                                                         |
| 5   | Qual audiência tenho?            | Eventos de categoria `AUDIENCIA` do dia (`AgendaEvent.category`, já existe no schema)                                          | "Ver detalhes", "Abrir processo"                                                                                                                 |
| 6   | Qual processo mudou?             | Movimentações processuais recentes (captura automática, se/quando existir; ou lançamento manual recente) atribuídas ao usuário | "Ver movimentação", "Criar tarefa a partir disso" (liga direto com Quick Actions)                                                                |
| 7   | Qual cliente precisa de atenção? | Heurística: cliente com prazo próximo + sem contato recente, ou sinalizado manualmente (ver §4)                                | "Abrir cliente", "Registrar contato"                                                                                                             |

## 2. Por que "CTA executável" não é opcional

Um dashboard que só mostra números (ex.: "3 prazos vencidos") obriga o usuário a sair da tela para agir — vira só mais uma parada no caminho, não elimina nenhum clique. O requisito do briefing é o oposto: **cada linha da tela já é o ponto de ação**, não um link para "ir descobrir o que fazer depois". Isso é a diferença entre Focus e o Dashboard executivo (`DashboardHome.tsx`, já existente) — Dashboard é para entender o negócio (métricas agregadas, gráficos, análise); Focus é para **fazer** o trabalho do dia (lista acionável, pessoal, do usuário logado).

## 3. Fontes de dado — o que já existe vs. o que é novo

| Seção                          | Fonte                                                                                                                                                                                    | Novo ou reaproveitado?                                                                                                                                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tarefas/Ações de hoje          | `Deadline`/Ação do usuário (`responsibleId`)                                                                                                                                             | Reaproveitado — mesma fonte que já alimenta `DEADLINE_META` no Dashboard (`DashboardHome.tsx:49-59`), filtrada para `responsibleId = usuário atual`.                                                                     |
| Atrasados/vence hoje           | Mesma fonte, filtro de data                                                                                                                                                              | Reaproveitado.                                                                                                                                                                                                           |
| Audiências                     | `AgendaEvent` filtrado por `category = "AUDIENCIA"` e `responsibleId`                                                                                                                    | Reaproveitado — já existe no schema, já é sincronizado (`origin: INTERNO \| GOOGLE`).                                                                                                                                    |
| Retorno pendente               | Depende de existir um campo de "próximo contato"/"retornar até" no CRM (`Lead`/`LeadNote`)                                                                                               | **A verificar na fase de implementação** — se o campo não existir hoje, é a única seção desta spec que pode exigir um campo novo no schema (fora do escopo desta fase de documentação; migration nenhuma acontece aqui). |
| Movimentações                  | Depende de captura automática de movimentação processual existir (se não existir ainda no LegisPro, a seção usa só lançamentos manuais recentes até essa capacidade existir)             | Reaproveitado no que já existe; degrada graciosamente se a automação de captura ainda não estiver pronta.                                                                                                                |
| Cliente que precisa de atenção | Heurística combinando prazo + `lastLoginAt`/último contato — **não é IA**, é uma regra determinística simples (ex.: "prazo em ≤3 dias E nenhum registro de contato nos últimos 14 dias") | Novo — regra de negócio simples, não um modelo de IA (briefing explícito: não implementar IA fake).                                                                                                                      |

## 4. Regra determinística, não IA

O item #7 ("cliente precisa de atenção") é o único desta lista que soa como poderia virar "IA sugere" — **deliberadamente não é**. É uma regra condicional simples e auditável (prazo próximo + ausência de contato recente), do tipo que já existe em outros lugares do LegisPro (`DEADLINE_META`, regras de RBAC). Se o LegisPro algum dia tiver uma camada de IA real, ela poderia **sugerir a prioridade** dentro dessas mesmas 7 seções — mas isso é uma evolução futura explicitamente fora do escopo desta fase, não uma peça que falta aqui.

## 5. Layout

Reaproveita a proposta de `UX_MIGRATION_PLAN.md` §1 (grid responsivo, `<EmptyState>` positivo por seção vazia) — este documento não a redesenha, só aprofunda o requisito de CTA por item. Ordem das seções na tela: atrasado → vence hoje → audiências de hoje → tarefas de hoje → retornos pendentes → movimentações → clientes que precisam de atenção (prioridade decrescente de urgência, não ordem alfabética/aleatória).

## 6. Ligação com Quick Actions e Command Palette

- Cada item de Focus que permite ação rápida (ex.: "Criar tarefa a partir desta movimentação") usa o **mesmo modal de criação** que a Quick Action `+ Tarefa` abriria (`QUICK_ACTIONS_SPEC.md`) — não uma implementação paralela.
- "Ir para Focus" é um item padrão da seção "Ir para" da Command Palette (`COMMAND_PALETTE_SPEC.md` §3) — acesso em 2 teclas (`Ctrl+K`, digitar "focus") de qualquer lugar do sistema.

## 7. Acessibilidade

Cada CTA é um `<button>`/`<Link>` real (nunca `<div onClick>` — mesmo padrão que o resto do painel já respeita hoje, `docs/legispro/design/UX_AUDIT.md` §12 confirma zero ocorrências desse anti-padrão no código atual). Ações inline (ex.: "Marcar concluído" direto na lista) precisam de `aria-label` que identifique **qual item** está sendo marcado (não só "marcar concluído" genérico repetido N vezes sem contexto para quem usa leitor de tela).

## 8. Métricas (ligação com PROD-12)

"Ações feitas via Focus" é uma métrica explícita do briefing (`PRODUCTIVITY_ROADMAP.md` §Métricas) — cada CTA desta tela deve ser instrumentável para medir se a tela está de fato sendo usada como ponto de ação (alto uso de CTA) ou só como leitura passiva (visualizações sem clique nos CTAs, sinal de que o desenho falhou no objetivo desta spec).

## 9. O que este documento não decide

- Se o campo de "retorno pendente" precisa ser adicionado ao schema do CRM — verificação de implementação futura.
- Regra exata da heurística "cliente precisa de atenção" (os números do §4 são ilustrativos) — ajustada com dado real de uso, não fixada aqui.
- Nenhum código é escrito nesta fase.
