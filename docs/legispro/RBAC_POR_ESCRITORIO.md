# RBAC por escritório (`TenantMembership`)

Hoje o cargo, os overrides, o departamento principal, o gestor e o papel legado (`ADMIN`/`LAWYER`/`AUTHOR`) ficam no `User`, que é global. Os escritórios usam o mesmo `User`, então esses dados valem igual em todos os vínculos da pessoa. Este plano leva o RBAC para o **vínculo** (`TenantMembership`): o que a pessoa pode fazer passa a depender do escritório em que ela está.

Contexto: [MULTITENANCY_SECURITY.md](MULTITENANCY_SECURITY.md), seção 3 (ADMIN legado × TENANT_ADMIN × PLATFORM_ADMIN), e [RBAC_E_ENTITLEMENTS.md](RBAC_E_ENTITLEMENTS.md).

## 1. O que fica onde

| Dado                                                                                 | Onde fica                                               | Por quê                                                                                      |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Identidade: nome, e-mail, senha, 2FA, sessões, OAB, declaração de maioridade, `kind` | `User` (global)                                         | É a pessoa, não o cargo dela.                                                                |
| Status da conta (`ACTIVE`/`SUSPENDED`/…)                                             | `User` (global)                                         | Bloqueia a conta inteira. Em conta compartilhada, sair de um escritório é remover o vínculo. |
| Cargo (`roleId`)                                                                     | `TenantMembership.roleId`                               | `Role` já é por escritório.                                                                  |
| Papel legado                                                                         | `TenantMembership.legacyRole`                           | `ADMIN` passa a valer só no escritório do vínculo.                                           |
| Overrides individuais                                                                | `UserPermissionOverride.membershipId`                   | Concessão feita por um escritório não vale em outro.                                         |
| Departamento principal                                                               | `TenantMembership.primaryDepartmentId`                  | `Department` já é por escritório.                                                            |
| Departamentos adicionais                                                             | `UserDepartment` (sem mudança)                          | O escritório é o do próprio departamento; a leitura filtra por `department.tenantId`.        |
| Gestor (hierarquia, escopo `SUBORDINATES`)                                           | `TenantMembership.managerUserId`                        | A pessoa pode ter um gestor em cada escritório.                                              |
| Privilégio da plataforma (Master da LeadForge)                                       | allowlist `PLATFORM_ADMIN_USER_IDS` + sessão de suporte | Nunca vem de vínculo nem de cargo de escritório.                                             |

`TenantMembership.role` (`owner`/`member`) continua sendo só a titularidade da conta do escritório. Não é RBAC.

## 2. Estado do vínculo (`rbacStatus`)

| Estado    | Significado                                                     | Na autorização (a partir do PR 1B)                                                                                                                           |
| --------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PENDING` | Vínculo anterior ao PR 1A, ainda não preenchido pelo backfill   | Sem permissão. O PR 1B só sobe com zero pendentes.                                                                                                           |
| `ACTIVE`  | Preenchido pelo backfill ou gravado pela aplicação              | Cargo, papel e overrides do vínculo.                                                                                                                         |
| `REVIEW`  | Ambíguo: o backfill não soube a que escritório o cargo pertence | **Restrito**: sem permissão RBAC e sem `ADMIN`, até um administrador **daquele** escritório editar a pessoa. Editar é a revisão autorizada e grava `ACTIVE`. |

`rbacReviewReason` guarda só códigos, nunca dado pessoal.

## 3. Regras do backfill

Código em `src/lib/permissions/membership-rbac.ts` (`decideMembershipRbac`, puro) e `membership-backfill.ts`. Princípio: **nunca ampliar**. O que é inequívoco é copiado, o que é ambíguo fica restrito e o que aponta para outro escritório é descartado.

| Situação                                                              | Resultado                                                         | Código                      |
| --------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------- |
| Vínculo inativo                                                       | `REVIEW`                                                          | `VINCULO_INATIVO`           |
| Cargo sem escritório (legado)                                         | `REVIEW`                                                          | `CARGO_SEM_ESCRITORIO`      |
| Cargo de outro escritório                                             | `REVIEW`                                                          | `CARGO_DE_OUTRO_ESCRITORIO` |
| Pessoa em 2+ escritórios, sem cargo                                   | `REVIEW` em todos                                                 | `VINCULO_AMBIGUO`           |
| Pessoa em 2+ escritórios, papel legado diferente do que o cargo daria | `REVIEW`                                                          | `PAPEL_INCONSISTENTE`       |
| Pessoa em 2+ escritórios, cargo e papel coerentes                     | `ACTIVE` só no escritório do cargo; os outros, `REVIEW`           | —                           |
| Um vínculo só, cargo do escritório (ou sem cargo)                     | `ACTIVE`, preserva o acesso de hoje (inclusive `ADMIN` sem cargo) | —                           |
| Departamento principal de outro escritório ou sem escritório          | descartado (estreita o escopo), vínculo segue `ACTIVE`            | `DEPARTAMENTO_FORA`         |
| Gestor sem vínculo ativo no escritório                                | descartado, vínculo segue `ACTIVE`                                | `GESTOR_FORA`               |
| Papel legado fora do vocabulário                                      | vira `AUTHOR`                                                     | `PAPEL_DESCONHECIDO`        |

Overrides ainda sem vínculo vão para o vínculo que ficou `ACTIVE`, **nunca para mais de um**. Se nenhum vínculo da pessoa ficou `ACTIVE`, os overrides continuam sem vínculo e não valem no PR 1B. Linha **desvinculada** (`detachedAt`, seção 4.1) nunca é ligada a vínculo nenhum, nem pelo backfill nem por SQL: o banco recusa em silêncio.

O backfill é idempotente: só toca vínculo `PENDING`. O `UPDATE` confere `PENDING` de novo, então o que a aplicação gravou entre o plano e a gravação não é sobrescrito.

### Como rodar

```bash
npx tsx scripts/organizacao/backfill-rbac-vinculos.ts                       # planeja e confere, não grava
npx tsx scripts/organizacao/backfill-rbac-vinculos.ts --aplicar             # grava (banco local)
npx tsx scripts/organizacao/backfill-rbac-vinculos.ts --escritorio=<id>     # só um escritório
```

Em produção o script vai dentro da imagem (`dist/backfill-rbac-vinculos.cjs`) e roda no container da aplicação já em execução, sem reiniciar nada: ver [DEPLOYMENT_VPS.md](DEPLOYMENT_VPS.md), seção 10.

- Sem `--aplicar` não grava nada (padrão). Argumento desconhecido é recusado (um `--aplica` com erro de digitação não vira simulação silenciosa nem gravação).
- Fora de banco local, gravar exige `--confirmar=<nome do banco>`, e a execução em produção é da FORGE.
- Antes de qualquer leitura confere o ambiente: `DATABASE_URL` válida (nunca impressa), banco local ou não, e a migration `20261208120000_membership_rbac_hotfix` aplicada. Sem ela, para.
- Idempotente: rodar de novo não muda nada.
- Saída em JSON por linha, só ids, códigos e contagens: `ENV`, `INTEGRITY_BEFORE`, `PLAN` por escritório/estado/motivo, `REVIEW` por vínculo, `APPLIED`, `INTEGRITY_AFTER` (ou `INTEGRITY` na simulação) e `DONE`. Erro sai como `ERROR`, com credencial de URL mascarada.

### Conferência de integridade (`auditMembershipRbac`)

Código em `src/lib/permissions/membership-audit.ts`. Compara **permissões efetivas**, não só contagem de linhas: a de hoje (por pessoa, como o PR 1A autoriza) com a que o vínculo daria (como o PR 1B vai ler).

| Campo                                                  | O que conta                                                                                                                  | Reprova?  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | --------- |
| `memberships.active` / `.inactive`                     | vínculos por `PENDING`/`ACTIVE`/`REVIEW`                                                                                     | `PENDING` |
| `overrides`                                            | ALLOW e DENY por situação: vínculo ativo, vínculo inativo, sem vínculo (legado), desvinculado                                | não       |
| `crossTenant.role` / `.primaryDepartment` / `.manager` | vínculo com cargo, departamento principal ou gestor de outro escritório                                                      | sim       |
| `crossTenant.additionalDepartmentWithoutMembership`    | departamento adicional de escritório onde a pessoa não tem vínculo ativo                                                     | não       |
| `overrideOutsideMembership`                            | override ligado a vínculo de outra pessoa                                                                                    | sim       |
| `orphanOverrides`                                      | override legado (sem vínculo, não desvinculado) de quem já tem vínculo `ACTIVE`                                              | sim       |
| `admin.membershipAdminWithoutGlobal`                   | vínculo `ADMIN` de quem hoje não é administrador                                                                             | sim       |
| `admin.globalAdminWithoutMembership`                   | administrador hoje sem vínculo ativo `ADMIN`                                                                                 | não       |
| `effective.escalations` (+ `escalationMembershipIds`)  | vínculo que daria permissão nova, escopo mais largo (`SELF` < `ASSIGNED` < `SUBORDINATES` < `DEPARTMENT` < `ALL`) ou `ADMIN` | sim       |
| `effective.reductions`                                 | vínculo que daria menos do que hoje                                                                                          | não       |
| `effective.usersLosingAllAccess` (+ ids)               | pessoa com acesso hoje e nenhuma permissão por vínculo                                                                       | não       |

`REVIEW`, redução e perda de acesso não reprovam: são restrição deliberada, para a FORGE e os titulares revisarem antes do PR 1B. Um DENY desvinculado conta como escalada por vínculo (hoje ele restringe; no PR 1B não vale), justamente para ser revisado.

## 4. Escrita dupla (PR 1A)

Quem grava cargo, departamento ou gestor no `User` passa a gravar o vínculo do escritório da ação na mesma transação:

- `users/repository.ts`: `createUser` (vínculo nasce `ACTIVE`), `updateUser` (via `syncMembershipRbac`, só em vínculo **ativo**) e os overrides com `membershipId`. `removeUserFromTenant` tira a pessoa removida do papel de gestor nos vínculos **daquele** escritório; os overrides do vínculo removido seguem a seção 4.1.
- `platform/provision-tenant.ts` e `platform/bootstrap-master.ts`: o titular nasce com o cargo Administrador e `legacyRole = ADMIN` no vínculo.
- Fora da escrita dupla, de propósito: `scripts/legispro-migration/*` e as seeds de desenvolvimento criam vínculos `PENDING`, que o backfill preenche.

No PR 1A nada **lê** esses campos para autorizar. Limitação do PR 1A, corrigida no PR 1B: em conta compartilhada, salvar permissões num escritório substituía os overrides da pessoa inteira. Até o PR 1B, a autorização é por pessoa (`User` + overrides que a leitura enxerga, seção 4.1).

## 4.1 Vínculos removidos, reativados e conta compartilhada (hotfix do PR 1A)

Migration `20261208120000_membership_rbac_hotfix` (a `20261207120000_membership_rbac` não é editada). Regras, todas garantidas no banco quando possível (valem por qualquer caminho, inclusive SQL de suporte):

- **Remover um vínculo** nunca apaga nem altera a exceção de outro escritório. O DENY do vínculo removido fica, **desvinculado** (FK `SET NULL` + `detachedAt` gravado por trigger), e continua restringindo: a remoção nunca amplia o acesso. O ALLOW do vínculo removido sai de `UserPermissionOverride` e vai para `UserPermissionOverrideArchive` (histórico; a aplicação não lê): nunca mais concede, nem para a imagem anterior num rollback.
- **Desvincular é para sempre**: CHECK `detachedAt IS NULL OR (membershipId IS NULL AND effect = 'DENY')` e trigger que ignora qualquer tentativa de religar ou limpar a marca.
- **Leitura por pessoa (PR 1A)** (`isVisibleOverride`): DENY de qualquer situação; ALLOW só legado (sem vínculo) ou de vínculo **ativo**. ALLOW de vínculo inativo não concede.
- **Reativar um vínculo** inativo (`active` false → true, por qualquer caminho) o deixa em `REVIEW` com o motivo `VINCULO_REATIVADO` (trigger). O RBAC de antes só volta com a edição de um administrador daquele escritório, que grava `ACTIVE` e registra na auditoria o `rbacStatus` do vínculo antes e depois (`membershipReviewed`).
- **Edição de usuário** (`updateUser`):
  - tela e validação usam a visão **deste** escritório (`loadOfficeRbacView`): cargo, departamento principal, departamentos adicionais e gestor de outro escritório não aparecem e são recusados (400), mesmo que estejam no cadastro global. Departamento legado sem escritório (DB-003) segue a regra do SEC-013;
  - **conta ativa em outro escritório**: como cargo, departamentos, gestor e permissões ainda valem em todos os escritórios, mudar qualquer um deles responde 409 (`SharedAccountRbacError`). Sem essas mudanças, só nome, e-mail, telefone, senha, observações e agendável são gravados, e nenhum vínculo muda. O PR 1B tira essa restrição, porque passa a ler o vínculo;
  - conta só deste escritório: grava `User` e o vínculo ativo deste escritório; departamentos adicionais apagados só os deste escritório;
  - overrides: só as linhas deste vínculo e as legadas são escritas. Linha de outro vínculo (ativo ou inativo) nunca é alterada; se a edição pediria outro resultado para aquela permissão, 409 (`OverrideOfOtherOfficeError`) e nada é salvo. DENY desvinculado fica como está enquanto não conflita; se o único escritório da pessoa libera aquela permissão, ele sai (contado em `detachedOverridesRemoved` na auditoria);
  - a trava por pessoa (`lockUserMemberships`) é sempre tomada, e a checagem de conta compartilhada é refeita dentro da transação.

**Com o PR 1B** (leitura pelo vínculo), o que muda nas regras acima:

- o banco continua igual: remoção arquiva o ALLOW e desvincula o DENY; reativação volta em `REVIEW`. A leitura por pessoa (`isVisibleOverride`) fica só na auditoria;
- overrides valem só pelo `membershipId` do vínculo `ACTIVE`: linha desvinculada ou legada não concede nem restringe em escritório nenhum;
- `updateUser` grava só no vínculo deste escritório, então a visão pelo cadastro global (`loadOfficeRbacView`) e o 409 de conta compartilhada (`SharedAccountRbacError`) deixam de existir. Em conta compartilhada, e-mail, senha e status seguem bloqueados (`SharedAccountChangeError`);
- DENY desvinculado que ocupa a vaga (`@@unique([userId, permissionId])`) de uma exceção que este escritório quer gravar sai e é contado em `detachedOverridesRemoved`; exceção de outro vínculo ou legada continua respondendo 409;
- a auditoria da edição registra `rbacStatus` antes e depois e `membershipReviewed`.
- `auditMembershipRbac` compara a leitura por pessoa (a do rollback para o PR 1A) com a leitura por vínculo.

## 5. Plano de PRs e ordem de deploy

### PR 1A — fundação de dados (este)

- Migration aditiva `20261207120000_membership_rbac`: colunas novas em `TenantMembership`, `membershipId` em `UserPermissionOverride`, CHECKs de vocabulário. Nenhum DROP, UPDATE ou DELETE.
- Hotfix `20261208120000_membership_rbac_hotfix` (seção 4.1): FK dos overrides `SET NULL`, `detachedAt`, histórico de ALLOW, CHECK e triggers. Não altera dado existente. Precisa estar aplicada antes do backfill (o script confere).
- Backfill idempotente com plano, aplicação e conferência.
- Escrita dupla nos pontos da seção 4.
- Comportamento de autorização: **inalterado**.

### PR 1B — autorização lida do vínculo (implementado)

Pré-requisitos de deploy, todos conferidos pela FORGE antes de publicar:

1. PR 1A em produção, backfill aplicado e `INTEGRITY.ok = true` (zero `PENDING`), com os vínculos em `REVIEW` revisados pela FORGE/titulares.
2. Cada Master da plataforma (`PLATFORM_ADMIN_USER_IDS`) com vínculo ativo, `ACTIVE` e `legacyRole = ADMIN` no escritório da plataforma. Sem isso, o painel da plataforma recusa o acesso (falha fechada).
3. Espelho legado aplicado (seção 7) logo depois do deploy, para o rollback não depender do estado antigo do `User`.

- `getEffectivePermissions(userId, tenantId)`: cargo e overrides do vínculo; vínculo `PENDING`/`REVIEW` não concede nada.
- `requireTenantPermission`: resolve o escritório **antes** de calcular permissões; o atalho de `ADMIN` usa `TenantMembership.legacyRole`.
- `getCurrentUser`/`CurrentUser.role`, `jobRoleName`, `primaryDepartmentId` e `managerId` vêm do vínculo do escritório ativo. Os ~40 pontos que comparam `user.role === "ADMIN"` passam a valer por escritório sem editar um a um. O modo suporte mantém o comportamento atual (somente leitura) pelo caminho da plataforma, nunca por vínculo.
- Escopos: `getUserDepartmentIds`/`getDepartmentPeerIds` filtram por escritório (departamento principal do vínculo + adicionais com `department.tenantId`); `getSubordinateIds` segue `managerUserId` só dentro do escritório.
- Consultas que filtram papel no banco passam a usar o vínculo: `sij/oab.ts`, `sij/monitored-oab.ts`, `organizacao/departamentos.ts`, `organizacao/distribuicao.ts`, `notificacoes/juridicas.ts`, a contagem de gestores (`countActiveUsersManagers`) e `organizacao/backfill.ts`.
- `updateUser`: cargo, overrides, departamentos e gestor só no vínculo do escritório da edição (overrides apagados por `membershipId`, não por pessoa). Com isso, o 409 de conta compartilhada da seção 4.1 deixa de ser necessário. Overrides desvinculados e o histórico de ALLOW não valem por vínculo.
- `requirePlatformAdmin`: allowlist + `ADMIN` no vínculo do escritório da plataforma.
- Sessões existentes: `getCurrentUser` lê o banco a cada requisição, então nenhum token precisa ser reemitido. A troca de cargo, departamento ou vínculo vale na requisição seguinte.
- Escritório ativo da sessão (`tenant/active-membership.ts`): um vínculo ativo, é ele; dois ou mais, vale o cookie `active_tenant_id` só se apontar para um vínculo da pessoa; sem cookie válido, nenhum escritório (papel `AUTHOR`, nenhuma permissão). `resolveTenantContext` recusa com 409 se o escritório resolvido não for o da sessão.
- Colegas de departamento e equipe só contam com vínculo ativo e `ACTIVE` no escritório: o departamento gravado num vínculo em `REVIEW`, ou o adicional de quem saiu, não amplia o escopo de ninguém. Remover o vínculo também tira a pessoa dos departamentos adicionais e da gestão de departamentos daquele escritório.
- Gestor de departamento (`Department.managerId`) precisa ter vínculo ativo no escritório.
- Conta compartilhada (2+ vínculos ativos): e-mail, senha, reset de senha e status são da conta e não mudam a partir de um escritório (409). Quem resolve é a própria pessoa (perfil, "esqueci a senha") ou o suporte. Revogar sessões continua permitido, porque só reduz acesso.
- Testes: `src/lib/permissions/membership-authz.integration.test.ts` (PostgreSQL) cobre a mesma pessoa em dois escritórios com cargo, papel, departamento, gestor e override diferentes, com o cadastro global preenchido de propósito como administrador; `ADMIN` só no escritório do vínculo; override de A sem efeito em B; edição em B sem efeito em A; `PENDING`/`REVIEW` sem acesso; sessão ambígua sem escritório; troca de departamento mudando o escopo `DEPARTMENT`; gestor só no próprio escritório; conta compartilhada; espelho legado; revogação preservando o acesso em A.

### PR 1C — Bearer legado e rede de vínculos

- Feito: `getTokenFromRequest`/`authenticateRequest` saíram de `src/lib/auth.ts`. Nenhuma rota, script ou teste usava (verificado de novo em 2026-12-08, inclusive na LeadForge, que chama o LegisPro com `x-platform-secret`). Esse caminho aceitava o JWT de sessão por header `Authorization`, à parte do cookie, sem revogação nem vínculo. A sessão agora é só o cookie.
- Feito: os dados ligados a um processo (honorários, parceiros e repasses, sucumbência, valores) seguem o escopo do processo no vínculo ativo. `assertProcessInScope` (`processos/process-repository.ts`) devolve 404 para processo de outro escritório e 403 fora do escopo; leitura confere o escopo de `VIEW` e gravação o de `EDIT`. Antes essas rotas só conferiam a permissão e o escritório.
- Feito: escritório suspenso ou cancelado não dá permissão efetiva em nenhum caminho. O filtro de status, que antes só existia na sessão (`getCurrentUser`/`resolveTenantContext`), também fica em `loadMembershipAuthz`, a fonte de `getEffectivePermissions`, `tenantGrant` e dos departamentos. Assim vale também para quem calcula permissão fora da sessão. Teste em `membership-1b-validacao.integration.test.ts` (suíte do #126).
- Feito: senha nova definida pelo administrador revoga as sessões abertas (antes só a mudança de status revogava). A auditoria da revogação grava o escritório de onde ela partiu.
- Revisão da rede de vínculos entre módulos (cliente → processo → ação → prazo/audiência → agenda → documentos → atendimento → financeiro): os pontos que ainda dependem de decisão de produto ficam para PR próprio, sem ampliar nenhum escopo automaticamente.
- Testes: `src/lib/permissions/membership-1c-rede.integration.test.ts` (PostgreSQL) chama as rotas reais com dois escritórios e uma pessoa compartilhada: escopo `SELF` em A e `ALL` em B, processo de outro escritório, administrador de A, DENY gravado e removido em A sem efeito em B, troca de senha pelo administrador e Bearer recusado.

### Depois (PR separado, com a FORGE)

Remover as colunas `User.roleId`, `primaryDepartmentId`, `managerId` e o uso de `User.role` só depois de um período com o PR 1B estável. Até lá elas seguem gravadas como espelho (seção 7), e voltar o PR 1B não perde dado nem amplia acesso.

## 6. Componentes reutilizáveis

| Componente                                                   | Para quê                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `decideMembershipRbac`                                       | Decidir o RBAC de um vínculo a partir do estado global (puro, testável). |
| `syncMembershipRbac` / `membershipRbacData`                  | Gravar o RBAC de um vínculo na mesma transação de quem grava o `User`.   |
| `deriveLegacyRole`                                           | Papel legado a partir do nome do cargo (fonte única).                    |
| `planMembershipRbacBackfill` / `applyMembershipRbacBackfill` | Backfill com plano separado da gravação, recortável por escritório.      |
| `checkMembershipRbacIntegrity`                               | Conferência antes de subir o PR 1B (e depois, como diagnóstico).         |
| `loadMembershipAuthz` / `getTenantAuthorization`             | RBAC efetivo da pessoa num escritório (PR 1B), já validado.              |
| `tenantGrant` / `actorScope`                                 | Concessão de `resource:action` no escritório, com o `ADMIN` do vínculo.  |
| `chooseActiveMembership`                                     | Escritório ativo da sessão; ambíguo nunca escolhe sozinho.               |
| `legacyMirrorFor` / `mirrorLegacyUserRbac`                   | Espelho do vínculo no `User`, só para o rollback.                        |
| `planLegacyMirror` / `applyLegacyMirror`                     | Plano e aplicação do espelho em lote (script da seção 7).                |

### Agentes de IA

O vínculo de um agente (`User.kind = AI`) segue as mesmas tabelas, com um teto: um vínculo só, sem cargo, papel `AUTHOR`, sem titularidade e sem gestor (trigger `TenantMembership_ai_guard`). Na leitura, `toMembershipAuthz` marca `isAgent` e `permissionsForMembership` descarta o que passa do teto. Regras em [AGENTES-IA.md](AGENTES-IA.md).

## 7. Espelho legado e rollback do PR 1B

O código do PR 1A autoriza pelos campos globais do `User`. Para que voltar ao PR 1A nunca amplie acesso, o PR 1B grava nesses campos um **espelho** do vínculo, na mesma transação de toda mudança de vínculo (`mirrorLegacyUserRbac`):

| Vínculos ativos da pessoa    | `User.roleId`, `role`, `primaryDepartmentId`, `managerId`   |
| ---------------------------- | ----------------------------------------------------------- |
| Exatamente um, `ACTIVE`      | Cópia fiel do vínculo (o mesmo que o PR 1A gravaria).       |
| Dois ou mais                 | Neutro: sem cargo, `AUTHOR`, sem departamento e sem gestor. |
| Um, em `REVIEW` ou `PENDING` | Neutro.                                                     |
| Nenhum                       | Neutro.                                                     |

Em rollback, quem tem conta compartilhada ou vínculo restrito fica sem acesso RBAC até revisão, em vez de levar o cargo de um escritório para outro. Nada lê o espelho para autorizar no PR 1B.

Antes de um rollback, e logo depois do deploy do PR 1B, alinhe o espelho em lote:

```bash
npx tsx scripts/organizacao/espelho-rbac-legado.ts                     # planeja, não grava
npx tsx scripts/organizacao/espelho-rbac-legado.ts --aplicar           # grava (banco local)
```

Fora de banco local, gravar exige `--confirmar=<nome do banco>`, e a execução em produção é da FORGE. A saída tem só ids, códigos (`CONTA_COMPARTILHADA`, `VINCULO_RESTRITO`, `SEM_VINCULO`, `ESPELHO_DESATUALIZADO`) e contagens. Cada pessoa é regravada sob a mesma trava que a aplicação usa, recalculando na hora, então uma edição feita entre o plano e a gravação não é sobrescrita.

Risco residual, contado no plano (evento `SHARED_OVERRIDES`): o PR 1A lê overrides por pessoa, sem escritório. Em rollback, o override que um escritório deu a uma conta compartilhada valeria nos outros. Com contagem maior que zero, a FORGE decide antes do rollback (por exemplo, revogar esses overrides). O script não apaga nada.

Ordem do rollback: 1) rodar o espelho e conferir que o plano ficou vazio; 2) tratar `SHARED_OVERRIDES`; 3) voltar a imagem do PR 1A. Não há migration no PR 1B, então o banco não muda de forma.
