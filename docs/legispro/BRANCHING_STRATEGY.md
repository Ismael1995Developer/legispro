# BRANCHING STRATEGY — LegisPro

> Fase 1.2R.

## Branches hoje

| Branch                          | Papel                                                                                                                                                                                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`                          | Base estável do produto. Reflete o histórico completo herdado de `website-jur-dico-karine` até `5d7b05e` (Fase 1.2C — relatórios financeiros tenant-safe). Não recebe commit direto de trabalho estrutural novo a partir de agora. |
| `feat/legispro-saas-foundation` | Onde a transformação SaaS (multi-tenancy, Entitlements, billing, rebranding) continua a partir de agora. Criada no mesmo commit de `main` (`5d7b05e`) — as duas divergem só a partir daqui.                                        |

## Regra

Toda mudança ESTRUTURAL de SaaS (schema multi-tenant, RBAC entre tenants, Entitlements, billing, rebranding do core) acontece em `feat/legispro-saas-foundation` (ou branches derivadas dela, ex. `feat/legispro-saas-foundation-mt3`), nunca direto em `main`. `main` só avança via merge deliberado e revisado — nunca automático, nunca por push direto.

Correções pequenas e isoladas que não sejam parte da transformação SaaS (ex.: um typo, um ajuste de lint) podem seguir o bom senso de cada situação; a regra rígida é especificamente sobre trabalho estrutural do SaaS.

## Por que não mergear ainda

`main` neste repositório é herdado de um sistema que HOJE serve produção real (a Karine, via `website-jur-dico-karine`) — mesmo estando neste repositório separado, tratamos `main` com o mesmo cuidado: só avança quando o trabalho em `feat/legispro-saas-foundation` estiver validado, testado e a decisão de merge for deliberada, não uma consequência de continuar commitando na branch errada.

## Convenção de nomes (sugerida, não enforced)

- `feat/<descrição>` — funcionalidade nova.
- `fix/<descrição>` — correção de bug.
- `chore/<descrição>` — manutenção (deps, config, docs).
- Fases numeradas do roadmap podem usar `feat/legispro-saas-foundation-<onda>` (ex.: `-mt3`, `-mt4`, `-entitlements`) para manter rastreabilidade com `PLANO_MESTRE_LEGISPRO.md`/`FASE_1_2_EXECUCAO.md`.

## Tags

Nenhuma tag de release existe ainda neste repositório — o produto não teve nenhum corte de versão formal. A primeira tag deve vir junto da primeira decisão real de "isto é uma versão", não antes.
