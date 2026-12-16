# Feature-074 — Teste grátis do LegisPro (espelho)

Plano completo e andamento: `docs/features/Feature-074-teste-legispro.md` no
repositório da LeadForge. A LeadForge decide oferta, teste e cobrança; o
LegisPro aplica e mostra.

## O que mudou aqui

| Etapa | Mudança                                                                                                                                                                                                                                                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 074.4 | A landing lê `trialStatus` (`on`/`off`/`unknown`). `unknown` nunca vira "90 dias" nem "sem teste". "Testar grátis por N dias" leva a `{LEADFORGE}/testar?produto=erp_juridico` só com dias confirmados; fora disso, "Ver exemplo de publicação" (`#exemplo`). |
| 074.4 | `Tenant.trialEndsAt` (migration aditiva `20261216120000_tenant_trial_ends_at_074`), gravado pela ponte; o titular vê "Teste grátis até … (horário de Brasília)" no painel inicial.                                                                            |

## Contrato da ponte

Campos opcionais do provision: `docs/legispro/MODULOS_POR_PLANO.md`
("Teste grátis (Feature-074 da LeadForge)").

## Testes de integração que já falhavam

Em banco de teste novo (`legispro_test`), 4 testes falham também na `main`,
sem as mudanças desta feature (`FeeConfiguration_kind_check` e afins):
`overview-repository` 41/25, `delete-dependents` (honorário Cascade),
`mt1-cross-tenant` (Attendance cross-tenant), `tenant-isolation` (Role com o
mesmo nome). Fora do escopo desta feature.
