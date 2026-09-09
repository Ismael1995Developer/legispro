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

**Total Onda MT-1**: 20 handlers HTTP em 11 arquivos de rota migrados, de 118 rotas do painel (~9%).

## 4.1 Matriz de rotas migradas (Onda MT-2 — Financial/Agreements/Contracts/Documents)

| Rota                                            | Método           | Tenant-aware | RBAC                                            | Escopo conectado                                             | Status |
| ----------------------------------------------- | ---------------- | ------------ | ----------------------------------------------- | ------------------------------------------------------------ | ------ |
| `/api/painel/financeiro`                        | GET              | Sim          | `finance:VIEW`                                  | — (Financeiro nunca teve escopo — fora de escopo desta fase) | ✅     |
| `/api/painel/financeiro`                        | POST             | Sim          | `finance:CREATE`                                | — (+ valida `clientId`/`processId` mesmo tenant)             | ✅     |
| `/api/painel/financeiro/[id]`                   | GET              | Sim          | `finance:VIEW`                                  | —                                                            | ✅     |
| `/api/painel/financeiro/[id]`                   | PATCH            | Sim          | `finance:EDIT`                                  | — (+ valida `clientId`/`processId` mesmo tenant)             | ✅     |
| `/api/painel/financeiro/[id]`                   | DELETE           | Sim          | `finance:DELETE`                                | —                                                            | ✅     |
| `/api/painel/acordos`                           | GET              | Sim          | `agreements:VIEW`                               | `agreementScopeWhere` (já existia)                           | ✅     |
| `/api/painel/acordos`                           | POST             | Sim          | `agreements:CREATE`                             | — (+ valida `clientId` mesmo tenant)                         | ✅     |
| `/api/painel/acordos/[id]`                      | GET/PATCH/DELETE | Sim          | `agreements:VIEW/EDIT/DELETE`                   | `isOwnerInScope`                                             | ✅     |
| `/api/painel/acordos/[id]/cancelar`             | POST             | Sim          | `agreements:EDIT`                               | `isOwnerInScope`                                             | ✅     |
| `/api/painel/acordos/[id]/parcelas/[parcelaId]` | PATCH            | Sim          | `agreements:EDIT`                               | `isOwnerInScope` (via acordo pai)                            | ✅     |
| `/api/painel/contratos`                         | GET              | Sim          | `contracts:VIEW`                                | `contractScopeWhere` (já existia)                            | ✅     |
| `/api/painel/contratos`                         | POST             | Sim          | `contracts:CREATE`                              | — (+ valida `clientId` mesmo tenant)                         | ✅     |
| `/api/painel/contratos/[id]`                    | GET/PATCH        | Sim          | `contracts:VIEW/EDIT`                           | `isOwnerInScope`                                             | ✅     |
| `/api/painel/documentos`                        | GET              | Sim          | `documents:VIEW`                                | `documentScopeWhere` (já existia, herda de Process)          | ✅     |
| `/api/painel/documentos`                        | POST             | Sim          | `documents:CREATE`                              | — (+ valida template/cliente/processo mesmo tenant)          | ✅     |
| `/api/painel/documentos/[id]`                   | GET/DELETE       | Sim          | `documents:VIEW/DELETE`                         | `isOwnerInScope` (herdado do Processo)                       | ✅     |
| `/api/painel/documentos/modelos`                | GET/POST         | Sim          | `documents:VIEW/CREATE`                         | —                                                            | ✅     |
| `/api/painel/documentos/modelos/[id]`           | GET/PATCH/DELETE | Sim          | `documents:VIEW/EDIT` + `requireAdmin` (DELETE) | —                                                            | ✅     |
| `/api/painel/documentos/modelos/[id]/duplicar`  | POST             | Sim          | `documents:CREATE`                              | —                                                            | ✅     |

**Total Onda MT-2**: 24 handlers HTTP em 11 arquivos de rota migrados.

## 4.2 Matriz de rotas migradas (Onda MT-2-continuação + Camada de Relatório — Fase 1.2C)

Fechamento do gap explícito da seção 4.1/10 da rodada anterior: **relatórios, dashboards e indicadores financeiros** — até aqui, CRUD estava tenant-safe mas SUM/COUNT/AVG/GROUP BY/dashboard/rentabilidade/honorários agregavam dado de todos os tenants.

| Rota                                                                | Método       | Tenant-aware | RBAC                   | Escopo/observação                                                                                     | Status |
| ------------------------------------------------------------------- | ------------ | ------------ | ---------------------- | ----------------------------------------------------------------------------------------------------- | ------ |
| `/api/painel/dashboard`                                             | GET          | Sim          | `dashboard:VIEW`       | 23 queries no `Promise.all` (`getDashboard`)                                                          | ✅     |
| `/api/painel/dashboard/executivo`                                   | GET          | Sim          | `dashboard:VIEW`       | `getExecutiveDashboard` (financeiro + comercial + séries + estimativa)                                | ✅     |
| `/api/painel/processos/[id]/honorarios`                             | GET/POST     | Sim          | `processes:VIEW/EDIT`  | `assertProcessTenant` exportado de `fee-repository.ts`                                                | ✅     |
| `/api/painel/processos/[id]/honorarios/[feeId]`                     | PATCH/DELETE | Sim          | `processes:EDIT`       | idem                                                                                                  | ✅     |
| `/api/painel/processos/[id]/sucumbencia`                            | GET/PUT      | Sim          | `processes:VIEW/EDIT`  | idem                                                                                                  | ✅     |
| `/api/painel/advogados-parceiros`                                   | GET/POST     | Sim          | `partners:VIEW/CREATE` | `listLawyers`/`createLawyer`                                                                          | ✅     |
| `/api/painel/advogados-parceiros/[id]`                              | PATCH        | Sim          | `partners:EDIT`        | `findFirst({ id, tenantId })`, antes `findUnique` cru                                                 | ✅     |
| `/api/painel/processos/[id]/parceiros`                              | GET/POST     | Sim          | `processes:VIEW/EDIT`  | valida Process E Lawyer do MESMO tenant ao criar vínculo                                              | ✅     |
| `/api/painel/processos/[id]/parceiros/[partnerId]`                  | PATCH/DELETE | Sim          | `processes:EDIT`       | —                                                                                                     | ✅     |
| `/api/painel/processos/[id]/parceiros/[partnerId]/repasses`         | POST         | Sim          | `processes:EDIT`       | `FinancialEntry` criada já com `tenantId`                                                             | ✅     |
| `/api/painel/rentabilidade/resumo`                                  | GET          | Sim          | `profitability:VIEW`   | `getProfitabilitySummary`+`getRevenueSeries`                                                          | ✅     |
| `/api/painel/rentabilidade/clientes`                                | GET          | Sim          | `profitability:VIEW`   | `getClientProfitability`                                                                              | ✅     |
| `/api/painel/rentabilidade/clientes/[id]`                           | GET          | Sim          | `profitability:VIEW`   | **IDOR corrigido**: `findUnique(id)` → `findFirst({ id, tenantId })`                                  | ✅     |
| `/api/painel/rentabilidade/processos`                               | GET          | Sim          | `profitability:VIEW`   | `getProcessProfitability`                                                                             | ✅     |
| `/api/painel/rentabilidade/processos/[id]`                          | GET          | Sim          | `profitability:VIEW`   | **IDOR corrigido**: idem + `ClientCaseReceipt` HERDA via `client.tenantId`                            | ✅     |
| `/api/painel/rentabilidade/canais`                                  | GET          | Sim          | `profitability:VIEW`   | `getChannelPerformance`                                                                               | ✅     |
| `/api/painel/rentabilidade/marketing/meta/campanhas`                | GET          | Sim          | `profitability:VIEW`   | `getMetaCampaignPerformance`                                                                          | ✅     |
| `/api/painel/rentabilidade/marketing/meta/campanhas/[id]/drilldown` | GET          | Sim          | `profitability:VIEW`   | **IDOR corrigido**: `marketingCampaign.findUnique(id)` → `findFirst({ id, adAccount: { tenantId } })` | ✅     |
| `/api/painel/rentabilidade/origem-leads`                            | GET          | Sim          | `profitability:VIEW`   | `getLeadSourcePerformance`+`getAcquisitionFunnel`                                                     | ✅     |
| `/api/painel/rentabilidade/qualidade-dados`                         | GET          | Sim          | `profitability:VIEW`   | `getDataQuality`                                                                                      | ✅     |
| `/api/painel/rentabilidade/marketing`                               | GET/POST     | Sim          | `profitability:VIEW`   | CRUD de `MarketingInvestment` — não tinha NENHUM filtro de tenant antes                               | ✅     |
| `/api/painel/rentabilidade/marketing/[id]`                          | PATCH/DELETE | Sim          | `profitability:VIEW`   | **IDOR corrigido**: `findUnique(id)` → `findFirst({ id, tenantId })`                                  | ✅     |
| `/api/painel/rentabilidade/exportar/clientes`                       | GET          | Sim          | `profitability:VIEW`   | XLSX — mesma query do card, sem divergência                                                           | ✅     |
| `/api/painel/rentabilidade/exportar/marketing`                      | GET          | Sim          | `profitability:VIEW`   | idem                                                                                                  | ✅     |
| `/api/painel/rentabilidade/exportar/processos`                      | GET          | Sim          | `profitability:VIEW`   | idem                                                                                                  | ✅     |

**Total Onda 1.2C**: 33 handlers HTTP em 25 arquivos de rota migrados.

**Total acumulado (MT-1+MT-2+1.2C)**: 77 handlers HTTP em 47 arquivos de rota, de 118 rotas do painel (~40%) — MT-3/MT-4 pendentes (ver `TENANT_CONTEXT.md`, seção 5).

### Achados desta rodada — IDORs reais (não só gap de agregação)

Além do risco de agregação cross-tenant (o motivo original desta fase), 4 IDORs individuais reais foram encontrados e corrigidos — todos usavam `findUnique({ id })` com um id vindo direto de parâmetro de rota, sem checar tenant nenhum:

1. `getClientProfitabilityDetail` (`rentabilidade/repository.ts`) — `client.findUnique({ id: clientId })`.
2. `getProcessProfitabilityDetail` (`rentabilidade/repository.ts`) — `process.findUnique({ id: processId })`.
3. `getMetaCampaignDrillDown` (`marketing/meta-campaign-drilldown.ts`) — `marketingCampaign.findUnique({ id: campaignId })`.
4. `updateMarketingInvestment`/`deleteMarketingInvestment` (`marketing/repository.ts`) — `marketingInvestment.findUnique({ id })`.

Todos corrigidos para `findFirst({ id, tenantId })` (ou relação equivalente), seguindo o mesmo padrão já estabelecido nas ondas MT-1/MT-2 (seção 5).

### Bug de correção evitado durante a implementação

`processFilter` (o helper mais reaproveitado do arquivo) passou a sempre incluir `tenantId` no `where` de `Process` — mas ao aplicar isso incondicionalmente como relação `process: {...}` em `FinancialEntry` (relação OPCIONAL, `processId` pode ser `null` em despesa administrativa), o isolamento por tenant teria alterado resultado de negócio (excluiria toda despesa sem processo). Corrigido com uma flag `hasProcessFilter`: o `where.process` só entra quando existe filtro de NEGÓCIO de processo; o isolamento de tenant em si usa o campo `tenantId` direto de `FinancialEntry`, que já existe e é obrigatório. Documentado em `FINANCIAL_METRICS_CATALOG.md` seção 8.

**Novo catálogo**: `FINANCIAL_METRICS_CATALOG.md` — todo indicador financeiro mapeado (Nome, Definição, Models, Filtros, Tenant strategy, Query source, Drill-down futuro), para que um drill-down futuro reaproveite a MESMA query do card, nunca uma paralela que possa divergir.

### Regra financeira preservada (explícita nesta fase)

Nenhum cálculo, valor, regra de parcelamento/baixa, rentabilidade ou tipo `Decimal` foi alterado — só isolamento de tenant foi adicionado. `finance-repository.ts`, `acordos/repository.ts` e `contracts/repository.ts` tiveram exclusivamente: parâmetro `tenantId` novo, filtro em `where`, validação cross-tenant em relações (`clientId`/`processId`) — a lógica de `computeEntryStatus`, `generateInstallments`, `officeRevenueAmount`, `computeAgreementStatus`/`computeAgreementAggregateStatus`, BUG-006 (delete condicional atômico) e BUG-013 (transação única) permanece byte-a-byte a mesma.

### Aggregates — o que ficou tenant-safe nesta fase e o que NÃO foi tocado

`computeSummary` (resumo de caixa do Financeiro) e `installmentGroupSummaries` (agrupamento de parcelas) agora sempre recebem `tenantId` e o incluem em toda `aggregate`/`groupBy`/`count` — antes vazariam soma cross-tenant. `listAgreements`/`buildTotalsWhere` (indicadores de Acordos) idem.

**NÃO tocado nesta fase (1.2B)** (gap novo, descoberto durante o mapeamento, registrado explicitamente — nenhum destes é rota migrada, nenhum foi lido em detalhe): `src/lib/dashboard/repository.ts`, `src/lib/dashboard/executive-repository.ts`, `src/lib/rentabilidade/repository.ts` (1395 linhas), `src/lib/parceiros/repository.ts`, `src/lib/processos/fee-repository.ts` — todos consultam `FinancialEntry`/`Agreement` diretamente para montar dashboards/relatórios/rentabilidade, fora do escopo desta rodada (que cobriu CRUD, não a camada de relatório). **Risco explícito**: com um segundo tenant real, esses relatórios veriam dados de todos os tenants misturados. Ver seção 10.

**Gap FECHADO na Fase 1.2C** (seção 4.2): todos os 5 arquivos acima, mais `src/lib/marketing/repository.ts` e `src/lib/marketing/meta-campaign-drilldown.ts` (achados durante o mapeamento desta rodada, mesma classe de problema), estão tenant-safe.

## 4.3 Matriz de rotas migradas (Onda MT-3 — Agenda/Appointments/Deadlines/Hearings/AgendaEvent/LegalActions/Kanban/Reminders — Fase 1.2D)

Domínio operacional jurídico completo: 15 arquivos de rota + 1 cron, 29 handlers HTTP. Matriz linha a linha em `TENANT_ROUTE_MATRIX.md`; achados de segurança (IDORs reais corrigidos, gaps documentados do Google Agenda/notificações) em `MT3_AGENDA_SECURITY.md` — não duplicados aqui.

**Resumo do que mudou**:

- `src/lib/processos/process-repository.ts` — `ensureProcess`/`getProcessOwner`/`addDeadline`/`updateDeadline`/`getDeadlineOwner`/`deleteDeadline`/`addHearing`/`getHearingOwner`/`updateHearing`/`deleteHearing`/`protocolProcess` — todas recebiam `processId` cru sem checar tenant; agora exigem `tenantId`.
- `src/lib/agenda/repository.ts` (`getAgenda`) — antes buscava as 4-5 fontes (Deadline/Hearing/Booking/AgendaEvent/Google) globalmente e só filtrava por `clientId` em JS no fim; agora cada fonte é filtrada por `tenantId` na própria query.
- `src/lib/agenda/kanban-repository.ts` (`getKanbanItems`/`moveKanbanItem`) — `moveKanbanItem` fazia `update({ where: { id } })` cru para prazo/audiência/agendamento, sem checar tenant NEM existência; virou `updateMany` com `where` de tenant + checagem de `count`.
- `src/lib/agenda/agenda-event-repository.ts` — CRUD de `AgendaEvent` inteiro sem tenant; `updateAgendaEventStatus` (usada pelo Kanban) fazia `update` cru sem nenhuma checagem. Validação nova (`assertSameTenantRelations`): `Client`/`Process` vinculados precisam ser do mesmo tenant.
- `src/lib/agenda/google-shadow.ts` (`upsertGoogleShadow`) — a linha "sombra" local de um evento nativo do Google agora sempre recebe `tenantId` na criação.
- `src/lib/agenda/reminder-repository.ts` (`sweepDueReminders`, cron) — a varredura de lembretes vencidos era GLOBAL (`prisma.reminder.findMany` sem filtro); `Reminder` não tem `tenantId` próprio (é polimórfico: 4 FKs opcionais para Deadline/Hearing/Booking/AgendaEvent) — filtrado via `OR` nas 4 relações. A rota do cron (`/api/cron/agenda-reminders`) agora lista `Tenant` ACTIVE e chama a varredura uma vez por tenant.
- `src/lib/reminders/repository.ts` (EntityReminder) — arquivo inteiro sem tenant; `snoozeReminder`/`resolveReminder` usavam `findUnique({ id })` cru (IDOR).
- `src/lib/acoes/repository.ts` (LegalAction/LegalActionStage) — arquivo inteiro sem tenant; `assertRelations` nova garante que Client/Process/Stage vinculados são do mesmo tenant; `createLegalAction`'s lookup da etapa "NOVA" e `protocolProcess`'s lookup da etapa "PROTOCOLADA" (em `process-repository.ts`) tinham o MESMO risco (`LegalActionStage` é catálogo por tenant, `findFirst` sem `tenantId` podia pegar a etapa de outro tenant).
- `src/app/api/painel/agendamentos/[id]/route.ts` — PATCH/DELETE de `Booking` liam/escreviam via Prisma direto na rota (sem repository), `findUnique`/`update`/`delete` cru — agora `findFirst({ id, tenantId })` antes de qualquer mutação.

**Gaps documentados, não corrigidos nesta fase** (ver `MT3_AGENDA_SECURITY.md` para o detalhe e a justificativa de escopo): conexão OAuth do Google Agenda (`Setting`) continua GLOBAL, não por tenant; destinatário de e-mail "escritório" (`OFFICE_EMAIL`) idem; `LegalAction.documents` (`GeneratedDocument`) conectado sem validar tenant (model tem `clientId`/`processId` ambos opcionais, mais complexo de resolver — fica para quando Documentos for revisitado). **Atualização Fase 1.2E**: o gap do Google Agenda foi fechado — ver 4.4. **Atualização Fase 1.2G**: o gap do `LegalAction.documents` foi fechado — ver seção 12.

## 4.4 Fechamento do isolamento multi-tenant — Configurações/Integrações/Import-Export/APIs públicas/Usuários (Onda MT-4 — Fase 1.2E)

Última onda de CRUD pendente listada na seção 10 item 12. Detalhe completo (matriz, achados, gap estrutural documentado, decisões de escopo) em `MT4_INTEGRATIONS_SECURITY.md`; estratégia de tenant sem sessão (rotas públicas) em `PUBLIC_TENANT_RESOLUTION.md` — não duplicados aqui, só o resumo:

- **Wizard + Adapters + Import/Export** (`atendimentos/wizard.ts`, `dados/adapters/**`, `dados/{row-processor,batch-runner,full-import,rollback,export-queries,workbook}.ts`, 20 rotas de `/api/painel/dados/**`): `tenantId` obrigatório em toda a cadeia — a assinatura de `EntityAdapter` mudou para tornar impossível compilar um adapter novo que esqueça o tenant. Achado crítico: `export-queries.ts` (`findClientIdsForExport`/`findProcessIdsForExport`/`findAgreementIdsForExport`) era 100% global — uma exportação de qualquer tenant devolvia TODOS os registros de TODOS os tenants.
- **Usuários/Cargos/Departamentos** — achado mais grave desta fase: `/api/painel/usuarios/**`/`cargos/**`/`departamentos/**` não tinham NENHUMA camada de tenant (só RBAC de recurso) — um TenantAdmin conseguia ver/editar/resetar senha/revogar sessões/EXCLUIR usuários de outro tenant, e atribuir cargo de outro tenant. `assertUserInTenant` novo fecha isso; `createUser` agora também grava a `TenantMembership` do usuário novo (sem isso, nascia sem tenant nenhum).
- **Google Agenda** — gap documentado em MT-3 **resolvido de verdade** nesta fase, sem migração nova: `Setting` já tinha `tenantId` no schema desde a Fase 1.1, só o código (`settings.ts`, `google.ts`, `google-sync.ts`, incluindo o estado assinado do OAuth) nunca tinha sido migrado. Achado adicional: `google-sync.ts` buscava Deadline/Hearing/Booking por `id` cru antes de sincronizar/remover no Google (IDOR).
- **DJEN** — mesmo mecanismo do Google Agenda (`Setting` por tenant); `publicacoes` route também passou a cruzar número de processo só com `Process` do mesmo tenant.
- **APIs públicas** (`website/booking`, `website/availability`, `lawyers`, `crm/track`) — nova estratégia `resolvePublicTenant` (domínio → tenant via `Tenant.branding.domains`, já existente no schema) — ver `PUBLIC_TENANT_RESOLUTION.md`. Achado crítico: booking público aceitava QUALQUER advogado `bookable` do sistema inteiro, de qualquer tenant.
- **Meta/Marketing**: classificado GLOBAL PLATFORM deliberadamente (credenciais em env var, uma conexão para toda a instalação) — não é um gap desta fase, é o estado atual documentado; corrigi-lo exigiria implementar OAuth self-service do Meta, fora do escopo autorizado.
- **`DataImportBatch`/`DataExportBatch`**: único gap estrutural que sobrou — não têm `tenantId` no schema (schema atual/proposto/migration/backfill/risco/rollback documentados em `MT4_INTEGRATIONS_SECURITY.md` seção 5, não aplicados). Mitigação interina: só aceita um lote se o CRIADOR for membro do tenant da requisição.
- **Achados adicionais fora da lista original de rotas**: `advogados`, `usuarios/basico`, `partes-contrarias`, `tags` — usavam `requireAuth()`/`requireStaff()` (não capturados pela busca inicial por `requirePermission`), globais, corrigidos.
- **Webhooks**: nenhum endpoint existe no código hoje — mapeado como N/A.
- **Cron**: `crm-retention` não foi tocado nesta fase (fora da lista de rotas migradas) — fica pendente de auditoria numa rodada futura.

## 5. Query safety — pontos que passaram a filtrar por tenantId

Todo `findMany`/`findFirst`/`count`/`create`/`update`/`delete` dos 4 domínios migrados, nos repositories:

- `src/lib/clientes/client-repository.ts`: `listClients`, `getClient`, `createClient`, `updateClient`, `countClientDependents`, `deleteClient`, `createClientFromBooking`, `createClientFromLead`.
- `src/lib/atendimentos/repository.ts`: `listAttendances`, `getAttendance`, `createAttendance` (+ valida `clientId`/`processId` mesmo tenant), `deleteAttendance`.
- `src/lib/processos/process-repository.ts`: `listProcesses` (+ 4 contadores de estatística, antes vazavam contagem cross-tenant), `getProcessDetail`, `createProcess` (+ valida `clientId` mesmo tenant), `updateProcess`, `countProcessDependents`, `deleteProcess`.
- `src/app/api/painel/crm/**`: queries diretas ao `prisma.lead`/`prisma.leadNote`, sem repository próprio — `tenantId` incluído explicitamente em cada `where`.

**Padrão de leitura por id**: sempre `findFirst({ id, tenantId })`, nunca `findUnique({ id })` sozinho — um id de outro tenant vira `null`/404, nunca 403 (não confirma existência cross-tenant).
**Padrão de update/delete**: verifica posse (`findFirst({ id, tenantId })`) antes, só então opera por `id` puro (sem TOCTOU — mesma requisição, sem concorrência entre check e ato).
**Padrão de create**: `tenantId` sempre do `TenantContext` resolvido no servidor, nunca do DTO/body — os schemas Zod dos 4 domínios nem declaram o campo, então um `tenantId` malicioso no body já seria descartado no `safeParse` mesmo antes de chegar ao repository.

## 6. Inventário completo de `tenantId: null` (Fase 1.2B — busca exaustiva)

Toda ocorrência de `tenantId: null` no repositório, classificada conforme pedido — `LEGACY MIGRATION` (rota real, ainda não migrada, migrar antes de um 2º tenant), `TEST ONLY` (nunca roda em produção/request path), `GLOBAL RESOURCE` (não se aplica — nenhuma ocorrência é global) ou `BUG` (nenhuma encontrada):

| Arquivo                                                    | Chamada                                                           | Classificação    | Motivo                                                                                                                               |
| ---------------------------------------------------------- | ----------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `src/lib/atendimentos/wizard.ts:127,145,163,179`           | `createClient`/`createProcess`/`createEntries`/`createAttendance` | LEGACY MIGRATION | Wizard de atendimento (`/api/painel/atendimentos/wizard`) — rota real, ainda não migrada (Onda MT-4)                                 |
| `src/lib/dados/adapters/client-adapter.ts` (5 chamadas)    | `create`/`update`/`getById`/`countDependents`/`remove`            | LEGACY MIGRATION | Importação/exportação em massa (Configurações) — Onda MT-4                                                                           |
| `src/lib/dados/adapters/process-adapter.ts` (5 chamadas)   | idem                                                              | LEGACY MIGRATION | idem                                                                                                                                 |
| `src/lib/dados/adapters/agreement-adapter.ts` (4 chamadas) | idem                                                              | LEGACY MIGRATION | idem                                                                                                                                 |
| `prisma/seed-demo.ts:920,939`                              | `createAgreement`/`updateAgreementInstallment`                    | TEST ONLY        | Script de seed de demonstração local — nunca importado pela aplicação, nunca roda em produção, não é acionável por nenhuma rota HTTP |

**Zero ocorrências classificadas como BUG** — todo `tenantId: null` encontrado é uma decisão deliberada e documentada de não misturar a onda MT-1/MT-2 com o trabalho de MT-4 (wizard + importação/exportação), nunca um esquecimento. **Nenhuma rota migrada nesta fase (MT-1 ou MT-2) passa `null` em nenhum caminho de execução normal** — a busca acima é exaustiva (`grep` por `null,`/`, null)` em todo `src/`+`prisma/`, revisado um por um).

**Reconfirmado na Fase 1.2D (MT-3)**: busca exaustiva por `tenantId: null`/`tenantId ?? null` em `src/lib/agenda/**`, `src/lib/acoes/**`, `src/lib/reminders/**`, `src/lib/processos/**` — zero ocorrências. Todo `create`/`upsert` novo desta onda (`AgendaEvent`, `LegalAction`, `LegalActionStage`, `EntityReminder`) recebe `tenantId` explícito.

**Risco**: nenhum hoje (single-tenant). **Precisa ser resolvido antes de um segundo tenant existir de verdade.**

## 7. Testes

- **Antes da Onda MT-1**: 651 + 5 (skip fora do paralelo) = 656.
- **Depois da Onda MT-1**: 696 + 17 = 713.
- **Depois da Onda MT-2 (Fase 1.2B)**: 705 + 29 = 734 (+9 mocados, +12 reais MT-2, +5 reais TENANT_ADMIN — ver abaixo).
- **Novos testes mocados MT-2**: `acordos/repository.test.ts` (+1), `acordos/route.test.ts` (+2), `acordos/[id]/route.test.ts` (+1), `contratos/route.test.ts` (+1), `contratos/[id]/route.test.ts` (+1), `financeiro/route.test.ts` (+2, incl. `Fase 1.2O` cross-tenant via relação), `financeiro/finance-repository.test.ts` (+2), `documentos/[id]/route.test.ts` (+1).
- **Novos testes reais contra o paralelo**: `mt2-cross-tenant.integration.test.ts` (12, novo) — FinancialEntry/Agreement/Contract/Document GET/UPDATE/DELETE/CREATE cross-tenant; `tenant-admin-real.integration.test.ts` (5, novo) — fecha o gap "TENANT_ADMIN real" (seção 8).
- **Ajustados**: `contracts/repository.test.ts` (sem mudança de cobertura, só confirmado que não testa `signContract`/`getContract` diretamente), `atendimentos/wizard.test.ts` (assinatura de `createEntries`).
- **Depois da Fase 1.2C**: 739 → 742 (+3 novos, todos mocados — assertam que TODA chamada Prisma nas funções alteradas carrega `tenantId`): `dashboard/repository.test.ts` (+1, `"toda query (findMany + aggregate) é filtrada por tenantId"`), `dashboard/executive-repository.test.ts` (+1, `"toda contagem é filtrada por tenantId"`), `rentabilidade/repository-meta.test.ts` (+1, `"toda query é filtrada por tenantId"`). Nenhum teste existente removido; suíte completa: 708 passed + 34 skipped = 742.
- **Testes reais contra o paralelo desta fase**: não criados nesta rodada — a suíte mocada cobre a garantia de `tenantId` em toda query alterada; ver seção 10 para o pendente de testes de cenário real (Tenant A/B com valores financeiros) contra `legispro_paralelo_db`.
- **Depois da Fase 1.2D (MT-3)**: 751 → 765 (+14): 1 mocado (`agenda/kanban/route.test.ts`, `"busca de responsável sempre filtrada por tenant (anti-IDOR)"`) + 13 reais contra o paralelo (`mt3-agenda-cross-tenant.integration.test.ts`, seção 8). Nenhum teste existente removido. 6 arquivos de teste de rota existentes (`acoes/route.test.ts`, `agenda/eventos/[id]/route.test.ts`, `agenda/kanban/route.test.ts`, `agendamentos/[id]/route.test.ts`, `lembretes/[id]/route.test.ts`, `lembretes/route.test.ts`) migrados do mock de `requirePermission` para `requireTenantPermission`, mesmo padrão de `processos/[id]/route.test.ts` — sem perda de cobertura, todas as asserções de escopo/RBAC preservadas.
- **Depois da Fase 1.2E (MT-4)**: 765 → 773 (+8, todos mocados): `settings.test.ts` (+5, novo — isolamento por tenant no primitivo `Setting`) e `users/repository.test.ts` (+3, novo — `resetUserPassword`/`revokeUserSessions`/`deleteUser` rejeitam um `id` de outro tenant). Nenhum teste existente removido. Achado à parte desta rodada: a checagem de CI (commit `232199f`) revelou que o pipeline vinha falhando desde a Fase 1.2R por falta de `DATABASE_URL` no ambiente do GitHub Actions, e que 2 arquivos de teste (`acoes/[id]/route.test.ts`, `agenda/route.test.ts`) mockavam o módulo errado (`@/lib/auth` em vez de `@/lib/tenant/context`) — só "passavam" localmente porque o `.env` apontava para um banco paralelo real alcançável; corrigido e confirmado com CI verde antes de iniciar o MT-4 (commit `8044a65`).

## 8. Cross-tenant — resultados (Etapas 1.2N/1.2O, MT-1 + MT-2)

Onda MT-1 (`mt1-cross-tenant.integration.test.ts`, 12/12 PASS):

| Verificação                                                                  | Resultado                                 |
| ---------------------------------------------------------------------------- | ----------------------------------------- |
| READ cross-tenant (Client/Process/Attendance/Lead)                           | PASS — sempre `null`/404, nunca vaza dado |
| UPDATE cross-tenant (Client)                                                 | PASS — `NotFoundError`, nunca escreve     |
| DELETE cross-tenant (Client)                                                 | PASS — `NotFoundError`, nunca apaga       |
| CREATE cross-tenant via relação (Process→Client, Attendance→Client/Process)  | PASS — bloqueado antes de criar           |
| Tenant com 2 memberships: cookie de outro usuário não é aceito sem pertencer | PASS (`context.test.ts`)                  |

Onda MT-2 (`mt2-cross-tenant.integration.test.ts`, 12/12 PASS):

| Verificação                                                                                                    | Resultado                                           |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| READ cross-tenant (FinancialEntry/Agreement/Contract/DocumentTemplate/GeneratedDocument)                       | PASS — sempre `null`, nunca vaza dado               |
| UPDATE cross-tenant (FinancialEntry)                                                                           | PASS — `FinanceError`, nunca escreve                |
| DELETE cross-tenant (FinancialEntry/Agreement)                                                                 | PASS — `FinanceError`/`AgreementError`, nunca apaga |
| CREATE cross-tenant via relação (FinancialEntry/Agreement/Contract/GeneratedDocument → Client de outro tenant) | PASS — bloqueado antes de criar                     |

**TENANT_ADMIN cross-tenant — gap FECHADO nesta rodada** (`tenant-admin-real.integration.test.ts`, 5/5 PASS): criado um usuário `role: "ADMIN"` (bypass legado de RBAC) com `TenantMembership` **só** no Tenant B sintético. Provado com dados reais do tenant Karine (pré-existentes do backfill da Fase 1.1) que esse ADMIN:

```
✓ resolveTenantContext resolve para o SEU tenant (B), nunca Karine.
✓ Enxerga Client do próprio tenant (B) normalmente.
✓ NÃO enxerga Client de Karine (null), mesmo sendo ADMIN.
✓ NÃO enxerga FinancialEntry de Karine (null), mesmo sendo ADMIN.
✓ NÃO enxerga Agreement de Karine (null), mesmo sendo ADMIN.
```

Isso substitui a prova só estrutural da rodada anterior por uma prova empírica: o bypass de RBAC do ADMIN legado nunca alcança dados de um tenant ao qual ele não pertence.

**Fase 1.2C — relatórios/dashboards/indicadores financeiros** (`financial-reports-cross-tenant.integration.test.ts`, 9/9 PASS): cenário real do prompt — Tenant A (Receita 10.000, Despesa 2.000) e Tenant B (Receita 50.000, Despesa 20.000), ambos sintéticos, criados/limpos pelo próprio teste:

```
✓ Dashboard (computeDashboardFinance) Tenant A: recebido=10.000, saldo=8.000 — nunca 60.000/38.000.
✓ Dashboard (computeDashboardFinance) Tenant B: recebido=50.000, saldo=30.000.
✓ Rentabilidade (getProfitabilitySummary) Tenant A: receita=10.000, despesas=2.000, resultado=8.000.
✓ Rentabilidade (getProfitabilitySummary) Tenant B: receita=50.000, despesas=20.000, resultado=30.000.
✓ CROSS TENANT AGGREGATE: a soma matemática (60.000) existe, mas nunca aparece dentro do resultado de nenhum dos dois tenants.
✓ DRILLDOWN CONSISTENCY: SUM(getClientProfitability.receita) do Tenant A === getProfitabilitySummary.receita do Tenant A (10.000).
✓ Drilldown do Tenant A não contém nenhuma linha do cliente do Tenant B.
✓ Filtro combinado (tenant + clientId de outro tenant): resultado zerado, nunca vaza dado do outro tenant.
✓ Filtro combinado (tenant + clientId do próprio tenant): funciona normalmente.
```

**Fase 1.2D — Agenda/Appointments/Deadlines/Hearings/LegalActions/Reminders** (`mt3-agenda-cross-tenant.integration.test.ts`, 13/13 PASS): Tenant A e Tenant B sintéticos, com Client/Process/Deadline/Hearing/Booking/LegalActionStage próprios:

```
✓ addDeadline/addHearing: Tenant A não cria prazo/audiência em Process do Tenant B (BLOCK).
✓ getDeadlineOwner/updateDeadline/deleteDeadline/getHearingOwner/updateHearing: Tenant A não enxerga nem altera prazo/audiência do Tenant B (BLOCK), dado do Tenant B intacto depois.
✓ getAgenda(Tenant A) e getKanbanItems(Tenant A) não contêm nenhum item do Tenant B.
✓ moveKanbanItem: Tenant A não move prazo do Tenant B (BLOCK), status do Tenant B intacto.
✓ createAgendaEvent: Tenant A não vincula Client do Tenant B (BLOCK, AgendaEventError).
✓ createLegalAction: Tenant A não vincula Client nem Process do Tenant B (BLOCK, LegalActionError).
✓ LegalAction CRUD tenant-safe: cria em A, some da listagem/leitura de B, moveLegalAction de B rejeitado.
✓ createReminder/resolveReminder (EntityReminder): Tenant B não resolve lembrete do Tenant A (BLOCK).
✓ sweepDueReminders(Tenant A): lembrete vencido do Tenant B continua PENDING, nunca processado pela varredura de A.
```

Detalhe completo (matriz de rotas, IDORs corrigidos, gaps documentados) em `MT3_AGENDA_SECURITY.md`.

## 9. Validação da base principal

Ver relatório final da conversa para os resultados exatos (typecheck/lint/prettier/prisma validate/build/npm audit) rodados contra o código commitado.

## 10. Riscos e pendências explícitas para a próxima fase

1. **Não implantar em produção sem a migration+backfill da Fase 1.1 rodarem lá primeiro** (seção 2) — maior risco de todas as fases, ainda de pé.
2. ~~**Camada de relatório/dashboard financeiro NÃO é tenant-safe**~~ — **RESOLVIDO na Fase 1.2C** (seção 4.2): `dashboard/repository.ts`, `dashboard/executive-repository.ts`, `rentabilidade/repository.ts`, `parceiros/repository.ts`, `processos/fee-repository.ts`, `marketing/repository.ts` e `marketing/meta-campaign-drilldown.ts` agora filtram por tenant em toda query, com prova real contra o banco paralelo (seção 8).
3. ~~**Ondas MT-3/MT-4 pendentes**~~ — **MT-3 RESOLVIDO na Fase 1.2D** (seção 4.3), **MT-4 RESOLVIDO na Fase 1.2E** (seção 4.4): Configurações/Integrações/Importações/wizard/APIs públicas agora tenant-safe. Webhooks mapeados como N/A (nenhum existe no código); APIs públicas (booking/CRM tracking/lawyers) resolvidas via `PUBLIC_TENANT_RESOLUTION.md`.
4. ~~**`wizard.ts` e `dados/adapters/**`chamam os repositories com`tenantId: null`\*\*~~ — **RESOLVIDO na Fase 1.2E** (seção 4.4/`MT4_INTEGRATIONS_SECURITY.md`).
5. ~~**sub-rotas de `processos/[id]/{honorarios,parceiros,sucumbencia}`**~~ — **RESOLVIDO na Fase 1.2C**. ~~`processos/[id]/{prazos,audiencias}`~~ — **RESOLVIDO na Fase 1.2D** (seção 4.3).
6. **PLATFORM_ADMIN** projetado (`isPlatformAdmin`) mas não usado em nenhuma rota — sem UI/fluxo de suporte entre tenants ainda. Não implementar impersonation/session support nesta fase seguinte a menos que vire necessidade real — manter como hook mínimo.
7. **Drill-down financeiro (UX)**: os repositories de rentabilidade/dashboard já expõem, para cada indicador, a query que um drill-down clicável reaproveitaria (`FINANCIAL_METRICS_CATALOG.md`) — mas nenhuma UI de drill-down nova foi implementada nesta fase (fora de escopo, por decisão explícita do prompt). Próxima prioridade de produto quando houver necessidade real.
8. **Testes reais de cenário financeiro** cobrem Dashboard e Rentabilidade (resumo + por cliente); não cobrem Honorários/Sucumbência/Parceiros nem Marketing/Meta contra o banco paralelo com dados reais — a suíte mocada (item 4 da seção 7) garante `tenantId` em toda query dessas áreas, mas não um cenário Tenant A/B ponta a ponta como o de Dashboard/Rentabilidade. Considerar para uma próxima rodada se o produto expandir esses módulos.
9. **`karine_pg_dev`** (dev local) segue parado desde a Fase 1.1, dado intacto, aguardando o usuário liberar a porta 5432 — sem mudança nesta fase.
10. ~~**Google Agenda (OAuth/`Setting`) e destinatário de notificação (`OFFICE_EMAIL`) continuam GLOBAIS**~~ — **RESOLVIDO na Fase 1.2E** (seção 4.4/`MT4_INTEGRATIONS_SECURITY.md` seção 4): `Setting` já tinha `tenantId` no schema desde a Fase 1.1, migrado agora sem migração nova.
11. ~~**`LegalAction.documents` (`GeneratedDocument`) conectado sem validar tenant**~~ — **RESOLVIDO na Fase 1.2G** (seção 12): `GeneratedDocument.clientId` é opcional só no schema — o fluxo real (`generateDocument`) sempre o exige, então o tenant é sempre derivável via `client: { tenantId }`; `assertRelations` valida antes de `connect`/`set`, e a leitura também filtra por tenant.
12. ~~**MT-4** (Configurações/Integrações/Importações/wizard) é a última onda de CRUD pendente~~ — **RESOLVIDO na Fase 1.2E**, e a **Fase 1.2F (auditoria final, `FINAL_MULTITENANCY_AUDIT.md`)** fechou as 3 pendências que tinham sobrado: `DataImportBatch`/`DataExportBatch` (a coluna `tenantId` já existia — não precisou de migração), a invariante `countActiveUsersManagers` (virou por tenant) e o cron `crm-retention` (fazia `deleteMany` global, agora itera tenant por tenant). Único item que segue GLOBAL por decisão de produto (não por falta de correção): Meta/Marketing (`MT4_INTEGRATIONS_SECURITY.md` seção 6/`FINAL_MULTITENANCY_AUDIT.md` seção 9).

## 11. Fase 1.2F — Auditoria final multi-tenant

Auditoria agressiva pós-MT-4, com o objetivo explícito de tentar QUEBRAR o isolamento (não confirmar que ele funciona), incluindo pela primeira vez um usuário MULTI-MEMBERSHIP real (membro de dois tenants ao mesmo tempo) — o cenário mais crítico de um SaaS real, nunca testado com dados reais até aqui. Detalhe completo em `docs/legispro/FINAL_MULTITENANCY_AUDIT.md`. Resumo: 3 gaps reais encontrados e corrigidos (item 12 acima), diversos endurecimentos menores (OAuth callback revalida membership ao vivo; resolução pública de tenant falha fechado em domínio duplicado; normalização de host mais robusta), 42 testes novos (18 mocados + 24 reais contra o paralelo, incluindo o cenário multi-membership ponta a ponta), nenhuma migração de schema necessária, zero regressão na suíte existente.

## 12. Fase 1.2G — Fechamento residual: `LegalAction.documents`/`responsibleId`

Revisão independente pós-1.2F encontrou uma inconsistência residual em `src/lib/acoes/repository.ts`, deixada de fora do escopo da Fase 1.2F: `createLegalAction`/`updateLegalAction` conectavam `GeneratedDocument`s (via `documentIds`) sem provar que cada documento pertence ao tenant ativo, e `responsibleId` não era validado contra `TenantMembership` em `assertRelations`. Detalhe completo em `docs/legispro/FINAL_MULTITENANCY_AUDIT.md` seção "Fase 1.2G".

Resumo:

- **Achado 1 (documentIds)** — `GeneratedDocument` é tenant-HERDADO (sem coluna própria); `assertRelations` agora valida `id: { in: uniqueIds }, client: { tenantId }` via `findMany` antes de qualquer `connect`/`set`, exigindo que a quantidade encontrada bata exatamente com a quantidade de ids únicos recebidos — bloqueio total (nunca parcial) em `LegalActionError` (404). A validação roda ANTES do `$transaction`, então a operação é atômica por construção: se bloquear, nada é escrito.
- **Achado 2 (responsibleId)** — `assertRelations` agora exige `TenantMembership` ativa (`tenantId`, `active: true`) para o `responsibleId` informado; um usuário só de outro tenant, ou com a membership revogada, é bloqueado mesmo existindo como `User`.
- **Achado 3 (leitura)** — `actionInclude` virou `buildActionInclude(tenantId)`: o relacionamento `documents` agora carrega `where: { client: { tenantId } }` mesmo na leitura (`listLegalActions`/`getLegalAction`), protegendo contra uma relação cross-tenant já gravada no banco (dado legado/inconsistente) — a proteção não depende só da validação do write novo.
- **Achado 4 (demais relações)** — `clientId`/`processId`/`stageId` já validados desde a Fase 1.2D permanecem corretos (revisão pontual, sem reabrir a auditoria); `createdById`/`changedById` confirmados como vindo exclusivamente de `actorId`/`user.id` (sessão autenticada) — `LegalActionCreateInput`/`LegalActionUpdateInput` (`validation.ts`) não expõem esses campos, então o body nunca poderia sobrescrevê-los.

24 testes novos (12 mocados em `src/lib/acoes/repository.test.ts` + 12 reais contra o banco paralelo em `src/lib/tenant/fase-1-2g-legal-action-audit.integration.test.ts`, incluindo o cenário de PATCH bloqueado com o documento original permanecendo intacto e a simulação de dado legado cross-tenant não vazando na leitura). Nenhuma migração de schema necessária. Zero regressão na suíte existente.
