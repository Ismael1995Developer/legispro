# Auditoria de qualidade frontend — LegisPro

Branch: `fix/frontend-quality-ux`  
Base revisada: `e0f7f90` (main após hotfix de capacidade)  
Início: 2026-11-27

## Escopo desta entrega (Fase 1–2)

Auditoria estrutural + correções comprovadas no **PanelShell**, navegação mobile e regras globais que atrapalham o painel.  
Não declara o frontend “100% corrigido”. Páginas de domínio (Kanban, tabelas, formulários) seguem nas fases 4–5.

## Método

1. Leitura de `PanelShell`, `PanelNav`, layout protegido, `globals.css`, `button` UI.
2. Confirmação por código (causa reproduzível sem ambiguidade).
3. Verificação no navegador quando o servidor local estiver disponível; caso contrário, testes Vitest + registro em BUGS.md.

## Achados prioritários (P0/P1)

| ID     | Página/área   | Problema                                                                                       | Prioridade | Status                                 |
| ------ | ------------- | ---------------------------------------------------------------------------------------------- | ---------- | -------------------------------------- |
| FQ-001 | PanelShell    | Menu mobile trava `body.overflow`; ao ir para desktop (≥lg) o scroll pode permanecer bloqueado | P0         | Corrigido                              |
| FQ-002 | PanelShell    | Sem retorno de foco ao fechar o menu; sem foco inicial no drawer                               | P1         | Corrigido                              |
| FQ-003 | globals.css   | `.text-white` força `text-shadow` preto — ilegível / “borrão” sobre azul-marinho               | P0         | Mitigado (exclui `data-surface=dark`)  |
| FQ-004 | globals.css   | Em ≤768px, `button`/`a` ganham min 44×44 e incham ícones do header                             | P0         | Mitigado (exclui header/sidebar/icon)  |
| FQ-005 | globals.css   | `.flex.flex-col { min-height/height: auto !important }` quebra layouts flex do painel          | P1         | Mitigado (exclui `data-panel-shell`)   |
| FQ-006 | globals.css   | 108× `!important`, seletores `*`, `a`, `button`, `font-weight` globais                         | P1         | Registrado; redução progressiva        |
| FQ-007 | globals.css   | `overflow-x: hidden` em html/body no mobile mascara overflow real                              | P1         | Mitigado (`clip`)                      |
| FQ-008 | AcoesBoard    | Altura `100dvh` com min-heights — risco de página “esticar” + dupla rolagem                    | P1         | Corrigido                              |
| FQ-009 | ProcessosList | Tabelas / filtros min-width — overflow horizontal                                              | P1         | Corrigido                              |
| FQ-010 | ConfirmDialog | `z-50` sob/igual sidebar; corte no mobile                                                      | P0         | Corrigido                              |
| FQ-011 | ClientesList  | Filtros/tabela overflow (padrão Processos)                                                     | P1         | Corrigido                              |
| FQ-012 | LoginForm     | Logo `h-40` + `p-8` em 320px                                                                   | P1         | Corrigido                              |
| FQ-013 | Playwright    | Não há `@playwright/test` no projeto                                                           | P2         | Scaffold + justificativa em TESTING.md |

## Identidade preservada

Azul-marinho (`legis-navy` / primary) e dourado (`secondary`). Sem redesign.
