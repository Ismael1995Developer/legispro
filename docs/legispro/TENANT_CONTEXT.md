# TENANT CONTEXT — componente e padrão de uso

> Fase 1.2C/1.2G/1.2H/1.2I. `src/lib/tenant/context.ts` — o componente centralizado que resolve tenant, e o padrão adotado nos repositories/rotas para nunca deixar uma query sem filtro de tenant.

## 1. `TenantContext` — forma exata

```ts
interface TenantContext {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  membershipId: string;
  membershipRole: string; // "owner" | "member"
}
```

Funções exportadas (`src/lib/tenant/context.ts`):

| Função                                                          | Uso                                                                                                                                                  |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolveTenantContext(userId)`                                  | Núcleo — resolve o tenant ativo a partir de `TenantMembership`. Usada pelas duas de baixo, e pelo login/switch-tenant.                               |
| `requireTenant()`                                               | `requireAuth()` + tenant — para rotas sem checagem de recurso específica.                                                                            |
| `requireTenantPermission(resource, action)`                     | `requirePermission()` + tenant + `ScopeContext` já pronto — ponto de entrada único para rotas de recurso. **Usar esta na maioria dos casos.**        |
| `setActiveTenantCookie(tenantId)` / `clearActiveTenantCookie()` | Grava/limpa o cookie de tenant ativo — só chamado depois de validar a membership.                                                                    |
| `isPlatformAdmin(userId)`                                       | Allowlist mínima por variável de ambiente (`PLATFORM_ADMIN_USER_IDS`) — projetada, não usada em nenhuma rota ainda (ver `MULTITENANCY_SECURITY.md`). |

## 2. Padrão de rota — antes e depois

**Antes** (padrão RBAC da rodada anterior, repetido rota a rota):

```ts
const { user, scope } = await requirePermission("clients", "VIEW");
const ctx: ScopeContext = {
  userId: user.id,
  departmentPeerIds:
    scope === "DEPARTMENT" ? await getDepartmentPeerIds(user.id) : [],
};
```

**Depois** (Fase 1.2 — uma chamada, tenant incluído):

```ts
const { user, tenant, scope, scopeCtx } = await requireTenantPermission(
  "clients",
  "VIEW",
);
```

Cada repository migrado recebe `tenantId` como parâmetro EXPLÍCITO (nunca injeção automática — decisão já registrada em `MODELO_DE_DADOS_SAAS.md` seção 3, mantida aqui):

```ts
// Listagem — tenantId sempre no `where`, junto do escopo:
await listClients(
  { q, type },
  tenant.tenantId,
  clientScopeWhere(scope, scopeCtx),
);

// Registro único — busca já filtrada por tenant, nunca por id sozinho:
const client = await getClient(id, tenant.tenantId); // null se for de outro tenant
if (!client) return 404;
if (!isOwnerInScope(scope, client.responsibleLawyerId, scopeCtx)) return 403;
```

## 3. Matriz — models revalidados (Fase 1.2G, atualizada 1.2B)

Reconfirma a classificação de `MODELO_DE_DADOS_ATUAL.md` (Fase 1) para os 8 domínios das Ondas MT-1+MT-2, agora com a estratégia de filtro REAL aplicada. **Correção desta rodada**: `Agreement`, `Contract` e `FinancialEntry` são TENANT DIRETO (têm `tenantId` próprio desde a Fase 1.1) — versão anterior deste documento os listava incorretamente como HERDA; só `GeneratedDocument` é HERDA de verdade (não tem coluna própria).

| Model                                                                         | Tipo                      | tenantId direto?                 | Relação pai                                                                    | Estratégia de filtro                                                                                                                                                        |
| ----------------------------------------------------------------------------- | ------------------------- | -------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Client`                                                                      | TENANT DIRETO             | Sim                              | —                                                                              | `where: { tenantId, ...scopeWhere }`; get/update/delete por `findFirst({ id, tenantId })`                                                                                   |
| `Attendance`                                                                  | TENANT DIRETO             | Sim                              | —                                                                              | Idem Client. CREATE valida `clientId`/`processId` do mesmo tenant                                                                                                           |
| `Process`                                                                     | TENANT DIRETO             | Sim                              | —                                                                              | Idem Client. CREATE valida `clientId` do mesmo tenant                                                                                                                       |
| `Lead`                                                                        | TENANT DIRETO             | Sim                              | —                                                                              | `where: { tenantId, ...scopeWhere }` direto na rota                                                                                                                         |
| `FinancialEntry`                                                              | TENANT DIRETO             | Sim                              | —                                                                              | Idem Client. Aggregates (`computeSummary`, `installmentGroupSummaries`) também filtrados                                                                                    |
| `Agreement`                                                                   | TENANT DIRETO             | Sim                              | —                                                                              | Idem Client. CREATE valida `clientId` do mesmo tenant; totais (`buildTotalsWhere`) filtrados                                                                                |
| `Contract`                                                                    | TENANT DIRETO             | Sim                              | —                                                                              | Idem Client. `signContract` valida `clientId` do mesmo tenant                                                                                                               |
| `DocumentTemplate`                                                            | TENANT DIRETO             | Sim                              | —                                                                              | Idem Client                                                                                                                                                                 |
| `AgreementInstallment`                                                        | HERDA                     | Não                              | `Agreement.tenantId`                                                           | `findFirst({ id, agreementId, agreement: { tenantId } })`                                                                                                                   |
| `LeadNote`                                                                    | HERDA                     | Não                              | `Lead.tenantId`                                                                | Isolado via `Lead` já buscado com `tenantId` antes de criar a nota                                                                                                          |
| `GeneratedDocument`                                                           | HERDA                     | Não                              | `Client.tenantId` (obrigatório em todo documento)                              | `where: { client: { tenantId } }` — `clientId` nunca é nulo, então sempre há um `Client` para herdar                                                                        |
| `Deadline`, `Hearing` (ligados a `Process`)                                   | HERDA                     | Não                              | `Process.tenantId`                                                             | `where: { process: { tenantId } }` — `processId` é obrigatório, sempre há `Process` pra herdar (Fase 1.2D)                                                                  |
| `Booking`, `AgendaEvent`, `LegalAction`, `LegalActionStage`, `EntityReminder` | TENANT DIRETO             | Sim                              | —                                                                              | Idem Client (Fase 1.2D)                                                                                                                                                     |
| `Reminder` (agenda, offset-based)                                             | HERDA (polimórfico)       | Não                              | `Deadline`/`Hearing`/`Booking`/`AgendaEvent` (exatamente 1 das 4 FKs não-nula) | `where: { OR: [{ deadline: { process: { tenantId } } }, { hearing: { process: { tenantId } } }, { booking: { tenantId } }, { agendaEvent: { tenantId } }] }` (Fase 1.2D)    |
| `SystemOption`, `Tag`, `AdverseParty`, `Role`, `Department`, `Setting`        | TENANT DIRETO             | Sim                              | —                                                                              | Idem Client (Fase 1.2E/MT-4). `Setting`: mesma `key` (ex.: `google_refresh_token`) agora existe uma vez por tenant, `@@unique([tenantId, key])` já existia desde a Fase 1.1 |
| `DataImportBatch`, `DataExportBatch`                                          | **Nenhum**                | Não                              | —                                                                              | **Gap estrutural não resolvido** — sem `tenantId` no schema; mitigação interina via `TenantMembership` do criador (`userId`), ver `MT4_INTEGRATIONS_SECURITY.md` seção 5    |
| `MarketingAdAccount`, `MarketingCampaign`, `MarketingSyncLog`                 | TENANT DIRETO (não usado) | Sim (nullable, nunca preenchido) | —                                                                              | Classificado GLOBAL PLATFORM por decisão — credenciais em env var, uma única conexão Meta para toda a instalação, ver `MT4_INTEGRATIONS_SECURITY.md` seção 6                |

## 4. Cross-tenant via relação (Fase 1.2O/1.2P) — o que foi implementado

FK garante que o registro referenciado EXISTE — nunca que pertence ao MESMO tenant. Nos 2 pontos de criação da Onda MT-1 que referenciam outro tenant-direto:

```ts
// createProcess: clientId precisa ser um Client do MESMO tenantId
const client = await db.client.findFirst({
  where: { id: input.clientId, tenantId },
});
if (!client) throw new NotFoundError("Cliente não encontrado"); // nunca "cliente de outro tenant"

// createAttendance: clientId E processId (quando informado) precisam ser do MESMO tenantId
```

Mensagem de erro sempre genérica ("não encontrado"), nunca "pertence a outro tenant" — mesmo princípio de não confirmar existência cross-tenant (Fase 1.2Q).

## 5. Ondas — status (atualizado Fase 1.2D)

| Onda | Domínios                                                                                                                                                                                                                     | Status                                                                            |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| MT-1 | Clients, Processes (CRUD principal), Attendances, CRM/Leads                                                                                                                                                                  | ✅ Implementado + testado                                                         |
| MT-2 | Financial, Agreements, Contracts, Documents (+ modelos)                                                                                                                                                                      | ✅ Implementado + testado                                                         |
| 1.2C | Honorários/Sucumbência/Parceiros + camada de relatório/dashboard/rentabilidade                                                                                                                                               | ✅ Implementado + testado                                                         |
| MT-3 | Agenda, Appointments, Deadlines, Hearings, AgendaEvent, LegalActions, Kanban, Reminders (+ cron)                                                                                                                             | ✅ Implementado + testado                                                         |
| MT-4 | Configurações (`SystemOption`), Integrações (Google Agenda, DJEN), Importações/Exportações (`src/lib/dados/adapters/**`), wizard de atendimento, Usuários/Cargos/Departamentos, APIs públicas (booking/CRM tracking/lawyers) | ✅ Implementado + testado (Fase 1.2E) — detalhe em `MT4_INTEGRATIONS_SECURITY.md` |

`getProcessOwner`, `protocolProcess`-internals e as sub-rotas de `processos/[id]/{prazos,audiencias,honorarios,parceiros,sucumbencia}` — todas tenant-safe agora (honorários/parceiros fechados na 1.2C, prazos/audiências/protocolProcess fechados na MT-3, incluindo o lookup da `LegalActionStage` "PROTOCOLADA" que também não filtrava por tenant).

**Gap de MT-3 fechado na MT-4**: a conexão OAuth do Google Agenda (`Setting`) passou a ser por tenant — `Setting` já tinha `tenantId` no schema desde a Fase 1.1 (nenhuma migração nova foi necessária), só o código nunca usava. Ver `MT4_INTEGRATIONS_SECURITY.md` seção 4 para o detalhe (inclusive o estado assinado do OAuth, que agora carrega o `tenantId`).

**Rotas públicas (sem sessão, sem `TenantMembership`)** resolvem tenant por um mecanismo DIFERENTE deste documento — nunca a partir de um usuário logado, sempre a partir do domínio da requisição (`resolvePublicTenant`, `Tenant.branding.domains`) — ver `PUBLIC_TENANT_RESOLUTION.md`.

**Gaps que continuam fora do escopo tenant-safe** (documentados deliberadamente, não corrigidos): Meta/Marketing é GLOBAL PLATFORM por decisão (credenciais em env var, uma conexão para toda a instalação — corrigir exigiria OAuth self-service do Meta, fora do escopo autorizado); `DataImportBatch`/`DataExportBatch` não têm `tenantId` no schema (migração proposta, não aplicada); `countActiveUsersManagers` (invariante "sempre existe alguém com `users:MANAGE`") continua global, não por tenant. Todos detalhados em `MT4_INTEGRATIONS_SECURITY.md`.
