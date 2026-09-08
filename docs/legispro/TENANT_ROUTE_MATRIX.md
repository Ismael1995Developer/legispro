# TENANT ROUTE MATRIX — matriz mestra de isolamento

> Fase 1.2B. Matriz única e cumulativa de toda rota do painel (`/api/painel/**` + `/api/auth/**`) quanto a isolamento de tenant — atualizada a cada onda, para nunca depender de reconstruir o estado a partir de vários `FASE_1_X_EXECUCAO.md`. Fonte de verdade para "quantas rotas faltam" e "qual onda cobre o quê".

## Resumo

| Onda                                                                 | Rotas (arquivos) | Handlers HTTP | Status                                                            |
| -------------------------------------------------------------------- | ---------------- | ------------- | ----------------------------------------------------------------- |
| MT-1 — Clients/Attendances/Processes/CRM                             | 11               | 20            | ✅ Concluída (Fase 1.2)                                           |
| MT-2 — Financial/Agreements/Contracts/Documents                      | 11               | 24            | ✅ Concluída (Fase 1.2B)                                          |
| MT-3 — Agenda/Appointments/Deadlines/Hearings/Reminders/LegalActions | —                | —             | Pendente                                                          |
| MT-4 — Configurações/Integrações/Import/Export/wizard                | —                | —             | Pendente                                                          |
| Camada de relatório (dashboard/rentabilidade/parceiros/fee)          | —                | —             | Pendente, descoberta na MT-2, recomendada como próxima prioridade |
| **Total migrado**                                                    | **22**           | **44**        | **~19% de 118 rotas do painel**                                   |

## Matriz completa — rotas migradas

| Módulo      | Rota                                            | Método           | Tenant-aware                        | RBAC                                    | Escopo                 | Cross-tenant testado               | Onda |
| ----------- | ----------------------------------------------- | ---------------- | ----------------------------------- | --------------------------------------- | ---------------------- | ---------------------------------- | ---- |
| Auth        | `/api/auth/login`                               | POST             | Best-effort (nunca bloqueia)        | —                                       | —                      | —                                  | 1.2  |
| Auth        | `/api/auth/logout`                              | POST             | Limpa cookie                        | —                                       | —                      | —                                  | 1.2  |
| Auth        | `/api/auth/switch-tenant`                       | POST             | Sim (valida contra membership real) | —                                       | —                      | ✅ (`switch-tenant/route.test.ts`) | 1.2  |
| Clients     | `/api/painel/clientes`                          | GET/POST         | ✅                                  | `clients:*`                             | `clientScopeWhere`     | ✅                                 | MT-1 |
| Clients     | `/api/painel/clientes/[id]`                     | GET/PATCH/DELETE | ✅                                  | `clients:*`                             | `isOwnerInScope`       | ✅                                 | MT-1 |
| Clients     | `/api/painel/clientes/converter`                | POST             | ✅                                  | `clients:CREATE`                        | —                      | —                                  | MT-1 |
| Attendances | `/api/painel/atendimentos`                      | GET/POST         | ✅                                  | `attendances:*`                         | `attendanceScopeWhere` | ✅                                 | MT-1 |
| Attendances | `/api/painel/atendimentos/[id]`                 | GET/DELETE       | ✅                                  | `attendances:*`                         | `isOwnerInScope`       | ✅                                 | MT-1 |
| CRM         | `/api/painel/crm`                               | GET              | ✅                                  | `crm:VIEW`                              | `leadScopeWhere`       | ✅                                 | MT-1 |
| CRM         | `/api/painel/crm/[id]`                          | GET/PATCH        | ✅                                  | `crm:*`                                 | `isOwnerInScope`       | ✅                                 | MT-1 |
| CRM         | `/api/painel/crm/[id]/notes`                    | POST             | ✅                                  | `crm:EDIT`                              | `isOwnerInScope`       | ✅                                 | MT-1 |
| Processes   | `/api/painel/processos`                         | GET/POST         | ✅                                  | `processes:*`                           | `processScopeWhere`    | ✅                                 | MT-1 |
| Processes   | `/api/painel/processos/[id]`                    | GET/PATCH/DELETE | ✅                                  | `processes:*`                           | `isOwnerInScope`       | ✅                                 | MT-1 |
| Processes   | `/api/painel/processos/[id]/protocolar`         | POST             | ✅                                  | `processes:EDIT`                        | `isOwnerInScope`       | —                                  | MT-1 |
| Financial   | `/api/painel/financeiro`                        | GET/POST         | ✅                                  | `finance:*`                             | — (nunca teve escopo)  | ✅                                 | MT-2 |
| Financial   | `/api/painel/financeiro/[id]`                   | GET/PATCH/DELETE | ✅                                  | `finance:*`                             | —                      | ✅                                 | MT-2 |
| Agreements  | `/api/painel/acordos`                           | GET/POST         | ✅                                  | `agreements:*`                          | `agreementScopeWhere`  | —                                  | MT-2 |
| Agreements  | `/api/painel/acordos/[id]`                      | GET/PATCH/DELETE | ✅                                  | `agreements:*`                          | `isOwnerInScope`       | ✅                                 | MT-2 |
| Agreements  | `/api/painel/acordos/[id]/cancelar`             | POST             | ✅                                  | `agreements:EDIT`                       | `isOwnerInScope`       | —                                  | MT-2 |
| Agreements  | `/api/painel/acordos/[id]/parcelas/[parcelaId]` | PATCH            | ✅                                  | `agreements:EDIT`                       | `isOwnerInScope`       | —                                  | MT-2 |
| Contracts   | `/api/painel/contratos`                         | GET/POST         | ✅                                  | `contracts:*`                           | `contractScopeWhere`   | ✅                                 | MT-2 |
| Contracts   | `/api/painel/contratos/[id]`                    | GET/PATCH        | ✅                                  | `contracts:*`                           | `isOwnerInScope`       | —                                  | MT-2 |
| Documents   | `/api/painel/documentos`                        | GET/POST         | ✅                                  | `documents:*`                           | `documentScopeWhere`   | ✅                                 | MT-2 |
| Documents   | `/api/painel/documentos/[id]`                   | GET/DELETE       | ✅                                  | `documents:*`                           | `isOwnerInScope`       | ✅                                 | MT-2 |
| Documents   | `/api/painel/documentos/modelos`                | GET/POST         | ✅                                  | `documents:*`                           | —                      | —                                  | MT-2 |
| Documents   | `/api/painel/documentos/modelos/[id]`           | GET/PATCH/DELETE | ✅                                  | `documents:*` + `requireAdmin` (DELETE) | —                      | —                                  | MT-2 |
| Documents   | `/api/painel/documentos/modelos/[id]/duplicar`  | POST             | ✅                                  | `documents:CREATE`                      | —                      | —                                  | MT-2 |

## Pendente por onda (rotas NÃO migradas)

**MT-3** (Agenda/Appointments/Deadlines/Hearings/Reminders/LegalActions): `/api/painel/agenda/**`, `/api/painel/agendamentos/**`, `/api/painel/processos/[id]/{prazos,audiencias}/**`, `/api/painel/lembretes/**`, `/api/painel/acoes/**`.

**MT-2-continuação** (financeiro, mas sub-recursos de Processo — mais perto de MT-3 na prática): `/api/painel/processos/[id]/{honorarios,parceiros,sucumbencia}/**`.

**MT-4** (Configurações/Integrações/Import-Export): `/api/painel/configuracoes/**`, `/api/painel/dados/**` (`src/lib/dados/adapters/**`), `/api/painel/atendimentos/wizard` (`src/lib/atendimentos/wizard.ts`), `/api/painel/integracoes/**`, `/api/painel/usuarios/**`, `/api/painel/departamentos/**`, `/api/painel/cargos/**`.

**Camada de relatório** (não é rota CRUD, é leitura agregada — ver `FASE_1_2_EXECUCAO.md` seção 4.1/10): `src/lib/dashboard/repository.ts`, `dashboard/executive-repository.ts`, `rentabilidade/repository.ts`, `parceiros/repository.ts`, `processos/fee-repository.ts` e as rotas que os consomem (`/api/painel/dashboard*`, `/api/painel/financeiro/rentabilidade`).

**Não mapeadas nesta rodada** (fora do escopo de MT-1/MT-2, mapeamento pendente): cron jobs (`agenda-reminders`, `crm-retention`, syncs de Meta/Google), webhooks, APIs públicas do site (`booking`, CRM tracking, `lawyers`).
