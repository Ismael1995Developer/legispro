# REPOSITORY STRATEGY — mapa dos repositórios da LeadForge Digital

> Fase 1.2R. Registro de qual repositório GitHub é responsável por quê, depois da consolidação que criou este repositório (`legispro`) e renomeou o antigo `erp-juridico` para `legispro-legacy`. Existe para nunca mais confundir "onde vive o quê" entre os projetos da LeadForge Digital.

## Mapa

| Repositório GitHub                                           | Visibility | Responsabilidade                                                                                                                                                                                                                                                                 | Status                                                                       |
| ------------------------------------------------------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `legispro`                                                   | PRIVATE    | SaaS jurídico multi-tenant LegisPro — produto atual em desenvolvimento. Base técnica clonada de `website-jur-dico-karine` (HEAD `5d7b05e`).                                                                                                                                      | ✅ Ativo — desenvolvimento em `feat/legispro-saas-foundation`                |
| `legispro-legacy` (ex-`erp-juridico`)                        | PRIVATE    | ERP jurídico antigo (NestJS backend + frontend Next.js separado) — precursor abandonado do LegisPro. Preservado como referência histórica; CD desabilitado (`gh workflow disable`).                                                                                              | 🗄️ Legado — não recebe desenvolvimento novo                                  |
| `website-jur-dico-karine` (local: `website-juridico-karine`) | PRIVATE    | Site institucional + painel (`/painel`) da Karine Paulino Advocacia — produção real, monolito Next.js. Continua sendo o sistema que a Karine usa no dia a dia. Tenant piloto futuro do LegisPro.                                                                                 | ✅ Ativo — produção da Karine, mantido separadamente do desenvolvimento SaaS |
| `personal-portfolio`                                         | PRIVATE    | Sistema interno da própria LeadForge Digital (CRM, WhatsApp, financeiro, propostas, precificação) — branding de deploy "LeadForge Digital" (`ismaelcodedev/leadforge-digital` no Docker Hub). Fonte do módulo de billing Mercado Pago referenciado em `BILLING_MERCADO_PAGO.md`. | ✅ Ativo — não relacionado ao código do LegisPro, só referência de billing   |

## Por que `legispro` não reaproveitou `erp-juridico`

O `erp-juridico` foi o precursor tecnológico do LegisPro (NestJS + frontend separado), mas foi abandonado em favor do monolito Next.js que hoje roda como `website-jur-dico-karine` — a última atividade real de produto no `erp-juridico` é de março/junho de 2026, contra atividade diária no `website-jur-dico-karine`. A base técnica MADURA e em produção real é a Karine atual, não o ERP antigo. Reaproveitar o nome/repositório do ERP teria misturado duas históricas de código incompatíveis (stacks diferentes, modelo de dados diferente) só pelo nome já existir — preferimos clonar a base certa e preservar o ERP como legado, íntegro e recuperável, em vez de forçar uma continuidade que não existe tecnicamente.

## O que aconteceu na consolidação (Fase 1.2R)

1. `erp-juridico` → renomeado para `legispro-legacy` (GitHub preserva redirects automáticos da URL antiga). Histórico, branches e tags 100% preservados — nada foi apagado. CD (`cd.yml`/`cd-staging.yml`) desabilitado via `gh workflow disable` (reversível), branch `legacy/erp-juridico` e tag `erp-juridico-legacy-final` criadas na ponta mais completa do repositório (`ci/deploy-pull-based-watchtower`, superset de `main`).
2. `legispro` → criado do zero, PRIVATE, populado via `git clone` local de `website-juridico-karine` (preserva 100% do histórico de commits até `5d7b05e`) — nunca um `git init` do zero, nunca um novo histórico artificial.
3. `website-jur-dico-karine` → **inalterado como sistema de produção**. Recebeu apenas dois marcadores de segurança: tag `karine-production-baseline-2026-09` e branch `karine-maintenance`, ambos apontando para o commit efetivamente em produção (confirmado via histórico real de deploy no GitHub Actions, não suposição).

## Regra daqui para frente

- Trabalho de produto SaaS (multi-tenancy, Entitlements, billing, features novas do LegisPro) acontece em `legispro`, nunca mais em `website-jur-dico-karine`.
- Correções urgentes do site/sistema real da Karine (bugs em produção, hotfixes) continuam em `website-jur-dico-karine` — é o repositório que efetivamente serve a Karine hoje. `karine-maintenance` existe para isso, sem misturar com o desenvolvimento SaaS.
- `legispro-legacy` não recebe commits novos — existe só como referência/arqueologia de código quando útil (ex.: comparar uma decisão antiga).
