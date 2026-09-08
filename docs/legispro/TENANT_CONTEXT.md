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

## 3. Matriz — models revalidados (Fase 1.2G)

Reconfirma a classificação de `MODELO_DE_DADOS_ATUAL.md` (Fase 1) para os 4 domínios da Onda MT-1, agora com a estratégia de filtro REAL aplicada:

| Model                                                                                                                | Tipo          | tenantId direto? | Relação pai                          | Estratégia de filtro nesta fase                                                                 |
| -------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `Client`                                                                                                             | TENANT DIRETO | Sim              | —                                    | `where: { tenantId, ...scopeWhere }`; get/update/delete por `findFirst({ id, tenantId })`       |
| `Attendance`                                                                                                         | TENANT DIRETO | Sim              | —                                    | Idem Client. CREATE valida `clientId`/`processId` do mesmo tenant (cross-tenant via relação)    |
| `Process`                                                                                                            | TENANT DIRETO | Sim              | —                                    | Idem Client. CREATE valida `clientId` do mesmo tenant                                           |
| `Lead`                                                                                                               | TENANT DIRETO | Sim              | —                                    | `where: { tenantId, ...scopeWhere }` direto na rota (sem repository próprio de listagem)        |
| `LeadNote`                                                                                                           | HERDA         | Não              | `Lead.tenantId`                      | Isolado via `Lead` já buscado com `tenantId` antes de criar a nota — nunca ganha coluna própria |
| `Deadline`, `Hearing`, `GeneratedDocument`, `Agreement`, `Contract`, `FinancialEntry` (ligados a `Process`/`Client`) | HERDA         | Não              | `Process.tenantId`/`Client.tenantId` | **Fora desta onda** — rotas ainda não migradas, ver seção 5                                     |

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

## 5. O que fica para as próximas ondas (não implementado nesta fase)

| Onda             | Domínios                                                                          | Status                                                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MT-1 (esta fase) | Clients, Processes (CRUD principal), Attendances, CRM/Leads                       | ✅ Implementado + testado                                                                                                                                               |
| MT-2             | Financial, Agreements, Contracts, Documents                                       | Pendente                                                                                                                                                                |
| MT-3             | Agenda, Appointments, Deadlines, Hearings, Reminders, LegalActions                | Pendente                                                                                                                                                                |
| MT-4             | Configurações, Integrações, Importações/Exportações (`src/lib/dados/adapters/**`) | Pendente — inclui o gap documentado em `FASE_1_2_EXECUCAO.md` (bulk import/export e o wizard de atendimento ainda chamam os repositories migrados com `tenantId: null`) |

`getProcessOwner`, `protocolProcess`-internals e as sub-rotas de `processos/[id]/{prazos,audiencias,honorarios,parceiros,sucumbencia}` continuam sem tenant — são domínio de MT-2/MT-3, não tocadas aqui para manter a onda pequena e testável.
