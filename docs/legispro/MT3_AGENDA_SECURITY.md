# MT3 AGENDA SECURITY — isolamento multi-tenant do domínio operacional jurídico

> Fase 1.2D (MT-3). Agenda, Appointments (Booking), Deadlines, Hearings, AgendaEvent, LegalActions/LegalActionStage e Reminders (agenda + EntityReminder), incluindo Kanban, cron e a integração com o Google Agenda.

## Matriz — rotas migradas

| Recurso                          | Rota                                                               | Tenant                                              | Escopo                                                           | Cross-Tenant testado             | Cron | Status |
| -------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------- | ---- | ------ |
| Agenda consolidada               | `GET /api/painel/agenda`                                           | ✅                                                  | `agenda:VIEW`                                                    | ✅ (integration)                 | —    | ✅     |
| Kanban                           | `GET/PATCH /api/painel/agenda/kanban`                              | ✅                                                  | recurso real por `kind` (deadlines/hearings/appointments/agenda) | ✅ (integration)                 | —    | ✅     |
| AgendaEvent                      | `POST /api/painel/agenda/eventos`                                  | ✅                                                  | `agenda:CREATE`                                                  | ✅ (integration, relação Client) | —    | ✅     |
| AgendaEvent                      | `GET/PATCH/DELETE /api/painel/agenda/eventos/[id]`                 | ✅                                                  | `isOwnerInScope` sobre `responsibleId`                           | ✅ (mock)                        | —    | ✅     |
| Deadlines                        | `POST /api/painel/processos/[id]/prazos`                           | ✅                                                  | `isOwnerInScope` sobre `Process.responsibleLawyerId`             | ✅ (integration)                 | —    | ✅     |
| Deadlines                        | `PATCH/DELETE /api/painel/processos/[id]/prazos/[prazoId]`         | ✅                                                  | `isOwnerInScope`                                                 | ✅ (integration)                 | —    | ✅     |
| Hearings                         | `POST /api/painel/processos/[id]/audiencias`                       | ✅                                                  | `isOwnerInScope`                                                 | ✅ (integration)                 | —    | ✅     |
| Hearings                         | `PATCH/DELETE /api/painel/processos/[id]/audiencias/[audienciaId]` | ✅                                                  | `isOwnerInScope`                                                 | ✅ (integration)                 | —    | ✅     |
| Appointments (Booking)           | `PATCH/DELETE /api/painel/agendamentos/[id]`                       | ✅                                                  | `isOwnerInScope` sobre `Booking.lawyerId`                        | ✅ (mock)                        | —    | ✅     |
| LegalActions                     | `GET/POST /api/painel/acoes`                                       | ✅                                                  | `legalActionScopeWhere`                                          | ✅ (mock + integration)          | —    | ✅     |
| LegalActions                     | `GET/PATCH/DELETE /api/painel/acoes/[id]`                          | ✅                                                  | `isOwnerInScope`                                                 | ✅ (integration)                 | —    | ✅     |
| LegalActions                     | `PATCH /api/painel/acoes/[id]/mover`                               | ✅                                                  | `isOwnerInScope`                                                 | ✅ (integration)                 | —    | ✅     |
| LegalActionStage                 | `GET/POST /api/painel/acoes/etapas`                                | ✅                                                  | `requireAdmin` (POST)                                            | —                                | —    | ✅     |
| LegalActionStage                 | `PATCH /api/painel/acoes/etapas/[stageId]`                         | ✅                                                  | `requireAdmin`                                                   | —                                | —    | ✅     |
| Reminders (EntityReminder)       | `GET/POST /api/painel/lembretes`                                   | ✅                                                  | escopo substitui `assignedUserId` livre                          | ✅ (mock)                        | —    | ✅     |
| Reminders (EntityReminder)       | `PATCH /api/painel/lembretes/[id]`                                 | ✅                                                  | `isOwnerInScope` sobre `assignedUserId`                          | ✅ (mock + integration)          | —    | ✅     |
| Reminders (EntityReminder)       | `POST /api/painel/lembretes/marcar-visto`                          | ✅                                                  | — (sempre do próprio usuário)                                    | —                                | —    | ✅     |
| Reminders (Agenda, offset-based) | cron `POST /api/cron/agenda-reminders`                             | ✅                                                  | N/A (sem sessão)                                                 | ✅ (integration)                 | ✅   | ✅     |
| Process → protocolar             | `POST /api/painel/processos/[id]/protocolar`                       | ✅ (já era MT-1; gaps internos fechados nesta fase) | `isOwnerInScope`                                                 | —                                | —    | ✅     |

**Total**: 29 handlers HTTP em 15 arquivos de rota + 1 cron.

## Achados — IDORs reais corrigidos (não só isolamento de agregado)

Como em fases anteriores, vários pontos usavam `findUnique({ id })`/`update({ where: { id } })` cru, sem NENHUMA checagem de tenant — não é só "poderia vazar um agregado", é um IDOR direto:

1. **Kanban `moveKanbanItem`** (`kanban-repository.ts`) — prazo/audiência/agendamento eram movidos via `update({ where: { id } })` sem checar existência nem tenant. Corrigido para `updateMany({ where: { id, ...tenant } })`, conferindo `count` antes de reportar sucesso.
2. **`fetchResponsibleId`** (rota do Kanban) — buscava o responsável do card via `findUnique({ id })` cru, vazando existência/responsável de item de outro tenant mesmo que o `moveKanbanItem` bloqueasse a mutação depois. Corrigido para `findFirst({ id, ...tenant })`.
3. **`updateAgendaEventStatus`** (usada pelo Kanban) — fazia `update({ where: { id } })` sem NENHUMA checagem de existência, muito menos tenant. Corrigido: `findFirst` antes, lança `AgendaEventError` se não encontrado/não é do tenant.
4. **Booking (`agendamentos/[id]/route.ts`)** — PATCH/DELETE liam/escreviam via `findUnique`/`update`/`delete` direto no Prisma dentro da rota (sem repository), sem tenant. Corrigido para `findFirst({ id, tenantId })` antes de qualquer mutação.
5. **`getClaimValue`-equivalente para prazos/audiências** (`process-repository.ts`) — `ensureProcess`/`getProcessOwner`/`addDeadline`/`updateDeadline`/`getDeadlineOwner`/`deleteDeadline`/`addHearing`/`getHearingOwner`/`updateHearing`/`deleteHearing` recebiam `processId` cru, sem NENHUMA validação de que o processo pertence ao tenant ativo. Corrigido: todas passaram a exigir `tenantId`, com `findFirst`/relação `process: { tenantId }`.
6. **`protocolProcess`** (`process-repository.ts`) — `prisma.process.findUnique({ id })` sem tenant; e o lookup da etapa `legalActionStage.findFirst({ where: { key: "PROTOCOLADA" } })` **sem tenant**, arriscando mover a `LegalAction` para a etapa "PROTOCOLADA" de OUTRO tenant (já que `LegalActionStage` agora é catálogo por tenant, `@@unique([tenantId, key])`). Corrigido: `findFirst({ id, tenantId })` no processo, `tenantId` no lookup da etapa, e no `legalAction.findFirst({ contractId, tenantId })`.
7. **`acoes/repository.ts`** — TODAS as funções (`listLegalActions`, `getLegalAction`, `createLegalAction`, `updateLegalAction`, `moveLegalAction`, `deleteLegalAction`, `listLegalActionStages`, `createLegalActionStage`, `updateLegalActionStage`) não tinham nenhum filtro de tenant — arquivo inteiro migrado, incluindo a validação cruzada `assertRelations` (Client/Process/Stage precisam ser do MESMO tenant).
8. **`reminders/repository.ts`** (EntityReminder) — `snoozeReminder`/`resolveReminder` usavam `findUnique({ id })`; `markRemindersShown`/`resolveRemindersByTarget`/`hasActiveReminderForTarget` não filtravam por tenant. Arquivo inteiro migrado.
9. **Cron `sweepDueReminders`** (`agenda/reminder-repository.ts`) — `prisma.reminder.findMany({ where: { status: "PENDING", scheduledFor: { lte: now } } })` era **global**, misturaria lembretes de todos os tenants no mesmo disparo de e-mail. Corrigido: `sweepDueReminders(tenantId)` filtra via `OR` nas 4 relações possíveis (`deadline.process.tenantId`/`hearing.process.tenantId`/`booking.tenantId`/`agendaEvent.tenantId`, já que `Reminder` não tem `tenantId` próprio — é polimórfico); a rota do cron agora lista `Tenant` com `status: "ACTIVE"` e chama `sweepDueReminders` uma vez por tenant.

## Gaps documentados (não corrigidos nesta fase, por instrução explícita)

### Google Agenda — conexão ainda GLOBAL

`src/lib/integracoes/settings.ts` (`getSetting`/`getSettings`/`setSetting`) consulta `Setting` só por `key`, **nunca por `tenantId`** — mesmo o schema já tendo `Setting.tenantId` + `@@unique([tenantId, key])` prontos desde a Fase 1.1. Na prática hoje (um único tenant real, a Karine) isso não causa vazamento, mas com um segundo tenant: os dois compartilhariam a MESMA conta Google conectada, e um evento de um tenant apareceria/seria sincronizado no Google Agenda do outro.

**Por que não foi corrigido nesta fase**: o prompt desta rodada foi explícito — "NÃO REFAZER OAUTH... Somente garantir tenant-aware [nos dados que já existem]... Se hoje a configuração ainda for global: documentar claramente." Tornar a conexão Google por tenant exige reescrever `settings.ts` (adicionar `tenantId` a toda leitura/escrita), a rota de callback OAuth, e todas as funções de `integracoes/google.ts` — mudança de escopo maior que "isolamento de dados existentes", correndo o risco de quebrar a integração real da Karine sem tempo de revisão adequado.

**O que FOI corrigido**: os DADOS locais que espelham o Google (`AgendaEvent` origin=GOOGLE, "sombra") agora sempre recebem `tenantId` na criação (`upsertGoogleShadow`) — a leitura do Google em si (`getUpcomingGoogleEvents`) continua global, mas a linha local criada a partir dela pertence corretamente a um tenant.

**Recomendação para quando um segundo tenant real existir**: cada tenant precisa da própria conexão OAuth (`Setting` já suporta isso no schema) — migrar `settings.ts` para exigir `tenantId` em toda chamada, atualizar `integracoes/google.ts` e a rota de callback para resolver o tenant ativo antes de ler/gravar `Setting`.

### Notificações por e-mail — destinatário do escritório ainda GLOBAL

`src/lib/agenda/notify.ts` envia para `OFFICE_EMAIL` (`src/lib/email/mailer.ts`, variável de ambiente) + destinatários extras (responsável/participantes, resolvidos de `User`, que é global por design — vinculado a tenant via `TenantMembership`, não por FK direta). O CONTEÚDO da notificação já é 100% tenant-safe (deriva de Deadline/Hearing/AgendaEvent/Booking já corrigidos nesta fase) — o gap é só o destinatário fixo "escritório", que hoje é um único e-mail de variável de ambiente, não uma configuração por tenant. Mesma categoria de gap que o Google Agenda (config ainda global, dado já tenant-safe) — documentado aqui, não corrigido, mesma justificativa de escopo.

### Relação AgendaEvent/LegalAction → GeneratedDocument (documentos anexados) — ✅ Resolvido na Fase 1.2G

~~`createLegalAction`/`updateLegalAction` fazem `documents: { connect: input.documentIds... } }` sem validar que cada `GeneratedDocument` pertence ao mesmo tenant — `GeneratedDocument.clientId`/`processId` são AMBOS opcionais no schema, então nem sempre dá pra derivar o tenant do documento de forma simples. Fora do escopo desta fase (Documentos foi MT-2); registrado aqui como pendência para quando o módulo de Documentos for revisitado.~~

Fechado na Fase 1.2G — ver `FINAL_MULTITENANCY_AUDIT.md` seção "Fase 1.2G". `GeneratedDocument.clientId` **é obrigatório em todo documento gerado pelo fluxo real** (`generateDocument` sempre exige `input.clientId`, mesmo a coluna do schema sendo nullable — ver `document-repository.ts`), então o tenant sempre é derivável via `client: { tenantId }`. `assertRelations` em `acoes/repository.ts` agora valida todos os `documentIds` contra essa relação antes de qualquer `connect`/`set` (quantidade encontrada tem que bater exatamente com a quantidade de ids únicos recebidos — bloqueio total, nunca parcial), e a própria leitura (`actionInclude`/`buildActionInclude`) filtra `documents` por `client: { tenantId }`, protegendo também contra uma relação cross-tenant já gravada no banco por dado legado.

## `tenantId: null` — busca exaustiva no domínio MT-3

Nenhuma ocorrência de `tenantId: null`/`tenantId ?? null` em `src/lib/agenda/**`, `src/lib/acoes/**`, `src/lib/reminders/**`, `src/lib/processos/**` (grep completo, revisado um por um). Todo `create`/`upsert` novo desta fase (`AgendaEvent`, `LegalAction`, `LegalActionStage`, `EntityReminder`) recebe `tenantId` explícito, nunca nulo.

## Índices — nenhum criado, nenhuma migration

Nenhuma migration foi necessária nesta fase — todos os models envolvidos (`Deadline`, `Hearing`, `Booking`, `AgendaEvent`, `Reminder`, `EntityReminder`, `LegalAction`, `LegalActionStage`) já tinham `tenantId` (direto) ou a FK para o parent tenant-aware (`processId`, sempre obrigatório em `Deadline`/`Hearing`) desde a Fase 1.1. Índices existentes (`@@index([tenantId])` nos models diretos, `@@index([processId])` nos herdados) já cobrem os filtros adicionados — nenhum novo índice identificado como necessário.

## Performance — filtro sempre no Postgres

Todo filtro de tenant novo desta fase vai direto no `where` do Prisma (`tenantId` direto ou `process: { tenantId }`/relação equivalente) — nunca busca global seguida de `.filter()` em JavaScript. `getAgenda`/`getKanbanItems` (antes o exemplo mais claro do anti-padrão proibido) agora filtram cada uma das 4-5 fontes na própria query.
