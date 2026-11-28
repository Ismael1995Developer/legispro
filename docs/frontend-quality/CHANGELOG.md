# Changelog — Frontend Quality & UX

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
