# Changelog — Frontend Quality & UX

## 2026-11-27 — Entrega 3 (Fase 3: UI compartilhada + Clientes/Login)

### Correções

- **FQ-010:** `ConfirmDialog` em `z-[60]`, scroll lock, cabe na viewport mobile
- **FQ-011:** `ClientesList` — filtros/tabela no padrão FQ-009
- **FQ-012:** `LoginForm` — logo e padding responsivos (320px+)
- **FQ-006:** removidos resets mobile `.p-*`/`.m-*`; `.modal` sem `100vh` forçado

### Testes

- Vitest: ConfirmDialog (z-60), `ClientesList.layout.test.ts`

## 2026-11-27 — Entrega 2 (Fase 4 parcial: Kanban + Processos)

### Correções

- **FQ-008:** `AcoesBoard` deixa de usar `calc(100dvh)`; preenche a área útil via `PanelShell` `main` flex-col + `flex-1 min-h-0`
- **FQ-009:** `ProcessosList` — filtros responsivos, tabela com scroll local, coluna Responsável ocultável &lt;md
- **FQ-007:** mobile `overflow-x: clip` (não `hidden`) no html/body

### Testes

- Vitest: `AcoesBoard.layout.test.ts` (contratos FQ-007/008/009)

## 2026-11-27 — Entrega 1 (Fase 1–2)

### Documentação

- Criados `AUDIT.md`, `BUGS.md`, `DESIGN-SYSTEM.md`, `TESTING.md`, `CHANGELOG.md`

### Correções estruturais

- **FQ-001 / FQ-002:** `PanelShell` — restore de scroll no resize ≥lg, Escape, unmount; foco no drawer e retorno ao toggle
- **FQ-003:** `globals.css` — `.text-white` text-shadow não aplica em `data-surface="dark"` / painel
- **FQ-004:** toques 44×44 mobile — exclusões para header/sidebar/compact
- **FQ-005:** `.flex.flex-col` min-height — exclusão `data-panel-shell`

### Testes

- Vitest: 9/9 passando (`panel-shell-behavior`, `PanelShell.contract`, `globals.frontend-quality`)
- Playwright: scaffold em `e2e/frontend-quality/` (instalação adiada — ver TESTING.md)
- Screenshots before/after no navegador: pendente com `npm run dev` local (built-in browser não acessa localhost nesta sessão)

### Não alterado (segurança / domínio)

- Auth, RBAC, entitlements, APIs, migrations, monitoramento jurídico, pagamentos
