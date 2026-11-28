# Design System — LegisPro (estado e direção)

## Identidade

- **Primária:** azul-marinho (`primary` / `legis-navy`)
- **Secundária / destaque:** dourado (`secondary` / gold)
- **Neutros:** mist / slate para texto e superfícies claras
- Não introduzir temas roxo/indigo genéricos nem redesign visual

## Fonte de verdade

1. Tokens Tailwind: `tailwind.config.js` / `tailwind.config.ts`
2. Componentes: `src/components/ui/` (Button, Input, Select, Card, Badge, Dialog, Table, Tooltip, Dropdown)
3. Shell do app: `src/components/painel/PanelShell.tsx` + nav/breadcrumbs/menus

## Contratos de superfície (novos atributos)

| Atributo                    | Uso                                                               |
| --------------------------- | ----------------------------------------------------------------- |
| `data-panel-shell`          | Raiz do painel — isenta regras legadas de flex min-height         |
| `data-surface="dark"`       | Header/sidebar navy — isenta text-shadow forçado em `.text-white` |
| `data-panel-header`         | Cabeçalho sticky — toques compactos                               |
| `data-compact-touch`        | Controles densos (ícones) isentos de min 44×44 global             |
| `data-preserve-flex-height` | Áreas que precisam `h-full` / `min-h-0`                           |

## Padronização progressiva (fases 3+)

- Botões → `Button` variants existentes
- Inputs/selects → UI kit; máscaras só onde já há padrão
- Modais → Dialog/portal acima do shell (z-index documentado, sem inflar)
- Tabelas → wrapper com scroll horizontal **local**
- Foco → ring visível WCAG; não remover outline sem substituto

## Z-index (referência)

| Camada             | Valor típico       |
| ------------------ | ------------------ |
| Conteúdo           | auto / 0           |
| Header sticky      | z-30               |
| Sidebar / drawer   | z-40–50            |
| Overlay mobile     | z-40               |
| Dropdowns/popovers | z-50               |
| Modais             | z-[60+] via portal |

Não subir z-index “para ganhar” de outro componente — ajustar portal/overflow do ancestral.
