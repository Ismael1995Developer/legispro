# FINAL MULTITENANCY AUDIT — Fase 1.2F

> Auditoria agressiva pós-MT-4: tentar QUEBRAR o isolamento multi-tenant, não confirmar que ele existe. Cobre o cenário mais crítico de um SaaS real — um usuário MULTI-MEMBERSHIP (pertence a dois tenants ao mesmo tempo) — que nenhuma rodada anterior tinha testado com dados reais.

## 1. Resumo executivo

Nenhum P0 sobrevivente. Um P1 real foi encontrado e corrigido: `DataImportBatch`/`DataExportBatch` tinham uma mitigação interina (membership do criador) com um furo comprovado para usuário multi-membership — corrigido usando a coluna `tenantId` que **já existia no schema** (a MT-4 nunca tinha chegado a gravá-la; não foi preciso nenhuma migração nova). Um segundo achado (invariante de "último admin" global, não por tenant) foi corrigido. Um terceiro (cron `crm-retention` fazendo `deleteMany` global) foi corrigido. Diversos endurecimentos menores (OAuth callback revalida membership ao vivo; resolução pública de tenant falha fechado em domínio duplicado; normalização de host mais robusta).

## 2. Correção de uma documentação anterior — `DataImportBatch`/`DataExportBatch`

`docs/legispro/MT4_INTEGRATIONS_SECURITY.md` (Fase 1.2E) documentou esses dois models como "gap estrutural — sem `tenantId` no schema, migração proposta não aplicada". **Isso estava errado**: a coluna `tenantId String?` + relação `tenant` já existiam desde a Fase 1.1 (`@@index([tenantId])` incluído) — a MT-4 só nunca tinha chegado a gravá-la nem filtrar por ela; a mitigação interina (membership do criador) foi implementada por cima de um gap que, na verdade, já tinha a coluna pronta. Esta auditoria corrigiu isso usando a coluna real, sem nenhuma migração nova — ver seção 4.

## 3. AUD-3 — Multi-membership (o cenário mais crítico)

`resolveTenantContext` já tinha cobertura mocada completa (`src/lib/tenant/context.test.ts`) para 0/1/>1 memberships, cookie válido/inválido/ausente. O que faltava: prova com dados REAIS. `fase-1-2f-final-audit.integration.test.ts` cria `MultiUser AB` (membership ativa em Tenant A E Tenant B) e prova:

- Sem cookie de seleção → `TenantSelectionRequiredError` (409), nunca auto-seleciona.
- Cookie = A → resolve A; `getClient` de um Client de A funciona; não foi testado contra B neste passo porque o teste já prova o caso mais importante na seção AUD-4 (batch cross-tenant).
- Switch A → B (via `setActiveTenantCookie`, o MESMO mecanismo da rota real) → resolve B.
- Cookie apontando para um tenant do qual o usuário NÃO é membro (C) → ignorado, exige seleção (nunca confia cegamente no cookie).

**PASS.** Membership nunca substitui Active Tenant — a regra "membership + active tenant + RBAC + escopo" está implementada corretamente.

## 4. AUD-4 — DataImportBatch/DataExportBatch (P1 encontrado e corrigido)

**Ataque testado**: MultiUser AB cria um lote de importação operando como Tenant A. Troca o contexto ativo para Tenant B. Tenta listar/consultar esse lote como B.

**Antes desta auditoria**: a mitigação interina de MT-4 (`requireBatchForEntity` checava se o CRIADOR do lote — `userId` — era membro ativo do tenant da requisição) **falhava** neste cenário: como MultiUser AB é membro de AMBOS os tenants, a checagem "criador é membro de B?" respondia SIM (verdade, mas irrelevante — o lote foi criado NO CONTEXTO de A, não de B). Isso permitiria o MultiUser ver, no painel do Tenant B, um lote de importação (com dados de CPF/CNPJ/clientes) que na verdade pertence à operação do Tenant A.

**Correção**: `createImportBatch`/`recordExportBatch` agora gravam o `tenantId` REAL (o tenant ativo no momento da criação, resolvido no servidor via `resolveTenantContext` — nunca do corpo da requisição). `requireBatchForEntity`, `getGroupBatches`, `listHistory`, e a rota `historico/[batchId]` passaram a filtrar diretamente por essa coluna, substituindo a mitigação por membership.

**Teste real** (`fase-1-2f-final-audit.integration.test.ts`, épico "AUD-4"):

```
✓ MultiUser AB cria um lote operando como Tenant A (tenantId gravado = A).
✓ requireBatchForEntity: MultiUser AB, operando como B, NÃO acessa o lote criado como A.
✓ requireBatchForEntity: operando como A (o tenant correto), o acesso funciona.
✓ getImportBatch(id, B) → null; getImportBatch(id, A) → encontrado.
✓ listHistory(B) nunca inclui o lote criado como A, mesmo pelo MESMO usuário.
✓ listHistory(A) inclui o lote.
```

**Migração**: nenhuma — a coluna já existia (seção 2). Lotes ANTIGOS (criados antes desta correção, com `tenantId: null`) ficam inacessíveis por qualquer tenant depois da mudança — comportamento correto (fail closed): nunca existiu um jeito confiável de saber retroativamente qual era o tenant ativo no momento em que cada lote antigo foi criado, e a instrução desta fase é explícita — nunca inventar tenant, nunca usar "1 membership ativa" como backfill definitivo. Sem backfill nenhum: os poucos lotes de teste que já existiam no paralelo (artefatos de execuções anteriores da suíte, nenhum dado de produção) simplesmente somem do histórico — aceitável.

**Classificação**: P1 (não P0 — exige um usuário genuinamente multi-membership, que hoje não existe em nenhum ambiente real; o vazamento é do PRÓPRIO usuário para si mesmo entre dois contextos, não de um usuário para outro usuário aleatório — mas é uma violação real da fronteira de tenant e foi tratada com a mesma seriedade).

## 5. AUD-5 — Invariante de admin (P1 encontrado e corrigido)

`countActiveUsersManagers`/`countActiveUsersManagersExcludingRole` (usadas para impedir o sistema de ficar sem ninguém com `users:MANAGE`) eram consultas GLOBAIS — contavam usuários/cargos de TODOS os tenants juntos. Corrigido: as duas (+ `roleIdsGrantingUsersManage`, `countActiveUsersWithEffectivePermission`, `assertNotLastUsersManager`) agora exigem `tenantId` e filtram `User`/`Role` por ele. Teste novo (`permissions/repository.test.ts`): prova que a query de `Role` filtra por `tenantId` e a de `User` por `tenantMemberships.some.tenantId`. Teste real (`fase-1-2f-final-audit.integration.test.ts`): confirma que a contagem de A e a de B são consultas independentes.

## 6. AUD-6 — crm-retention (P1 encontrado e corrigido)

`purgeOldLeads()` fazia `prisma.lead.deleteMany({...})` **sem nenhum filtro de tenant** — o cron de retenção do CRM, se executado, apagaria leads antigos de TODOS os tenants numa única operação. `Lead` é TENANT DIRETO. Corrigido: `purgeOldLeads(tenantId, retentionDays)` exige tenant; `purgeOldLeadsAllTenants()` novo itera `Tenant.status = "ACTIVE"` um a um (mesmo padrão do cron `agenda-reminders`, MT-3). Teste real: cria um lead elegível para expurgo em A e outro em B, roda `purgeOldLeads(A)`, confirma que o de A some e o de B continua intacto.

## 7. AUD-8/AUD-9 — Google OAuth e IDOR de evento

**OAuth state**: já era assinado (JWT com `JWT_SECRET`), expirava (10 min), e continha `tenantId`+`userId`. **Endurecimento desta auditoria**: o callback agora revalida, ao vivo, que o `userId` do state continua com `TenantMembership.active = true` no `tenantId` do state — sem isso, revogar a membership do admin ENTRE o clique em "Conectar" e o retorno do Google não impediria a conexão de completar no tenant antigo. Replay do `code` OAuth já é impossível por natureza (código de autorização é single-use no lado do Google) — nenhuma proteção adicional necessária.

**IDOR de evento**: `google-sync.ts` (`syncDeadline`/`syncHearing`/`syncBooking`/`remove*Event`) já tinha sido corrigido na MT-4 para buscar por `findFirst` com tenant, mas nunca tinha um teste REAL provando isso. Teste novo: cria um Deadline no Tenant A, chama `syncDeadline(id, TENANT_B)` — retorna `null`, o prazo de A permanece intocado (`googleEventId` continua `null`, nunca tentou falar com o Google).

## 8. AUD-7 — PublicTenantResolution: host spoofing e domínio duplicado

Auditoria encontrou e corrigiu dois problemas reais:

1. **Domínio duplicado entre dois tenants**: `resolvePublicTenantByHost` usava `.find()` — pegava o PRIMEIRO tenant que reivindicasse aquele domínio. Corrigido para `.filter()` + falhar fechado (404) quando há mais de um match, com log de erro para investigação — nunca escolhe arbitrariamente.
2. **`resolvePublicTenantByHost` não normalizava seu próprio input** — só `extractPublicHost` normalizava; chamar a função diretamente com um host cru (maiúsculas/porta/ponto final) falhava a resolver um tenant que deveria ter sido encontrado. Corrigido: normalização também dentro de `resolvePublicTenantByHost` (idempotente), e os valores de `branding.domains` também são normalizados antes de comparar (defesa contra o operador cadastrar um domínio com formatação diferente).

**Host/X-Forwarded-Host spoofing**: por design, este código confia no header (`x-forwarded-host` preferencialmente, `host` como fallback) — a defesa real contra um cliente forjar esse header é de REDE/BORDA: só o proxy reverso confiável (Nginx/Cloudflare, dependendo do ambiente de produção) deveria conseguir alcançar o container Next.js diretamente; um cliente batendo direto no container (contornando o proxy) conseguiria forjar esses headers. **Não alterado nesta fase** (instrução explícita: não mexer em Cloudflare/Nginx) — documentado aqui como a superfície de confiança que precisa ser garantida na topologia de rede de produção antes de um segundo tenant real usar domínio próprio. Demais vetores testados e corretos: maiúsculas, porta, ponto final (FQDN), múltiplos valores em X-Forwarded-Host (usa o primeiro), subdomínio (nunca colide por substring — só igualdade exata), domínio desconhecido (404), host ausente (404). Punycode não exige tratamento especial — o header HTTP `Host` já chega sempre em ASCII por definição do protocolo.

17 testes novos em `src/lib/tenant/public-resolution.test.ts` cobrem todos os cenários acima.

## 9. AUD-10 — Meta/Marketing: dado global não vaza para tenant

Os cards de Marketing/Meta da Rentabilidade (`rentabilidade/repository.ts`) JÁ filtram por `adAccount: { tenantId }` — como `meta-sync.ts` nunca grava `tenantId` em `MarketingAdAccount`/`MarketingCampaign` (credenciais Meta continuam em variável de ambiente, uma única conexão para toda a instalação, por decisão), o resultado prático é que **nenhum tenant vê nada nesses cards hoje** (consulta filtrada por um `tenantId` que nunca bate com `null`) — fail-safe vazio, não um vazamento. `MarketingInvestment` (investimento manual, tenant-scoped de verdade) está corretamente isolado (`tenantId` direto em toda query verificada).

**Gap residual, documentado, não corrigido**: as 3 rotas administrativas (`/api/painel/integracoes/meta/{health,sync,sync-log}`) continuam `requireAdmin()`-only, sem tenant — qualquer admin de qualquer tenant pode ver o status/log da conexão Meta COMPARTILHADA e disparar uma sincronização global. Não restringido a `PLATFORM_ADMIN` nesta fase porque isso mudaria quem consegue operar essa função HOJE (o admin real da Karine, quando ela virar tenant) sem uma decisão de produto — classificado como GAP a decidir antes de comercialização, não corrigido às cegas.

## 10. AUD-14/15/16/17/18/19/24/28 — varredura estática

- **`updateMany`/`deleteMany`** (27 arquivos): todos os não cobertos por rodadas anteriores foram revisados manualmente linha a linha. Classificação: `finance-repository.ts`, `document-repository.ts`, `acordos/repository.ts` — TENANT SAFE (todos filtram por `tenantId` direto ou por um `id` já validado por tenant momentos antes, mesmo request, mesma função). `client-case-receipt.ts` — TENANT SAFE por construção (helper interno, só chamável dentro de uma transação já aberta por um caller que já validou tenant; nunca exposto a uma rota diretamente). `crm/retention.ts` — **BUG, corrigido** (seção 6).
- **`$queryRaw`/`$executeRaw`**: zero ocorrências em todo `src/`. AUD-18 limpo.
- **`findUnique({ where: { id`** em modelo tenant-aware: só 2 ocorrências reais fora de teste (`users/repository.ts` — ambas DEPOIS de `assertUserInTenant` já ter validado o `id`, mesma função, sem TOCTOU) e `posts/[id]/route.ts` (`Post` é GLOBAL, sem `tenantId` — correto não filtrar).
- **`aggregate`/`groupBy`/`count`**: os 7 arquivos com ocorrências (dashboard, rentabilidade, fee-repository, finance-repository, config/options-repository, crm/route.ts) já filtram por tenant — confirmado em rodadas anteriores (1.2C) e revalidado aqui.
- **`tenantId: null` em runtime**: zero ocorrências de código que ATRIBUI `tenantId: null` a um create/update. Meta continua a única exceção deliberada e documentada (seção 9).
- **Cache/state compartilhado** (`new Map()`, `unstable_cache`, `cache()`): nenhum module-level cache de dado tenant-aware encontrado — os `new Map()` existentes são todos escopados a uma única chamada de função (valor de retorno local), nunca compartilhados entre requisições. `unstable_cache`/React `cache()` não são usados em lugar nenhum do código. Os únicos `Map`s module-level do projeto são rate-limiters por IP (`booking`, `crm/track`) — não são dado de tenant, não têm risco de isolamento (na pior hipótese, um rate-limit compartilhado entre tenants — não é uma falha de segurança, é um limite mais conservador do que o necessário).
- **Segredos**: nenhuma varredura de gitleaks disponível no ambiente; inspeção manual não encontrou nenhum valor de segredo hardcoded introduzido nesta fase ou nas anteriores (JWT_SECRET/CRON_SECRET/credenciais sempre lidos de `process.env`).

## 11. AUD-20 — Platform Admin

`isPlatformAdmin(userId)` continua exatamente como projetado na MT-3: allowlist por `PLATFORM_ADMIN_USER_IDS` (variável de ambiente, fora do banco — nenhum `Role`/`TenantMembership.role` concede isso), nenhuma rota o utiliza ainda. Nunca deriva de `Role.ADMIN` nem de nenhum claim controlável pelo tenant. Coberto por `context.test.ts` (3 testes). Nada a corrigir — o "gap" é a ausência de uso, que é o estado intencional desta fase.

## 12. AUD-21/22/23 — APIs públicas, import/export, rollback

Já cobertos em profundidade na Fase 1.2E (`PUBLIC_TENANT_RESOLUTION.md`) e nesta auditoria (seções 3/4/7/9). Nenhuma rota pública ou de import/export aceita `tenantId` do corpo da requisição — confirmado por varredura (`grep "body.tenantId"` só encontra a exceção legítima e validada de `switch-tenant`, seção 13). Rollback de importação (`rollbackBatch`) já exige `tenantId` desde a MT-4 e agora também se beneficia da correção da seção 4 (o próprio lote só é alcançável pelo tenant certo antes do rollback rodar).

## 13. AUD-25/26/27 — Tenant switch, concorrência, escopos

- **Switch**: `POST /api/auth/switch-tenant` valida o `tenantId` do corpo contra as `TenantMembership` REAIS do usuário autenticado antes de gravar o cookie — nunca aceita um tenant ao qual o usuário não pertence (403, sem confirmar/negar se o tenant existe). Coberto por `switch-tenant/route.test.ts` (5 testes, já existente) + `fase-1-2f-final-audit.integration.test.ts` (switch real A→B).
- **Membership revogada + cookie antigo**: `findActiveMemberships` (dentro de `resolveTenantContext`) roda uma busca FRESCA no banco a cada chamada, sem cache — uma membership desativada some da lista na PRÓXIMA requisição, independente do cookie antigo ainda apontar para ela. Verificado por leitura de código (nenhum cache entre `resolveTenantContext` e o banco) — estruturalmente correto.
- **Concorrência**: tenant nunca vive em variável global/module-level — `TenantContext` é sempre o valor de retorno de `resolveTenantContext(userId)`, resolvido do zero a cada chamada, passado explicitamente como parâmetro adiante (nunca implícito). Duas requisições simultâneas do mesmo usuário multi-membership (uma com contexto A, outra com contexto B) não podem se contaminar porque não existe estado compartilhado entre elas — cada uma resolve seu próprio `TenantContext` a partir do PRÓPRIO cookie da requisição.
- **Escopos** (`ALL`/`ASSIGNED`/`DEPARTMENT`/`SELF`): a ordem implementada em `requireTenantPermission` é `RBAC → tenant → scopeCtx` (tenant sempre resolvido depois do RBAC, mas o filtro de dado real em cada repository sempre aplica tenant PRIMEIRO no `where`, escopo depois — nunca o contrário) — reconfirmado por leitura de `client-repository.ts`/`process-repository.ts`/`acoes/repository.ts`, sem mudança necessária.

## 14. Testes — antes/depois

Baseline (Fase 1.2E): 773 (717 passed + 56 skipped fora do paralelo).

Novos nesta fase:

- `src/lib/permissions/repository.test.ts` — +1 (prova de filtro por tenant em `countActiveUsersManagers`).
- `src/lib/tenant/public-resolution.test.ts` — +17 (novo arquivo).
- `src/app/api/painel/dados/completo/importar/upload/route.test.ts` — +0 testes novos, mock corrigido + 1 asserção nova dentro de teste existente.
- `src/lib/tenant/fase-1-2f-final-audit.integration.test.ts` — +24 (novo arquivo, real contra o paralelo).

Total: 773 + 1 + 17 + 24 = **815**. Rodado com `DATABASE_URL` do paralelo (todos os testes de integração incluídos, não só os mocados): **815 passed, 0 skipped, 0 failed**. Rodado sem `DATABASE_URL` (ambiente CI-like): 739 passed + 56 skipped (mesma contagem de integração auto-gated de sempre, +18 novos mocados). Nenhum teste existente removido ou enfraquecido.

## 15. Validação final

`npx tsc --noEmit`, `npm run lint`, `npm run format:check`, `npx prisma validate`, `npm run build`, `npm audit` (registro) — ver relatório final da conversa para os resultados exatos rodados contra o código commitado.

## 16. Decisão final

Ver relatório final da conversa (seção "DECISÃO FINAL OBRIGATÓRIA").

## 17. Fase 1.2G — Fechamento residual: `LegalAction.documents`/`responsibleId`

Uma revisão independente posterior à Fase 1.2F encontrou uma inconsistência residual em `src/lib/acoes/repository.ts` que tinha ficado fora do escopo original (a Fase 1.2F cobriu `acoes/repository.ts` só para `clientId`/`processId`/`stageId` — ver seção 13 desta auditoria e `FASE_1_2_EXECUCAO.md` seção 4.3). Três achados reais, todos corrigidos:

- **Achado 1 (`documentIds`)** — `createLegalAction`/`updateLegalAction` faziam `documents: { connect/set: input.documentIds.map(...) } }` sem provar antes que cada `GeneratedDocument` pertence ao tenant ativo. `GeneratedDocument` é tenant-HERDADO (não tem coluna própria de `tenantId` — ver `document-repository.ts`): a coluna `clientId` no schema é `Int?` (nullable), mas o único fluxo real de criação (`generateDocument`) sempre a exige, então o tenant é sempre derivável via `client: { tenantId }`. `assertRelations` agora valida com uma única query (`generatedDocument.findMany({ where: { id: { in: uniqueIds }, client: { tenantId } }, select: { id: true } })`) ANTES do `$transaction` — a quantidade encontrada precisa bater exatamente com a quantidade de ids ÚNICOS recebidos; qualquer divergência (documento de outro tenant OU inexistente) bloqueia a operação INTEIRA com `LegalActionError` (404), nunca parcialmente. Por rodar antes da transação, a operação é atômica por construção: um `update` bloqueado nunca chega a tocar o documento já vinculado.
- **Achado 2 (`responsibleId`)** — não era validado por tenant dentro de `assertRelations`. Agora exige `TenantMembership` ativa (`userId: responsibleId, tenantId, active: true`) — um `User` que existe mas não é membro ativo do tenant corrente é bloqueado (`LegalActionError`, 400), incluindo o caso de membership revogada. Um MultiUser com membership ativa simultânea em dois tenants é aceito normalmente como responsável do tenant em que a membership está ativa (a query filtra por `tenantId` explícito, não pela existência do usuário).
- **Achado 3 (leitura)** — `actionInclude` (constante estática) virou `buildActionInclude(tenantId)` (função): o relacionamento `documents` no `include` agora carrega `where: { client: { tenantId } }` além do `select`. Isso protege a LEITURA (`listLegalActions`/`getLegalAction`) mesmo contra uma relação cross-tenant já gravada no banco por dado legado/inconsistente — testado de forma real conectando `Document B` a `Action A` diretamente via Prisma (bypassando toda validação do app, simulando um dado legado) e confirmando que `getLegalAction(A, tenantA)` não devolve `Document B`.
- **Achado 4 (demais relações + actor)** — revisão pontual (sem reabrir a auditoria inteira) confirmou `clientId`/`processId`/`stageId` continuam corretos (já cobertos desde a Fase 1.2D); `createdById` (em `createLegalAction`) e `changedById` (em `legalActionStageHistory`, criado por `createLegalAction`/`moveLegalAction`) vêm exclusivamente do parâmetro `actorId`, que por sua vez é sempre `user.id` da sessão autenticada nas rotas (`requireTenantPermission`/`requireAdmin`) — `LegalActionCreateInput`/`LegalActionUpdateInput` (`src/lib/acoes/validation.ts`) não têm `createdById`/`changedById`/`actorId` no schema Zod, então não existe caminho para o body sobrescrever esses campos.

**Testes**: 24 novos — 12 mocados (`src/lib/acoes/repository.test.ts`, verificando a forma exata das queries `generatedDocument.findMany`/`tenantMembership.findFirst` e o `include.documents.where` de `getLegalAction`) + 12 reais contra `legispro_paralelo_db` (`src/lib/tenant/fase-1-2g-legal-action-audit.integration.test.ts`, com Tenant A/B, User A/B e um MultiUser AB com membership ativa em ambos). Cobrem exatamente os 8 cenários mínimos pedidos: create com Document B → BLOCK; update com Document B → BLOCK; lista mista → BLOCK completo; responsável User B → BLOCK; responsável User A → PASS; membership revogada → BLOCK; leitura de relação legada não vaza; relações válidas continuam funcionando — mais o PATCH atômico (Document A permanece intacto após um update bloqueado) e o MultiUser AB como responsável válido em A.

**Total de testes**: 815 (baseline Fase 1.2F) + 24 = **839**. Rodado com `DATABASE_URL` do paralelo: **839 passed, 0 skipped, 0 failed**. Nenhum teste existente removido ou enfraquecido. Nenhuma migração de schema necessária (`prisma validate` limpo, zero diff em `prisma/`) — `GeneratedDocument.clientId` já existia e já era suficiente para derivar o tenant.

Ver relatório final da conversa para o detalhamento campo-a-campo (PASS/FAIL) e a decisão final desta rodada.
