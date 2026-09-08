# MULTITENANCY SECURITY — regras de isolamento

> Fase 1.1. Este documento define as regras que qualquer código futuro de resolução de `tenantId`/aplicação de escopo multi-tenant precisa seguir. Nada aqui está implementado em nenhum Route Handler ainda — é a especificação de segurança que a próxima fase (wiring de `tenantId` em `requireAuth()` e nos repositories) precisa satisfazer antes de ser considerada pronta. Complementa, sem substituir, `docs/FASE_2_CORRECOES.md` (RBAC de ação+escopo, já implementado e em produção).

## 1. A regra absoluta: `tenantId` nunca vem do cliente

**Nunca** aceitar `tenantId` do corpo da requisição, query string, header customizado ou qualquer valor controlado pelo navegador do usuário — nem para leitura, nem para escrita, nem "só para validar". O único lugar onde `tenantId` pode ser determinado é no servidor, resolvido a partir da sessão autenticada:

```
requireAuth()
  → user (da sessão/JWT, já validado)
  → membership = TenantMembership ativo do user (hoje: exatamente 1, pela Karine ser tenant único)
  → tenantId = membership.tenantId
```

Se uma rota algum dia precisar aceitar "qual tenant" como parâmetro explícito (ex.: um usuário com múltiplos `TenantMembership` escolhendo qual contexto usar), a escolha é validada contra a LISTA de memberships ativos do próprio usuário autenticado — nunca um `tenantId` arbitrário. Rejeitar (403) qualquer tentativa de operar sobre um `tenantId` para o qual o usuário autenticado não tem `TenantMembership.active = true`.

**Por que isso é crítico**: um `POST { ..., tenantId: "outro-tenant" }` aceito sem essa checagem é uma escalação de tenant completa — pior que um IDOR comum, porque não vaza um registro, vaza a possibilidade de operar como se fosse outro cliente inteiro do SaaS.

## 2. `Client.responsibleLawyerId`/`Attendance.responsibleLawyerId` seguem a mesma regra do RBAC de escopo

Já implementado em `docs/FASE_2_CORRECOES.md` para outros campos de responsável (`Lead.assignedToId`, `Contract.responsibleLawyerId` etc.): o valor de "responsável" nunca é aceito do corpo da requisição quando o escopo do usuário é `SELF`/`ASSIGNED`/`DEPARTMENT` — o servidor sobrescreve, nunca faz merge. `Client.responsibleLawyerId`/`Attendance.responsibleLawyerId` (novos nesta Fase 1.1, ainda nullable e não usados por nenhuma rota) precisam seguir exatamente esse padrão quando forem ligados ao RBAC — não introduzir uma exceção "porque é campo novo".

## 3. ADMIN legado vs. TENANT_ADMIN vs. PLATFORM_ADMIN — distinção que ainda não existe no código e precisa existir antes de um segundo tenant

Hoje `role === "ADMIN"` (`src/lib/auth.ts`, ~30 pontos de uso via `requireAdmin()`/`requireStaff()`) é um bypass **global** de todas as checagens de permissão — seguro hoje só porque existe exatamente 1 tenant (Karine). Isso não pode continuar assim no momento em que um segundo tenant existir. Três papéis distintos, que o código precisa passar a diferenciar:

| Papel                                | Escopo                                                                                                                  | Hoje                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **TENANT_ADMIN**                     | Bypass de RBAC **dentro do próprio tenant apenas** — o que `ADMIN` legado deveria virar                                 | Não existe a distinção — `ADMIN` de fato é global porque só há 1 tenant        |
| **PLATFORM_ADMIN**                   | Acesso entre tenants — só a equipe da LeadForge/LegisPro, para suporte/operação da plataforma; nunca um cliente do SaaS | Não existe — nenhum código pensa nesse papel ainda                             |
| **member** (`TenantMembership.role`) | Usuário comum dentro do tenant, sujeito a RBAC normal (`Role`/`RolePermission`/escopo)                                  | É o que `TenantMembership.role` já modela hoje (`owner`/`member`, ver seção 4) |

**Regra explícita**: migrar `ADMIN` legado para `TENANT_ADMIN` NUNCA deve, por si só, virar `PLATFORM_ADMIN`. Um escritório-tenant que hoje tem um usuário `ADMIN` continua sendo administrador só do próprio escritório quando o segundo tenant nascer — não ganha automaticamente acesso a nenhum outro tenant. `PLATFORM_ADMIN` é um papel novo, concedido manualmente e separadamente (fora de `TenantMembership.role`, provavelmente um flag em `User` ou uma tabela própria — desenho para quando isso for de fato necessário, não nesta fase).

**Trabalho pendente, fora do escopo desta fase**: nenhuma rota foi alterada para diferenciar esses três papéis — é o item de maior risco de regressão de segurança identificado para a próxima fase de RBAC multi-tenant (já registrado em `RBAC_E_ENTITLEMENTS.md` e `MODELO_DE_DADOS_SAAS.md`).

## 4. `TenantMembership.role` (owner/member) é independente do RBAC granular (`Role`/`RolePermission`)

São duas coisas diferentes, não confundir:

- **`TenantMembership.role`** ("owner"/"member"): resposta a "esse usuário administra a ASSINATURA/conta do tenant?" (ex.: só `owner` pode ver fatura, trocar plano, adicionar/remover outros membros do tenant). Não é RBAC de dados de negócio.
- **`Role`/`RolePermission`/`UserPermissionOverride`** (motor já existente, `src/lib/permissions/**`): resposta a "esse usuário pode ver/editar/excluir Clientes, Processos, etc., e sobre quais registros (escopo)?". Continua funcionando exatamente como hoje, sem qualquer alteração nesta fase.

Um `owner` de `TenantMembership` não ganha automaticamente `clients:DELETE`+`ALL` — ainda precisa da `Role` correspondente. Da mesma forma, um `Role` com todas as permissões não dá acesso à área de billing/conta do tenant — isso é `TenantMembership.role`.

## 5. Isolamento no nível do schema não é enforcement — é só possibilidade

O schema (`tenantId` nas 25 tabelas `TENANT DIRETO`, `@@unique([tenantId, campo])` em vez de global) torna o isolamento POSSÍVEL — não o garante sozinho. Sem query filtrada por `tenantId`, um `findMany()` sem `where: { tenantId }` continua retornando linhas de todos os tenants (o Postgres não tem Row-Level Security ativado aqui, e a decisão registrada em `MODELO_DE_DADOS_SAAS.md` seção 3 foi deliberadamente NÃO usar uma extensão automática tipo AsyncLocalStorage — `tenantId` é parâmetro explícito, nunca injeção mágica). Isso significa: enquanto nenhuma rota resolver/filtrar por `tenantId` (situação atual, ver `ARQUITETURA_LEGISPRO.md`), o sistema continua se comportando exatamente como hoje — de fato single-tenant — mesmo com a coluna existindo. **Risco a registrar**: o dia em que um segundo tenant for criado sem que TODAS as rotas tenham sido migradas para filtrar por `tenantId`, há vazamento de dado entre tenants imediato. Por isso a recomendação (seção 6) é: nunca criar um segundo tenant real em produção antes desse trabalho estar completo e testado.

## 6. Testes anti-IDOR/isolamento — o que já existe e o que falta

Implementado nesta fase (`src/lib/tenant/tenant-isolation.integration.test.ts`, roda só contra o banco paralelo, auto-`skip` em qualquer outro ambiente):

```
✓ Query filtrada por tenantId da Karine não retorna dado de outro tenant.
✓ Query filtrada por tenantId de outro tenant não retorna dado da Karine.
✓ Usuário de um tenant não tem TenantMembership implícito em outro tenant.
✓ Dois tenants podem ter Role com nome igual (constraint composta funciona).
✓ Buscar recurso de outro tenant filtrando pelo tenantId errado retorna null
  (o padrão que toda rota precisará adotar: findFirst({ id, tenantId }),
  nunca findUnique({ id }) sozinho).
```

**Falta** (bloqueado até existir resolução de `tenantId` em `requireAuth()` e pelo menos uma rota migrada): testes de ponta a ponta via API (`route.ts`) provando 401/403/404 cross-tenant no nível HTTP, não só no nível de query Prisma direta. Também falta o teste explícito "ADMIN de Tenant A não vira ADMIN de Tenant B" citado em `MODELO_DE_DADOS_SAAS.md` seção 4 — depende da distinção TENANT_ADMIN/PLATFORM_ADMIN (seção 3 acima) existir primeiro.

## 7. O que esta fase explicitamente NÃO faz

- Não resolve `tenantId` em nenhum Route Handler.
- Não filtra nenhuma query de produção por `tenantId`.
- Não implementa TENANT_ADMIN/PLATFORM_ADMIN.
- Não cria um segundo tenant real (só o tenant sintético de teste no banco paralelo, removido ao final de cada rodada de teste).
- Não ativa Row-Level Security no Postgres (decisão de arquitetura, não tomada nesta fase).
