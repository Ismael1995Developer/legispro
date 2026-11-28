# Testes de UI — Frontend Quality

## Infraestrutura atual

| Camada                  | Status                            |
| ----------------------- | --------------------------------- |
| Vitest (unit/component) | Em uso — preservar                |
| Playwright              | **Não instalado** no package.json |

## Justificativa Playwright

Testes reais de overflow, sidebar, viewport e screenshots exigem browser automation.  
Vitest/jsdom não mede layout CSS de forma confiável.

**Decisão nesta entrega:** não instalar `@playwright/test` nem baixar browsers ainda (custo de CI/disco alto). Scaffold em `e2e/frontend-quality/` com README de setup; ativação na Fase 6 após aprovação de dependência.

## Cobertura Vitest (Fase 1–2)

- `PanelShell` — restaura `document.body.style.overflow` ao fechar menu / resize desktop / Escape
- Foco: botão menu recebe foco de volta ao fechar (quando jsdom permite)

## Matriz Playwright (Fase 6 — planejada)

- Overflow horizontal indevido em rotas prioritárias
- Sidebar aberta/fechada + persistência
- Nav mobile open/close/Escape
- Modais/dropdowns não clipados
- Kanban (altura / scroll interno)
- Viewports: 320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920
- Zoom 125/150/200 em smoke
- Chromium obrigatório; Firefox/WebKit nos fluxos P0

## Dados

Apenas sintéticos / fixtures locais. **Proibido** screenshot com dados jurídicos reais.
