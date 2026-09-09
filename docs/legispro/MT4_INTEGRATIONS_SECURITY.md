# MT4 INTEGRATIONS SECURITY — fechamento do isolamento multi-tenant

> Fase 1.2E (MT-4). Última onda de CRUD/isolamento pendente listada em `TENANT_ROUTE_MATRIX.md`: Configurações, Integrações (Google Agenda, DJEN, Meta), Importação/Exportação em massa (`src/lib/dados/**`), Wizard de Atendimento, APIs públicas do site, Usuários/Cargos/Departamentos. Objetivo explícito desta onda: **eliminar os últimos caminhos onde tenant não é resolvido** — não só os já mapeados em `FASE_1_2_EXECUCAO.md` seção 6, mas qualquer um encontrado durante a auditoria.

## 1. Resumo executivo

| Épico                               | Status                                                               |
| ----------------------------------- | -------------------------------------------------------------------- |
| Wizard de Atendimento               | ✅ Resolvido                                                         |
| Adapters (`dados/adapters/**`)      | ✅ Resolvido                                                         |
| Import / Export em massa            | ✅ Resolvido (exceto o gap estrutural da seção 5)                    |
| Configurações (`SystemOption`)      | ✅ Resolvido                                                         |
| Google Agenda (OAuth/eventos)       | ✅ **Resolvido** — gap de MT-3 fechado, sem migração nova            |
| DJEN (publicações/OAB configurável) | ✅ Resolvido                                                         |
| Notifications (Google Agenda)       | ✅ Resolvido como efeito do Google Agenda                            |
| Meta/Marketing                      | Classificado GLOBAL PLATFORM deliberadamente — ver seção 6           |
| APIs públicas (booking/CRM/lawyers) | ✅ Resolvido — ver `PUBLIC_TENANT_RESOLUTION.md`                     |
| Webhooks                            | N/A — nenhum endpoint de webhook existe no código hoje (ver seção 7) |
| Cron/Jobs                           | Mapeado — ver seção 8                                                |
| Usuários/Cargos/Departamentos       | ✅ Resolvido — achado mais grave da fase, ver seção 3                |
| Tags / Partes contrárias            | ✅ Resolvido (achados adicionais durante a auditoria final, seção 9) |
| Upload                              | Classificado NOT_APPLICABLE — ver seção 10                           |
| `DataImportBatch`/`DataExportBatch` | Gap estrutural documentado, não resolvido — ver seção 5              |

## 2. Wizard, Adapters, Import/Export — o que mudou

- **`src/lib/atendimentos/wizard.ts`**: `runAttendanceWizard(rawInput, tenantId, userId)` — cliente existente buscado via `findFirst({ id, tenantId })` (era `findUnique({ id })` cru); os 4 sub-fluxos (`createClient`/`createProcess`/`createEntries`/`createAttendance`) recebem `tenantId` real em vez de `null`.
- **`EntityAdapter` (`src/lib/dados/types.ts`)**: assinatura mudou para tornar impossível compilar um adapter que esqueça o tenant — `resolveIdentity`, `buildCreateInput`, `buildUpdateInput`, `create`, `update`, `getById`, `countDependents`, `remove` levam `tenantId` como parâmetro **obrigatório** (não opcional). `ProcessRowParams` ganhou `tenantId: string`.
- **`client-adapter.ts`/`process-adapter.ts`/`agreement-adapter.ts`**: `resolveIdentity` (dedup por ID/código externo/CPF-CNPJ/número) agora filtra por `tenantId` — antes, uma planilha de Tenant A podia "encontrar" (e silenciosamente atualizar) um registro de Tenant B com o mesmo CPF/CNPJ/número. `resolveResponsibleValue` (campo "Responsável"/"Advogado responsável") só aceita um usuário MEMBRO do tenant, tanto por nome quanto por ID numérico direto — o caminho de ID direto não validava tenant nenhum antes. `resolveAreaValue` usa `listOptions(kind, tenantId)`.
- **`identity-resolution.ts`**: `resolveClientReference`/`resolveProcessReference` (usadas por Processo→Cliente e Acordo→Cliente/Processo) levam `tenantId` — sem isso, importar um Processo com o `Cliente ID` de outro tenant vinculava o processo importado a um cliente alheio.
- **`row-processor.ts`, `batch-runner.ts`, `full-import.ts`, `rollback.ts`**: `tenantId` threaded por toda a cadeia de validação (dry-run) e execução (gravação real), incluindo a "importação completa" (3 planilhas em sequência) e a reversão de um lote (`rollbackBatch`).
- **`export-queries.ts`**: `findClientIdsForExport`/`findProcessIdsForExport`/`findAgreementIdsForExport` — **achado crítico**: eram 100% globais, sem filtro de tenant nenhum. Uma exportação de Tenant A retornava TODOS os clientes/processos/acordos de TODOS os tenants. Corrigido para filtrar por `tenantId` já na query que busca os IDs — inclusive quando `filters.ids` vem de uma seleção específica na tela (agora interseccionado com o tenant, nunca confiado cru).
- **`workbook.ts`**: `buildAuxiliaryLists`/`buildTemplateWorkbook`/`buildFullTemplateWorkbook`/`buildExportWorkbook`/`buildFullExportWorkbook` levam `tenantId` — as listas auxiliares do Excel (dropdowns de "Área jurídica" via `SystemOption`, e de "Responsável" via `User`) eram montadas globalmente.
- **20 rotas de `/api/painel/dados/**`**: todas migradas do padrão `requireImportAccess()`/`requireExportAccess()`sozinho para`+ resolveTenantContext(user.id)`, threando `tenant.tenantId` em cada chamada que passou a exigi-lo.

## 3. Usuários/Cargos/Departamentos — o achado mais grave da fase

`/api/painel/usuarios/**` (listar/ver/criar/editar/excluir usuário, resetar senha, revogar sessões, transferir responsabilidades), `/api/painel/cargos/**` e `/api/painel/departamentos/**` usavam `requirePermission` (RBAC de recurso) **sem nenhuma camada de tenant** — um TenantAdmin com `users:MANAGE` conseguia, só sabendo o `id`, **ver, editar, resetar senha, revogar sessões e EXCLUIR usuários de qualquer outro tenant**. `Role`/`Department` tinham o mesmo problema: cargos e departamentos de um tenant eram visíveis/editáveis por qualquer admin de qualquer outro tenant.

Corrigido:

- `assertUserInTenant(userId, tenantId)` novo em `users/repository.ts` — verifica `TenantMembership` ativa antes de qualquer leitura/escrita sobre um usuário-alvo. Aplicado em `listUsers`, `getUserDetail`, `updateUser`, `deleteUser`, `resetUserPassword`, `revokeUserSessions`.
- `transferResponsibilities(fromUserId, toUserId, ..., tenantId)` — os DOIS lados da transferência precisam ser deste tenant; as `updateMany` que reatribuem `LegalAction`/`Process`/`Deadline`/`Hearing`/`Agreement`/`Attendance` agora filtram por tenant também (antes reatribuíam por `[campo]: fromUserId` sozinho, o que bateria em QUALQUER tenant onde aquele id de usuário existisse).
- `deleteUser`: o destino de transferência de conteúdo (`transferContentToUserId` — posts/anotações de CRM que seriam apagados em cascata) também precisa ser MEMBRO do mesmo tenant.
- `createUser`/`updateUser`: o `jobRoleId` informado precisa ser um `Role` do MESMO tenant (`prisma.role.findFirst({ id, tenantId })`, era `findUnique({ id })` cru) — nunca atribuir um cargo/template de permissões de outro tenant.
- **`createUser` agora também cria a `TenantMembership`** do usuário novo no tenant de quem o criou — sem isso, um usuário criado pelo painel nascia sem nenhum vínculo de tenant e não conseguiria resolver contexto em NENHUMA rota `requireTenantPermission`.
- `roles/repository.ts` (`listRoles`/`getRole`/`createRole`/`updateRole`/`deleteRole`) e `departments/repository.ts` (`listDepartments`/`getDepartment`/`createDepartment`/`updateDepartment`/`deleteDepartment`/`listActiveDepartmentOptions`) — todos os 5-6 métodos passaram a exigir `tenantId`, com `findFirst({ id, tenantId })` no lugar de `findUnique({ id })`.
- As 6 rotas correspondentes migraram de `requirePermission` para `requireTenantPermission`.

**Limitação deliberada, não corrigida nesta fase**: `countActiveUsersManagers`/`countActiveUsersManagersExcludingRole` (invariante "nunca ficar sem nenhum usuário com `users:MANAGE` ativo") continuam GLOBAIS, não por tenant. Não é um vazamento entre tenants (não expõe nem altera dado de outro tenant) — é uma regra de disponibilidade conservadora demais: hoje ela impediria remover o último admin do Tenant A se o Tenant B tiver algum admin ativo, quando na verdade cada tenant precisa da própria garantia. Redesenhar isso é trabalho de uma fase futura (toca também `updateRole`, que usa a mesma invariante).

## 4. Google Agenda — gap de MT-3 fechado, sem migração nova

`MT3_AGENDA_SECURITY.md` documentou este gap como fora de escopo, "sem reconstruir a integração OAuth". Nesta fase, a auditoria encontrou que `Setting` (onde ficam credenciais/tokens/calendário) **já tinha `tenantId` no schema desde a Fase 1.1** (`@@unique([tenantId, key])`) — só o código nunca tinha sido migrado para usá-lo. Como o schema já suportava, a decisão foi **resolver de verdade**, não só documentar:

- `src/lib/integracoes/settings.ts`: `getSetting`/`getSettings`/`setSetting`/`deleteSetting` levam `tenantId: string | null` obrigatório (a mesma `key` — ex.: `google_refresh_token` — agora existe uma vez por tenant, nunca compartilhada).
- `src/lib/integracoes/google.ts`: toda função (`getGoogleStatus`, `exchangeCode`, `getAccessToken`, `getUpcomingGoogleEvents`, `isGoogleConnected`, `upsertCalendarEvent`, `createStandaloneEvent`, `deleteCalendarEvent`) leva `tenantId`. O **estado do OAuth** (`signGoogleOAuthState`/`verifyGoogleOAuthState`) passou a carregar o `tenantId` do admin que iniciou o "Conectar" dentro do próprio JWT assinado — o callback do Google não sabe nada sobre tenants, então o `state` é a única fonte confiável; `verifyGoogleOAuthState` agora devolve `{ ok, tenantId }` em vez de um booleano.
- `src/lib/agenda/google-sync.ts`: **achado adicional** — `syncDeadline`/`syncHearing`/`syncBooking`/`pushAndNotify*`/`remove*Event` buscavam Deadline/Hearing/Booking por `id` cru (`findUnique`), um IDOR real por si só (qualquer id de qualquer tenant disparava push/remoção no Google). Corrigido para `findFirst` com o tenant (via `process: { tenantId }` para Deadline/Hearing, `tenantId` direto para Booking). `syncAllToGoogle(tenantId)` agora itera SÓ os prazos/audiências/agendamentos daquele tenant (antes buscava globalmente).
- Todos os 5 call sites em rotas (`processos/[id]/prazos[/[prazoId]]`, `processos/[id]/audiencias[/[audienciaId]]`, `agendamentos/[id]`) e os 2 em `agenda-event-repository.ts`/`agenda/repository.ts` já tinham `tenantId` em escopo (herdado do MT-3) — só precisaram passar o valor um nível mais fundo.
- 4 rotas de `/api/painel/integracoes/google/**` migradas para resolver tenant (`connect`, `callback`, `route` [status/config], `sync`).

**DJEN, resolvido pelo mesmo mecanismo**: `src/lib/djen/client.ts` (`getConfiguredOab`/`fetchPublicacoes`) e `/api/painel/integracoes/djen/route.ts` também usavam `Setting` sem tenant — corrigidos junto. `/api/painel/publicacoes/route.ts` também passou a cruzar os números de processo das publicações só com `Process` do MESMO tenant (antes, `processId` podia apontar para um processo de outro tenant).

## 5. Gap estrutural documentado (não resolvido): `DataImportBatch`/`DataExportBatch`

Diferente de `Setting`, `DataImportBatch` e `DataExportBatch` **não têm `tenantId` no schema** — são registros de controle de lote (histórico de importação/exportação, linhas com erro, status de progresso) sem nenhuma coluna de tenant.

**Schema atual**:

```prisma
model DataImportBatch {
  id        Int    @id @default(autoincrement())
  userId    Int?
  user      User?  @relation(fields: [userId], references: [id])
  entityType String
  status     String
  // ... sem tenantId
}
model DataExportBatch {
  id       Int    @id @default(autoincrement())
  userId   Int?
  // ... sem tenantId
}
```

**Schema proposto** (não aplicado):

```prisma
model DataImportBatch {
  tenantId String?
  tenant   Tenant? @relation(fields: [tenantId], references: [id], onDelete: Restrict)
  // ...
}
// idem DataExportBatch
```

**Migration**: `ALTER TABLE "DataImportBatch" ADD COLUMN "tenantId" TEXT; ALTER TABLE "DataExportBatch" ADD COLUMN "tenantId" TEXT;` + índices (`@@index([tenantId])`) — direta, sem risco de perda de dado (coluna nova nullable).

**Backfill**: `UPDATE "DataImportBatch" b SET "tenantId" = (SELECT tm."tenantId" FROM "TenantMembership" tm WHERE tm."userId" = b."userId" AND tm.active LIMIT 1)` — heurística (primeira membership ativa do criador); linhas cujo `userId` é nulo ou sem membership ficam `tenantId: null` (mesmo tratamento de "gap conhecido" que outras tabelas Fase 1.1 tiveram).

**Risco de aplicar agora**: baixo tecnicamente (coluna nullable, sem dado a perder) — não aplicado porque é uma migração de schema, e a instrução desta fase é documentar, nunca aplicar sozinho.

**Mitigação interina aplicada** (sem migração): `requireBatchForEntity` (`src/lib/dados/route-helpers.ts`) e `getGroupBatches` (`src/lib/dados/full-import.ts`) só aceitam um lote se **quem o criou (`userId`) for membro ativo do tenant da requisição** — bloqueia o caso comum (usuários de tenants diferentes, sem membership compartilhada), mas não é uma garantia completa: um usuário que pertencesse a mais de um tenant continuaria enxergando os próprios lotes em qualquer um deles. `listHistory` (`/api/painel/dados/historico`) e `historico/[batchId]` usam o mesmo filtro (`user.tenantMemberships`).

**Rollback** (se a migração fosse aplicada e precisasse reverter): `ALTER TABLE ... DROP COLUMN "tenantId"` — reversível sem perda, já que nenhuma lógica de negócio passaria a depender da coluna ser NOT NULL nesta fase.

## 6. Meta/Marketing — classificado GLOBAL PLATFORM deliberadamente

`MarketingAdAccount`/`MarketingCampaign`/`MarketingSyncLog` têm `tenantId` no schema (Fase 1.1, nullable), mas **nenhuma linha jamais recebe um valor** — `src/lib/marketing/meta-sync.ts` nunca grava `tenantId`, e as credenciais da API do Meta ficam em variável de ambiente (comentário no próprio schema: "Credenciais NÃO ficam aqui... vão em variável de ambiente, nunca no banco"). Ou seja: hoje existe **uma única conexão Meta compartilhada por toda a instalação**, não uma OAuth por tenant.

Diferente do Google Agenda (seção 4), aqui a credencial não é nem por-tenant-pronta-mas-não-usada — é estruturalmente global por design atual, e torná-la por tenant exigiria implementar um fluxo de OAuth self-service novo para o Meta, o que a instrução desta fase proíbe explicitamente ("não implementar nova superfície de API do Meta"). Classificado como **GLOBAL PLATFORM** por decisão — não é um bug desta fase, é o estado atual documentado. As 3 rotas (`meta/health`, `meta/sync`, `meta/sync-log`) continuam `requireAdmin()`-only, sem tenant.

**Quando um segundo tenant precisar de anúncios próprios**: exige um desenho de produto (self-service Meta OAuth por tenant, ou um plano em que o Meta continua sendo um serviço administrado pela LeadForge para todos os tenants) — decisão de arquitetura fora do escopo desta fase de fechamento de isolamento.

## 7. Webhooks — nenhum endpoint existe hoje

Busca exaustiva por `webhook` em `src/app/api/**` não encontrou nenhuma rota. O único endpoint externamente-disparado sem sessão de usuário é o callback OAuth do Google (`/api/painel/integracoes/google/callback`), coberto na seção 4 — resolve tenant via o `state` assinado, nunca via payload do provedor. Quando um webhook real for adicionado (Mercado Pago, WhatsApp, etc.), a regra já documentada em `MULTITENANCY_SECURITY.md` seção 1 se aplica integralmente: o tenant precisa vir de um identificador confiável do lado do servidor (ex.: `integrationConnectionId` gravado na hora de criar a integração), nunca de um campo dentro do corpo do webhook.

## 8. Cron/Jobs — mapa completo

| Job                         | Model(s)                                            | Estratégia de tenant                                                                                                                                                                                                               | Status                   |
| --------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `cron/agenda-reminders`     | Deadline/Hearing/Booking/AgendaEvent/EntityReminder | Itera `Tenant.status = "ACTIVE"`, um a um                                                                                                                                                                                          | ✅ MT-3                  |
| `cron/crm-retention`        | Lead/LeadEvent                                      | Não mapeado nesta fase — fora do escopo desta rodada (não fazia parte da lista de rotas migradas nem foi tocado); recomendação para a auditoria final: confirmar se filtra por tenant antes de qualquer expansão multi-tenant real | Pendente de auditoria    |
| Sync Meta (`meta/sync`)     | MarketingAdAccount/Campaign/AdSet/Ad/Insight        | Global por design — ver seção 6                                                                                                                                                                                                    | Classificado (não é gap) |
| Sync Google (`google/sync`) | Deadline/Hearing/Booking                            | Por tenant (`syncAllToGoogle(tenantId)`), disparado manualmente pela rota, não por schedule automático                                                                                                                             | ✅ Resolvido nesta fase  |

Nenhum outro cron/job agendado foi encontrado em `src/app/api/cron/**` além dos dois listados.

## 9. Achados adicionais durante a auditoria final

A varredura final (`grep` por `findUnique({ where: { id`, `tenantId: null`, e por rotas usando `requireAuth`/`requireStaff` sem `resolveTenantContext`) encontrou mais 4 rotas fora da lista original de 66 rotas não-migradas, porque usavam `requireAuth()`/`requireStaff()` (não capturadas pela busca inicial por `requirePermission`/`requireAdmin`):

- `/api/painel/advogados` e `/api/painel/usuarios/basico` — listagem de usuários para selects, globais, agora filtradas por `tenantMemberships`.
- `/api/painel/partes-contrarias` — `AdverseParty` (partes contrárias reutilizáveis) 100% global, `src/lib/partes/repository.ts` corrigido.
- `/api/painel/tags` (+ `[id]`) — `Tag` 100% global, `src/lib/tags/repository.ts` corrigido.

## 10. Upload — classificado NOT_APPLICABLE

`/api/painel/upload` (único endpoint de upload genérico do painel) só grava um arquivo em `public/uploads/` e devolve a URL — não cria nenhum vínculo de tenant sozinho. Seu único consumidor real é `Post.coverImage` (blog), e `Post` **não tem `tenantId`** — o blog é conteúdo GLOBAL da plataforma (não por escritório), então não há isolamento de tenant a aplicar aqui. Os 2 uploads de planilha (`dados/[entidade]/importar/upload`, `dados/completo/importar/upload`) já são cobertos pela seção 2 (o lote criado herda a mitigação da seção 5). Não foi encontrado nenhum fluxo de "anexar arquivo a Processo/Cliente/Contrato" com upload próprio no código atual.

## 11. Testes novos desta fase

- `src/lib/integracoes/settings.test.ts` (5 testes) — prova que a mesma `key` nunca cruza entre tenants em `getSetting`/`setSetting`/`deleteSetting`.
- `src/lib/users/repository.test.ts` — 3 testes novos: `resetUserPassword`/`revokeUserSessions`/`deleteUser` rejeitam um `id` que não é membro do tenant do admin (anti-IDOR, cenário nomeado no prompt: "TenantAdmin A não administra User B").
- `src/app/api/website/booking/route.test.ts` — atualizado para mockar `resolvePublicTenant` e provar que a busca do advogado inclui `tenantMemberships`.
- Testes existentes de `dados/**`, `roles/**`, `departments/**` atualizados para a nova assinatura (sem perda de cobertura).

## 12. Validação

Suíte completa: 765 (baseline) → 773 (+8: 5 de `settings.test.ts` + 3 de isolamento em `users/repository.test.ts`) — 717 passed + 56 skipped (integração contra `legispro_paralelo_db`, corretamente auto-gated fora desse ambiente). `npx tsc --noEmit`, `npm run lint`, `npm run format:check`, `npx prisma validate` e `npm run build` todos limpos. `npm audit`: 13 vulnerabilidades pré-existentes registradas (nodemailer/postcss-via-next/uuid-via-exceljs), nenhuma introduzida nesta fase, nenhum `--force` executado.
