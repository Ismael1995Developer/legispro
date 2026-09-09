# ADR-0003 — Focus vs. Dashboard: telas com objetivo distinto, nomes distintos

**Status:** Aceito (09/09/2026, CONS-05, decisão de produto)

## Contexto

A auditoria de produtividade (OSS-PROD-01) propôs uma tela nova sob o nome de trabalho "Meu Dia" — a tela que responde "o que preciso fazer agora?" (prazos, audiências, tarefas, retornos), distinta do Dashboard executivo já existente (`DashboardHome.tsx`, visão gerencial/analítica). O nome de trabalho circulou por três documentos de proposta antes de uma decisão de produto explícita.

## Decisão

Nome oficial da funcionalidade: **Focus**, não "Meu Dia". Toda documentação de proposta/especificação foi corrigida (`docs/legispro/productivity/MY_DAY_PRODUCTIVITY_SPEC.md` → `FOCUS_PRODUCTIVITY_SPEC.md`, mais `COMMAND_PALETTE_SPEC.md`, `PRODUCTIVITY_ROADMAP.md`, `QUICK_ACTIONS_SPEC.md`, `docs/legispro/design/UX_MIGRATION_PLAN.md`, `docs/legispro/ROADMAP_PRODUTO.md` — este último o épico original onde o conceito nasceu). Referências históricas que documentam como a lacuna foi _encontrada_ (`docs/legispro/design/UX_AUDIT.md` §10) preservam o nome antigo com uma nota apontando para este ADR — não são reescritas, porque descrevem um achado de auditoria num momento específico, não a especificação atual.

**Definição formal, para nunca mais divergir:**

|                       | Dashboard                                                               | Focus                                                                                               |
| --------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Objetivo              | Visão gerencial e analítica                                             | Execução operacional                                                                                |
| Pergunta que responde | "Como o negócio está indo?"                                             | "O que exige minha atenção agora?"                                                                  |
| Contém                | KPIs, indicadores, gráficos, métricas, performance, financeiro resumido | Prioridades, atrasos, prazos, audiências, retornos, movimentações, clientes que precisam de atenção |
| Cada item é...        | Um número/gráfico que se explica                                        | Uma ação executável (CTA) — nunca só leitura                                                        |

**Regra de aceite para qualquer implementação futura de Focus**: se uma seção só mostra um número sem CTA associado, ela pertence ao Dashboard, não ao Focus — Focus nunca vira um segundo Dashboard.

## Consequências

- Toda futura menção à tela ("Ir para Focus" na Command Palette, item de nav, métrica "ações feitas via Focus") usa o nome oficial desde a origem — sem uma segunda rodada de rename depois da implementação.
- A definição formal Dashboard vs. Focus vira critério de review para qualquer PR que toque uma das duas telas — uma seção "passiva" adicionada a Focus deve ser rejeitada ou redirecionada ao Dashboard.
