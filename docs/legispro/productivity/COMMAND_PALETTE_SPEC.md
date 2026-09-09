# Command Palette Spec (proposta) — OSS-PROD-01 / PROD-02

> **Proposta técnica. Nada implementado.** Biblioteca avaliada: `cmdk@1.1.1` (`OSS_PRODUCTIVITY_AUDIT.md` §1, `APPROVED`) + `react-hotkeys-hook@5.3.3` (§2, `APPROVED`) para o atalho de ativação. Overlay acessível via `@headlessui/react` (já instalado, zero uso — `LEGISPRO_DESIGN_SYSTEM.md` §6.2).

## 1. Objetivo

`Ctrl+K`/`Cmd+K` abre uma paleta central de busca+ações — reduz "onde está o menu de X" e "quantos cliques até criar Y" a uma única interação de teclado, o padrão já consolidado em ferramentas de produtividade (Linear, GitHub, Superhuman) que o público do LegisPro (advogado autônomo/pequeno escritório, alta pressão de tempo) já reconhece de outras ferramentas.

## 2. Ativação

- Atalho global: `Ctrl+K` (Windows/Linux) / `Cmd+K` (Mac) via `useHotkeys("mod+k", ...)` (`react-hotkeys-hook` já resolve a normalização `mod` → `ctrl`/`cmd` por plataforma).
- **Desativado dentro de campos de texto/editor** (ex.: não deve interceptar `Ctrl+K` dentro do editor Tiptap de um documento, onde esse atalho pode ter outro significado nativo do editor) — `react-hotkeys-hook` suporta escopo/filtro por elemento focado, usar para essa exclusão.
- Mobile/touch: **sem atalho de teclado físico** — botão de busca explícito no header do painel (ícone de lupa), sempre visível, mesmo padrão de ativação, resultado idêntico.
- `Escape` fecha; foco retorna ao elemento que estava focado antes de abrir (comportamento nativo de `Dialog` do `@headlessui/react`).

## 3. Estrutura de resultados

```
┌──────────────────────────────────────────┐
│ 🔍  [texto digitado]                       │
├──────────────────────────────────────────┤
│ AÇÕES RÁPIDAS                              │
│   + Novo Cliente                    ⌘N C  │
│   + Novo Processo                   ⌘N P  │
│   + Nova Tarefa                            │
├──────────────────────────────────────────┤
│ IR PARA                                    │
│   → Focus                                │
│   → Dashboard                              │
│   → Financeiro                             │
├──────────────────────────────────────────┤
│ CLIENTES                                   │
│   João Silva — Cível                       │
│ PROCESSOS                                  │
│   0001234-56.2026.8.21.0001                │
└──────────────────────────────────────────┘
```

- Sem texto digitado: mostra "Ações rápidas" (contextuais à tela atual, ver §5) + "Ir para" (nav principal) — nunca uma paleta vazia.
- Com texto digitado: resultados de busca (clientes/processos/documentos, ver `UNIVERSAL_SEARCH_SPEC.md`) aparecem **abaixo** das ações/navegação que already batem o texto — nunca escondem a navegação atrás da busca.
- Agrupamento por seção (`cmdk` suporta `<Command.Group>` nativamente) — nunca uma lista plana misturando ação/navegação/resultado de busca sem separação visual.

## 4. RBAC — uma ação sem permissão nunca aparece

Requisito explícito do briefing, tratado como requisito de segurança, não só de UX: **a lista de itens da paleta é filtrada no momento de montá-la, nunca escondida via CSS/desabilitada visível**.

> **CONS-09**: a Command Palette não mantém seu próprio tipo de ação — consome o **Action Registry único** (`RegisteredAction`, `docs/legispro/adr/ADR-0004-productivity-action-registry.md`), o mesmo catálogo que alimenta Quick Actions (`QUICK_ACTIONS_SPEC.md`) e atalhos de teclado. O pseudocódigo abaixo ilustra só a etapa de filtragem por RBAC dentro da paleta — o tipo `RegisteredAction` completo (incluindo `keywords`, `context`, `tenantScope`, `unitScope`) está no ADR.

```ts
// Pseudocódigo da montagem da lista — não implementado nesta fase
function buildPalette(
  allActions: RegisteredAction[], // Action Registry, ADR-0004
  permissions: EffectivePermissions, // já resolvido por getEffectivePermissions()
): RegisteredAction[] {
  return allActions.filter((action) => {
    if (!action.requiredPermission) return true; // navegação sem RBAC próprio (ex. "Focus")
    return (
      can(
        permissions,
        action.requiredPermission.resource,
        action.requiredPermission.action,
      ) !== null
    );
  });
}
```

- Reaproveita **exatamente** o motor de permissões já existente (`src/lib/permissions/engine.ts`, `can()`) — a paleta não reimplementa RBAC, só filtra a lista de candidatos contra o resultado que a rota de API já calcularia de qualquer forma.
- **Tenant**: a lista de "Ir para" e "Ações rápidas" nunca inclui nada fora do tenant ativo — não é filtro adicional, é decorrência de a paleta só existir dentro do shell autenticado do painel (`PanelShell`), que já resolve tenant por sessão.
- **Unidade** (`TenantUnit`, se aplicável ao RBAC por unidade já existente no LegisPro): mesma lógica — a ação "Nova Tarefa" só aparece se o usuário tiver permissão de criar tarefa na unidade ativa.
- **Regra explícita de segurança**: mesmo que a paleta tenha um bug e mostre uma ação sem permissão, a rota de API por trás dela **já rejeitaria** a chamada (RBAC é sempre revalidado no servidor, nunca só no client — mesmo princípio já registrado em `LEGAL_WORKSPACE_ARCHITECTURE.md` §7 para o Kanban). A filtragem na paleta é UX (não mostrar o que não pode ser feito), não a única camada de defesa.

## 5. Contexto da tela atual — ações mudam conforme onde o usuário está

| Tela atual             | Ações rápidas contextuais (topo da paleta)                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Dentro de um Cliente   | + Processo, + Tarefa, + Documento, + Agendamento, + Lançamento, + Nota (mesmo conjunto de `QUICK_ACTIONS_SPEC.md` §Cliente) |
| Dentro de um Processo  | + Movimentação, + Prazo, + Audiência, + Documento, + Tarefa, + Nota                                                         |
| Em qualquer outra tela | Só as ações globais (Novo Cliente, Novo Processo, Novo Lead...) — sem contexto de caso específico                           |

Implementação conceitual: a paleta lê um "contexto ativo" (ex.: `clienteId`/`processoId` da rota atual, resolvido do jeito que `ClienteDetail.tsx`/`ProcessoDetail.tsx` já resolvem hoje) e prefixa a lista de ações com as contextuais antes das globais — mesmo padrão de `QUICK_ACTIONS_SPEC.md`, a paleta e o botão "+Ação" da tela **compartilham a mesma lista de ações possíveis**, não duas listas mantidas em paralelo (evita divergência entre "o que aparece no Ctrl+K" e "o que aparece no botão + da tela").

## 6. Navegação (itens "Ir para")

Fonte única: o array `sections`/`items` já existente em `PanelNav.tsx` (confirmado em `docs/legispro/design/UX_AUDIT.md` §4 — já é a estrutura central de navegação, não hardcoded por tela). A paleta **consome** essa mesma estrutura, já filtrada por permissão do jeito que `PanelNav` já filtra (`PanelNav.tsx:206-211`) — sem duplicar a lógica de visibilidade de item de menu.

## 7. Busca dentro da paleta

Delegada inteiramente a `UNIVERSAL_SEARCH_SPEC.md` — a paleta é um dos **consumidores** da busca universal (junto com uma eventual barra de busca dedicada fora da paleta), não uma implementação de busca própria. `cmdk` só cuida da mecânica de lista filtrável/navegação por teclado; os resultados que populam a lista vêm da arquitetura de busca (PostgreSQL server-side + debounce via `@tanstack/react-query`).

## 8. Acessibilidade

- `role="dialog"` + `aria-modal="true"` no overlay (via `@headlessui/react` `Dialog`).
- Foco preso dentro da paleta enquanto aberta; `Escape` fecha e devolve o foco.
- Navegação 100% por teclado: setas para mover seleção, `Enter` para executar, sem exigir mouse em nenhum momento.
- Anunciar contagem de resultados para leitor de tela (`aria-live="polite"` numa região que reporta "N resultados encontrados" — `cmdk` não faz isso automaticamente, é responsabilidade de quem integra).
- `prefers-reduced-motion`: abertura/fechamento sem animação de escala/slide quando ativo (`LEGISPRO_DESIGN_SYSTEM.md` §5).

## 9. Métricas (ligação com PROD-12)

Ver `PRODUCTIVITY_ROADMAP.md` §Métricas — eventos a instrumentar quando implementado: paleta aberta, ação executada via paleta (por tipo), busca realizada via paleta, taxa de abandono (paleta aberta sem nenhuma seleção).

## 10. O que não é decidido aqui

- Atribuição de atalhos individuais por ação específica (ex.: `⌘N C` para "Novo Cliente" na ilustração acima) — desenho de atalho por ação é decisão de implementação, não desta fase.
- Nenhum código é escrito nesta fase — isto é especificação para uma fase de implementação futura aprovada separadamente.
