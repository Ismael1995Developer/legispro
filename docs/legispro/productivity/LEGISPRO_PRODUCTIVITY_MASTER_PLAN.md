# LegisPro Productivity Master Plan (proposta) — OSS-CONSOLIDATION-01 / CONS-08

> **Documento de índice/consolidação. Nada implementado.** Não repete o conteúdo de cada spec — aponta para onde a decisão/especificação de fato mora, e organiza tudo numa única sequência de ondas. Se um número ou uma frase aqui divergir do documento de origem, o documento de origem é a fonte de verdade; abra uma correção aqui, não trate esta página como autoridade sobre detalhe técnico.

## Como este plano se relaciona com os outros

```
LEGISPRO_PRODUCTIVITY_MASTER_PLAN.md  (este arquivo — índice + ondas consolidadas)
│
├─ Fundação (OSS + Design System, já mergeados nesta branch de consolidação)
│   ├─ docs/legispro/oss/OSS_GROUP_A_ADOPTION.md          (file-type/pino/otplib/qrcode/email/queue/retry)
│   ├─ docs/legispro/oss/TOTP_2FA_ARCHITECTURE.md          (fundação 2FA, corrigida CONS-02)
│   ├─ docs/legispro/oss/UI_UX_PRO_MAX_ADOPTION.md         (dev tool, reprodutível — CONS-03)
│   ├─ docs/legispro/design/UX_AUDIT.md                    (estado atual do painel)
│   ├─ docs/legispro/design/LEGISPRO_DESIGN_SYSTEM.md      (tokens, componentes, #14345A oficializado)
│   └─ docs/legispro/design/UX_MIGRATION_PLAN.md           (5 telas piloto, Focus incluído)
│
├─ Produtividade (auditoria + arquitetura, OSS-PROD-01)
│   ├─ docs/legispro/productivity/OSS_PRODUCTIVITY_AUDIT.md      (12 libs auditadas)
│   ├─ docs/legispro/productivity/LEGAL_WORKSPACE_ARCHITECTURE.md (painéis Cliente/Processo, Kanban, virtualização)
│   ├─ docs/legispro/productivity/COMMAND_PALETTE_SPEC.md
│   ├─ docs/legispro/productivity/UNIVERSAL_SEARCH_SPEC.md
│   ├─ docs/legispro/productivity/QUICK_ACTIONS_SPEC.md
│   └─ docs/legispro/productivity/FOCUS_PRODUCTIVITY_SPEC.md
│
├─ Decisões formais
│   └─ docs/legispro/adr/ (0001-0006)
│
└─ Catálogo de dependências
    └─ docs/legispro/OPEN_SOURCE_SHORTLIST.md
```

## Ondas consolidadas

### Onda 0 — Fundação (em andamento nesta branch de consolidação)

Base sobre a qual toda onda seguinte se apoia — sem isso, as ondas 1-3 reimplementariam o primitivo dentro de cada feature e precisariam refatorar depois.

| Item                                                                                         | Status                                             | Onde                                                 |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------- |
| OSS Group A (file-type, pino, otplib+qrcode fundação, React Email, p-queue, p-retry)         | Implementado, testado, mergeado nesta consolidação | `src/lib/{uploads,logging,auth/totp,email,runtime}/` |
| TOTP — chave de criptografia dedicada                                                        | Corrigido nesta consolidação (CONS-02)             | `src/lib/auth/totp/crypto.ts`, ADR-0002              |
| Design System documentado (tokens, `#14345A` oficializado)                                   | Documentado, não implementado em nenhuma tela      | `LEGISPRO_DESIGN_SYSTEM.md`                          |
| `<DataTable>` compartilhado                                                                  | Especificado, não implementado                     | `LEGISPRO_DESIGN_SYSTEM.md` §6.1                     |
| `<Modal>`/`<Drawer>` compartilhado                                                           | Especificado, não implementado                     | `LEGISPRO_DESIGN_SYSTEM.md` §6.2                     |
| `<StatusBadge>`                                                                              | Especificado, não implementado                     | `LEGISPRO_DESIGN_SYSTEM.md` §6.3                     |
| `<EmptyState>`                                                                               | Especificado, não implementado                     | `LEGISPRO_DESIGN_SYSTEM.md` §6.9                     |
| Acessibilidade estrutural (contraste, foco visível, `prefers-reduced-motion`, alvo de toque) | Checklist de aceite definido                       | `LEGISPRO_DESIGN_SYSTEM.md` §9                       |
| UI UX Pro Max (dev tool)                                                                     | Adotado, reprodutível                              | ADR-0001                                             |

### Onda 1 — Produtividade essencial

1. **Componentes compartilhados** (se ainda não implementados na Onda 0) — pré-requisito técnico, sem valor visível isolado.
2. **Focus** — `FOCUS_PRODUCTIVITY_SPEC.md`. Tela nova, maior ganho de produtividade das propostas desta fase (responde "o que faço agora" — hoje exige 3-4 navegações separadas).
3. **Quick Actions** — `QUICK_ACTIONS_SPEC.md` + Action Registry (ADR-0004). Implementado antes da Command Palette para que ela já nasça com conteúdo real a consumir.
4. **Command Palette / Ctrl+K** — `COMMAND_PALETTE_SPEC.md`. Consome o mesmo Action Registry de #3.
5. **Atalhos de teclado** — `react-hotkeys-hook`, mapeando combinação → `id` do Action Registry (ADR-0004) — não uma feature isolada, é a terceira superfície do mesmo catálogo.
6. **Melhorias de acessibilidade** — os 11 pontos de foco invisível já identificados em `UX_AUDIT.md` §8, corrigidos como parte natural de tocar os componentes acima (não uma tarefa à parte).

### Onda 2 — Consolidação e busca

1. **Universal Search** — `UNIVERSAL_SEARCH_SPEC.md` / ADR-0005. Alimenta a Command Palette da Onda 1 com resultado de busca real (a paleta da Onda 1 nasce só com navegação/ações; a busca cruzada chega aqui).
2. **Kanban unificado** — `LEGAL_WORKSPACE_ARCHITECTURE.md` §7. `dnd-kit` já está em produção (nenhuma lib nova) — o trabalho é unificar `AcoesBoard`/`agenda/KanbanBoard` e formalizar a regra de autorização server-side (tenant/RBAC/estado permitido/regra de negócio, sempre revalidados no servidor; rollback visual se rejeitado).
3. **`@tanstack/react-virtual` sob demanda** — `LEGAL_WORKSPACE_ARCHITECTURE.md` §8. Não virtualizar por padrão; só onde volume real de um tenant justificar.
4. **Workspace POC** — `react-resizable-panels`, `LEGAL_WORKSPACE_ARCHITECTURE.md`. POC isolada — mobile/tablet e teclado no divisor validados antes de qualquer decisão de seguir.
5. **Cliente/Processo — contexto unificado** — mesma arquitetura do Workspace POC (#4); é a mesma peça, não duas.

### Onda 3 — Expansão e POCs de maior investimento

1. **Workspace definitivo** — implementação real do painel duplo, condicionada à POC da Onda 2 ter aprovado.
2. **Schedule-X POC** — `OSS_PRODUCTIVITY_AUDIT.md` §7. Comparação formal contra `AgendaView.tsx` atual, só pacotes gratuitos (`@schedule-x/calendar`+`react`+`drag-and-drop`+`event-recurrence`+`event-modal`) — Resource Scheduler/Gantt/Scheduling Assistant/Draw são Premium, `REVIEW_REQUIRED`, fora de qualquer POC.
3. **XYFlow POC** — `OSS_PRODUCTIVITY_AUDIT.md` §8. Só avaliação de adequação da lib como camada visual — motor de automação nunca faz parte desta POC.
4. **Automação visual futura** — condicionada a um motor de automação (fora do frontend, projeto à parte) existir primeiro; o React Flow POC (#3) só responde "a lib serve", não implementa a feature.

## Kanban — regra de autorização (resumo; detalhe em `LEGAL_WORKSPACE_ARCHITECTURE.md` §7)

```
Frontend otimista (drag solta o card)
        ↓
Chamada de API
        ↓
Servidor revalida: tenant → RBAC → estado permitido → regra de negócio
        ↓
   Aceito                          Rejeitado
        ↓                                ↓
Estado confirmado              Rollback visual (card volta
                                para a coluna original)
```

Drag-and-drop é interface — nunca a fonte de autorização.

## Agenda — o que é OSS, o que é comercial (resumo; detalhe em `OSS_PRODUCTIVITY_AUDIT.md` §7 e `OPEN_SOURCE_SHORTLIST.md` #27/#27b)

|                                                                                    | Schedule-X Core (MIT)                       | Schedule-X Premium (comercial)                                                 |
| ---------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| Views dia/semana/mês, eventos, drag-and-drop, resize, recorrência, modal de evento | ✅ Pacotes npm gratuitos existem para todos | —                                                                              |
| Resource Scheduler, Gantt, Scheduling Assistant, Draw, Sidebar pré-pronto          | —                                           | ✅ Confirmado em `schedule-x.dev/premium`, sem pacote npm gratuito equivalente |

A Agenda atual do LegisPro (`AgendaView.tsx`, integração Google Calendar via `AgendaEvent.origin`) **não é substituída** — o Schedule-X é só POC analítica.

## Editor — o que é OSS, o que é comercial (resumo; detalhe em `OSS_PRODUCTIVITY_AUDIT.md` §11 e ADR-0006)

Núcleo Tiptap (`@tiptap/core`/`react`/`starter-kit` + extensões básicas) é MIT e já está `APPROVED` na shortlist (#1) para editor de documentos/petições. Pro Extensions, Collaboration (edição simultânea multi-usuário), Cloud e Content AI são produtos pagos separados, confirmados no próprio README do projeto — `REVIEW_REQUIRED` (shortlist #1b), nunca assumidos como parte do núcleo.

## Automações visuais — nota de escopo

`@xyflow/react` é avaliado nesta fase só como **camada visual candidata** para um futuro construtor de automações (ex.: "Movimentação processual → condição → criar tarefa → notificar advogado → criar lembrete"). Nenhuma automação é implementada, nenhum motor de execução é projetado nesta fase — ver `OSS_PRODUCTIVITY_AUDIT.md` §8 e `PRODUCTIVITY_ROADMAP.md` §2.1 para os limites explícitos.

## Métricas de produtividade (detalhe completo em `PRODUCTIVITY_ROADMAP.md` §3)

Tempo para encontrar cliente/processo, cliques para criar tarefa/processo, tempo para reconstruir contexto de um processo, ações via Ctrl+K, uso de atalhos, ações via Focus, uso de Quick Actions, tempo poupado por automação (condicional, Onda 3+), redução de navegação entre telas.

## O que este plano explicitamente não decide

- Cronograma/prazo de cada onda — decisão de produto, não de arquitetura.
- Se a Onda 3 acontece — condicionada aos resultados das POCs da Onda 2.
- Qualquer recurso comercial (Schedule-X Premium, Tiptap Pro/Collaboration/Cloud/AI) — permanece `REVIEW_REQUIRED` até decisão humana explícita, fora do escopo de qualquer onda técnica aqui.
