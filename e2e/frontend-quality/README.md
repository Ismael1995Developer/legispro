# E2E — Frontend Quality (Playwright)

## Status

`@playwright/test` **ainda não** está no `package.json` (Fase 1–2).  
Justificativa: download de browsers (~300MB+) e tempo de CI; Vitest cobre contratos de comportamento/CSS nesta entrega.

## Ativação (Fase 6)

```bash
npm install -D @playwright/test
npx playwright install chromium
# opcional fluxos P0:
npx playwright install firefox webkit
```

Rodar contra o app local:

```bash
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 npx playwright test e2e/frontend-quality
```

## Casos planejados

- `shell-overflow.spec.ts` — sem scroll horizontal indevido
- `shell-sidebar.spec.ts` — aberta/fechada + persistência
- `shell-mobile-nav.spec.ts` — open / Escape / resize ≥lg restaura body scroll
- `kanban-acoes.spec.ts` — altura / scroll interno (Fase 4)
- Viewports: 320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920

Screenshots só com dados sintéticos.
