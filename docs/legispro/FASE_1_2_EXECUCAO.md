# FASE 1.2 — EXECUÇÃO (tenant context + isolamento multi-tenant em runtime)

> Log de execução real desta fase. Complementa `AUTH_TENANT_CONTEXT.md` (fluxo) e `TENANT_CONTEXT.md` (componente/padrão), que documentam desenho; este documento documenta a EXECUÇÃO — o que foi de fato implementado, testado e o que ficou pendente.

## 1. Estado do repositório

- **Branch**: `main`.
- **HEAD antes desta fase**: `78de42f` (Fase 1.1 — fundação multi-tenant).
- **Nenhuma migration nova** — esta fase é só código de aplicação sobre o schema que a Fase 1.1 já criou. `NÃO criar migration nesta fase sem necessidade` foi seguido à risca: nenhuma alteração em `prisma/schema.prisma`.
- **Banco usado para testes de persistência**: só o paralelo (`legispro_paralelo_db`, porta 5434) — produção/dev normal continuam intocados.

## 2. AVISO CRÍTICO DE SEQUENCIAMENTO (ler antes de considerar deploy)

O código desta fase depende de `TenantMembership` existir no banco. **Hoje só existe no paralelo.** As 11 rotas migradas (seção 4) usam `requireTenantPermission`/tenant context, que lança 403 "sem workspace ativo" para QUALQUER usuário se a tabela estiver vazia — que é o estado atual de produção e do dev normal (`karine_pg_dev`). **Este código nunca deve ser implantado antes de a migration + backfill da Fase 1.1 rodarem contra o banco real.** Login continua funcionando normalmente mesmo sem isso (a resolução de tenant no login é best-effort, nunca bloqueia) — só as 11 rotas migradas quebrariam.

## 3. Tenant Context — o que foi construído

- `src/lib/tenant/context.ts` (novo): `resolveTenantContext`, `requireTenant`, `requireTenantPermission`, `setActiveTenantCookie`/`clearActiveTenantCookie`, `TenantSelectionRequiredError`, `isPlatformAdmin`. Detalhe completo: `TENANT_CONTEXT.md`.
- **Active tenant**: 0 memberships → 403; 1 → auto-seleciona; >1 → cookie `active_tenant_id` como dica, validado contra memberships reais, senão `TenantSelectionRequiredError` (409) com a lista de opções.
- `POST /api/auth/switch-tenant` (novo): troca de tenant ativo, `tenantId` do corpo sempre revalidado contra `TenantMembership` real antes de confiar.
- `POST /api/auth/login`: ganhou resolução best-effort do tenant ativo (nunca bloqueia login).
- `POST /api/auth/logout`: limpa o cookie de tenant ativo também.
- **TENANT_ADMIN vs PLATFORM_ADMIN**: nenhuma linha de `requirePermission`/ADMIN legado foi alterada — a separação acontece por construção, porque `resolveTenantContext` só resolve tenants aos quais o usuário tem `TenantMembership` real, independente do bypass de RBAC. `isPlatformAdmin` (allowlist por variável de ambiente) projetado, não usado em nenhuma rota ainda. Detalhe: `MULTITENANCY_SECURITY.md`, seção 3.

## 4. Matriz de rotas migradas (Onda MT-1)

| Rota                                    | Método | Tenant-aware | RBAC                 | Escopo conectado                            | Status |
| --------------------------------------- | ------ | ------------ | -------------------- | ------------------------------------------- | ------ |
| `/api/painel/clientes`                  | GET    | Sim          | `clients:VIEW`       | `clientScopeWhere` (novo)                   | ✅     |
| `/api/painel/clientes`                  | POST   | Sim          | `clients:CREATE`     | —                                           | ✅     |
| `/api/painel/clientes/[id]`             | GET    | Sim          | `clients:VIEW`       | `isOwnerInScope`                            | ✅     |
| `/api/painel/clientes/[id]`             | PATCH  | Sim          | `clients:EDIT`       | `isOwnerInScope`                            | ✅     |
| `/api/painel/clientes/[id]`             | DELETE | Sim          | `clients:DELETE`     | `isOwnerInScope`                            | ✅     |
| `/api/painel/clientes/converter`        | POST   | Sim          | `clients:CREATE`     | —                                           | ✅     |
| `/api/painel/atendimentos`              | GET    | Sim          | `attendances:VIEW`   | `attendanceScopeWhere` (novo)               | ✅     |
| `/api/painel/atendimentos`              | POST   | Sim          | `attendances:CREATE` | —                                           | ✅     |
| `/api/painel/atendimentos/[id]`         | GET    | Sim          | `attendances:VIEW`   | `isOwnerInScope`                            | ✅     |
| `/api/painel/atendimentos/[id]`         | DELETE | Sim          | `attendances:DELETE` | `isOwnerInScope` (novo — antes não checava) | ✅     |
| `/api/painel/crm`                       | GET    | Sim          | `crm:VIEW`           | `leadScopeWhere` (já existia)               | ✅     |
| `/api/painel/crm/[id]`                  | GET    | Sim          | `crm:VIEW`           | `isOwnerInScope`                            | ✅     |
| `/api/painel/crm/[id]`                  | PATCH  | Sim          | `crm:EDIT`           | `isOwnerInScope`                            | ✅     |
| `/api/painel/crm/[id]/notes`            | POST   | Sim          | `crm:EDIT`           | `isOwnerInScope`                            | ✅     |
| `/api/painel/processos`                 | GET    | Sim          | `processes:VIEW`     | `processScopeWhere` (já existia)            | ✅     |
| `/api/painel/processos`                 | POST   | Sim          | `processes:CREATE`   | — (+ valida `clientId` mesmo tenant)        | ✅     |
| `/api/painel/processos/[id]`            | GET    | Sim          | `processes:VIEW`     | `isOwnerInScope`                            | ✅     |
| `/api/painel/processos/[id]`            | PATCH  | Sim          | `processes:EDIT`     | `isOwnerInScope`                            | ✅     |
| `/api/painel/processos/[id]`            | DELETE | Sim          | `processes:DELETE`   | `isOwnerInScope`                            | ✅     |
| `/api/painel/processos/[id]/protocolar` | POST   | Sim          | `processes:EDIT`     | `isOwnerInScope`                            | ✅     |

**Total**: 20 handlers HTTP em 11 arquivos de rota migrados, de 118 rotas do painel (~9%) — Onda MT-1 completa conforme planejado; MT-2/MT-3/MT-4 pendentes (ver `TENANT_CONTEXT.md`, seção 5).

## 5. Query safety — pontos que passaram a filtrar por tenantId

Todo `findMany`/`findFirst`/`count`/`create`/`update`/`delete` dos 4 domínios migrados, nos repositories:

- `src/lib/clientes/client-repository.ts`: `listClients`, `getClient`, `createClient`, `updateClient`, `countClientDependents`, `deleteClient`, `createClientFromBooking`, `createClientFromLead`.
- `src/lib/atendimentos/repository.ts`: `listAttendances`, `getAttendance`, `createAttendance` (+ valida `clientId`/`processId` mesmo tenant), `deleteAttendance`.
- `src/lib/processos/process-repository.ts`: `listProcesses` (+ 4 contadores de estatística, antes vazavam contagem cross-tenant), `getProcessDetail`, `createProcess` (+ valida `clientId` mesmo tenant), `updateProcess`, `countProcessDependents`, `deleteProcess`.
- `src/app/api/painel/crm/**`: queries diretas ao `prisma.lead`/`prisma.leadNote`, sem repository próprio — `tenantId` incluído explicitamente em cada `where`.

**Padrão de leitura por id**: sempre `findFirst({ id, tenantId })`, nunca `findUnique({ id })` sozinho — um id de outro tenant vira `null`/404, nunca 403 (não confirma existência cross-tenant).
**Padrão de update/delete**: verifica posse (`findFirst({ id, tenantId })`) antes, só então opera por `id` puro (sem TOCTOU — mesma requisição, sem concorrência entre check e ato).
**Padrão de create**: `tenantId` sempre do `TenantContext` resolvido no servidor, nunca do DTO/body — os schemas Zod dos 4 domínios nem declaram o campo, então um `tenantId` malicioso no body já seria descartado no `safeParse` mesmo antes de chegar ao repository.

## 6. Gap explícito e documentado — chamadores NÃO migrados

Dois pontos continuam chamando os repositories migrados com `tenantId: null` (comportamento IDÊNTICO ao anterior, sem filtro) — decisão deliberada de não misturar a Onda MT-1 com a Onda MT-4:

- `src/lib/atendimentos/wizard.ts` (`runAttendanceWizard`) — cria Client/Process/Attendance numa transação, chamado por `/api/painel/atendimentos/wizard`.
- `src/lib/dados/adapters/client-adapter.ts` e `process-adapter.ts` — importação/exportação em massa (Configurações).

**Risco**: nenhum hoje (single-tenant). **Precisa ser resolvido antes de um segundo tenant existir de verdade** — registrado como pendência de MT-4.

## 7. Testes

- **Antes desta fase**: 651 + 5 (skip fora do paralelo) = 656.
- **Depois**: 696 passam + 17 pulados fora do paralelo = 713 (656 + 45 mocados novos + 12 reais novos).
- **Novos testes mocados** (rodam sempre, sem DB): `scope-filters.test.ts` (+6, `clientScopeWhere`/`attendanceScopeWhere`), `context.test.ts` (16, novo), `switch-tenant/route.test.ts` (5, novo), `clientes/route.test.ts` (+2), `atendimentos/route.test.ts` (+2), `crm/route.test.ts` (+2), `crm/[id]/route.test.ts` (+1), `crm/[id]/notes/route.test.ts` (+1), `processos/route.test.ts` (3, novo), `processos/[id]/route.test.ts` (7, novo).
- **Novos testes reais contra o paralelo** (auto-skip fora dele): `mt1-cross-tenant.integration.test.ts` (12, novo) — Client GET/UPDATE/DELETE cross-tenant, Process CREATE cross-tenant via relação (`clientId` de outro tenant), Attendance CREATE cross-tenant via relação (`clientId` E `processId`), Lead isolamento direto.
- **Ajustados** (quebrados pela mudança de assinatura, corrigidos sem perder cobertura): `atendimentos/repository.test.ts`, `atendimentos/wizard.test.ts`.

## 8. Cross-tenant — resultados (Etapas 1.2N/1.2O)

Rodado contra o banco paralelo (`mt1-cross-tenant.integration.test.ts`, 12/12 PASS):

| Verificação                                                                  | Resultado                                 |
| ---------------------------------------------------------------------------- | ----------------------------------------- |
| READ cross-tenant (Client/Process/Attendance/Lead)                           | PASS — sempre `null`/404, nunca vaza dado |
| UPDATE cross-tenant (Client)                                                 | PASS — `NotFoundError`, nunca escreve     |
| DELETE cross-tenant (Client)                                                 | PASS — `NotFoundError`, nunca apaga       |
| CREATE cross-tenant via relação (Process→Client de outro tenant)             | PASS — bloqueado antes de criar           |
| CREATE cross-tenant via relação (Attendance→Client de outro tenant)          | PASS — bloqueado antes de criar           |
| CREATE cross-tenant via relação (Attendance→Process de outro tenant)         | PASS — bloqueado antes de criar           |
| Tenant com 2 memberships: cookie de outro usuário não é aceito sem pertencer | PASS (`context.test.ts`)                  |

**TENANT_ADMIN cross-tenant**: não testado com um ADMIN legado real (exigiria backfill de um segundo tenant com usuário ADMIN próprio no paralelo) — mas a prova estrutural (seção 3 acima: `resolveTenantContext` nunca depende de RBAC) cobre a garantia de que um ADMIN nunca resolve tenant ao qual não pertence, independente do bypass de permissão.

## 9. Validação da base principal

Ver relatório final da conversa para os resultados exatos (typecheck/lint/prettier/prisma validate/build/npm audit) rodados contra o código commitado.

## 10. Riscos e pendências explícitas para a próxima fase

1. **Não implantar em produção sem a migration+backfill da Fase 1.1 rodarem lá primeiro** (seção 2) — maior risco desta fase.
2. **Ondas MT-2/MT-3/MT-4 pendentes** — Financial/Agreements/Contracts/Documents, Agenda/Deadlines/Hearings/Reminders/LegalActions, Configurações/Integrações/Importações continuam exatamente como antes desta fase (sem tenant).
3. **`wizard.ts` e `dados/adapters/**`** chamam os repositories migrados com `tenantId: null` — funcional hoje, precisa migrar antes de um segundo tenant real (seção 6).
4. **`getProcessOwner`, `protocolProcess`, sub-rotas de `processos/[id]/{prazos,audiencias,honorarios,parceiros,sucumbencia}`** não tocadas — ficam para MT-2/MT-3.
5. **PLATFORM_ADMIN** projetado (`isPlatformAdmin`) mas não usado em nenhuma rota — sem UI/fluxo de suporte entre tenants ainda.
6. **`karine_pg_dev`** (dev local) segue parado desde a Fase 1.1, dado intacto, aguardando o usuário liberar a porta 5432 — sem mudança nesta fase.
