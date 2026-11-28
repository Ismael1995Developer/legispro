# Bugs de frontend — LegisPro

Formato: ID | página | componente | resolução | evidência | causa | prioridade | status

## Ativos / corrigidos nesta entrega

### FQ-001 — Scroll do body preso após menu mobile

- **Página:** qualquer rota `/painel/*`
- **Componente:** `PanelShell.tsx`
- **Resolução:** ≥1024px (lg)
- **Evidência:** `useEffect` seta `document.body.style.overflow = "hidden"` quando `mobileOpen`; não limpa ao cruzar breakpoint lg
- **Causa:** listener de resize ausente; cleanup só no unmount
- **Prioridade:** P0
- **Status:** Corrigido — fecha menu + restaura overflow em resize ≥lg, unmount e Escape

### FQ-002 — Foco do drawer mobile

- **Página:** `/painel/*` (viewport &lt; lg)
- **Componente:** `PanelShell.tsx`
- **Resolução:** mobile
- **Evidência:** Escape fecha o menu, mas foco permanece no overlay; botão “Abrir menu” não recebe foco de volta
- **Causa:** sem `focus()` no open/close
- **Prioridade:** P1
- **Status:** Corrigido — foco no primeiro link do nav ao abrir; retorno ao botão toggle ao fechar

### FQ-003 — text-shadow forçado em `.text-white`

- **Página:** header/sidebar navy, CTAs
- **Componente:** `globals.css` (~L859)
- **Resolução:** todas
- **Evidência:** seletor `.text-white { text-shadow: 0 1px 2px rgba(0,0,0,.85) !important }`
- **Causa:** tentativa de contraste em fundos claros aplicada também em superfícies escuras
- **Prioridade:** P0
- **Status:** Mitigado — exclusão `[data-surface="dark"] .text-white` e superfícies do painel

### FQ-004 — Alvos de toque 44×44 em todos os botões/links (mobile)

- **Página:** header do painel
- **Componente:** `globals.css` media ≤768px
- **Resolução:** ≤768px
- **Evidência:** `button, a { min-height/width: 44px !important }`
- **Causa:** regra WCAG de toque aplicada sem exceções para ícones densos
- **Prioridade:** P0
- **Status:** Mitigado — exclusão header/sidebar/`[data-compact-touch]`/botões com tamanho explícito

### FQ-005 — `.flex.flex-col` zera min-height no painel

- **Página:** shell + kanban (impacto)
- **Componente:** `globals.css` (~L1229)
- **Resolução:** todas
- **Evidência:** `.flex.flex-col { min-height: auto !important; height: auto !important }`
- **Causa:** “fix” legado para overflow; quebra `h-full` / `min-h-0` do shell
- **Prioridade:** P1
- **Status:** Mitigado — exclusão `[data-panel-shell]` e `[data-preserve-flex-height]`

### FQ-006 — Densidade de `!important` / seletores globais

- **Página:** global
- **Componente:** `globals.css` (~1511 linhas, 108 `!important`)
- **Resolução:** N/A
- **Evidência:** contagem no arquivo
- **Causa:** camadas legadas de contraste/marketing misturadas ao app
- **Prioridade:** P1
- **Status:** Em progresso — removidos resets `.p-*`/`.m-*` mobile redundantes; `.modal` sem 100vh forçado

### FQ-007 — overflow-x hidden global no mobile

- **Página:** global
- **Componente:** `globals.css`
- **Resolução:** ≤768px
- **Evidência:** `html, body { overflow-x: hidden }`
- **Causa:** mascara overflow em vez de corrigir causa
- **Prioridade:** P1
- **Status:** Mitigado — `overflow-x: clip` + `max-width: 100%`; scroll local em tabelas/kanban

### FQ-008 — AcoesBoard altura 100dvh

- **Página:** `/painel/acoes`
- **Componente:** `AcoesBoard.tsx` + `PanelShell` main
- **Resolução:** desktop/mobile
- **Evidência:** `h-[calc(100dvh-…)]` + min-heights
- **Causa:** altura baseada na viewport, não na área útil do shell
- **Prioridade:** P1
- **Status:** Corrigido — `main` flex-col; quadro `flex-1 min-h-0` (sem calc 100dvh)

### FQ-009 — ProcessosList overflow horizontal

- **Página:** `/painel/processos`
- **Componente:** `ProcessosList.tsx`
- **Resolução:** &lt;1280
- **Evidência:** filtros com min-width + tabela larga
- **Causa:** layout não adapta filtros/tabela ao container
- **Prioridade:** P1
- **Status:** Corrigido — filtros em grid/wrap; tabela com scroll local + coluna Responsável ocultável &lt;md

### FQ-010 — ConfirmDialog sob o shell / corte no mobile

- **Página:** qualquer confirmação (recorrências, import, exclusões)
- **Componente:** `ConfirmDialog.tsx`
- **Resolução:** todas (crítico ≤768)
- **Evidência:** `z-50` igual à sidebar; layout `items-end` + painel sem `max-h`
- **Causa:** modal na mesma camada do drawer; altura sem limite na viewport
- **Prioridade:** P0
- **Status:** Corrigido — `z-[60]`, scroll lock, `max-h` + botões empilhados no mobile

### FQ-011 — ClientesList overflow / filtros densos

- **Página:** `/painel/clientes`
- **Componente:** `ClientesList.tsx`
- **Resolução:** &lt;768 / &lt;md
- **Evidência:** `min-w-[200px]` + flex-wrap; tabela sem min-width local
- **Causa:** mesmo padrão de Processos (FQ-009)
- **Prioridade:** P1
- **Status:** Corrigido — grid de filtros; scroll local; colunas Contato/Cadastro responsivas

### FQ-012 — Login logo/padding excessivos em 320px

- **Página:** `/painel/login`
- **Componente:** `LoginForm.tsx`
- **Resolução:** 320–390
- **Evidência:** `h-40` + `p-8` no card
- **Causa:** hero do logo sem escala mobile
- **Prioridade:** P1
- **Status:** Corrigido — logo/padding responsivos

## Fora de escopo (backlog separado)

Falhas de auth/RBAC/entitlements/financeiro/monitoramento encontradas durante UX → registrar aqui com prefixo `SEC-` / `FUNC-` e **não** “corrigir” removendo checks.
