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

Overrides ainda sem vínculo vão para o vínculo que ficou `ACTIVE`, **nunca para mais de um**. Se nenhum vínculo da pessoa ficou `ACTIVE`, os overrides continuam sem vínculo e não valem no PR 1B.

O backfill é idempotente: só toca vínculo `PENDING`. O `UPDATE` confere `PENDING` de novo, então o que a aplicação gravou entre o plano e a gravação não é sobrescrito.

### Como rodar

```bash
npx tsx scripts/organizacao/backfill-rbac-vinculos.ts                       # planeja e confere, não grava
npx tsx scripts/organizacao/backfill-rbac-vinculos.ts --aplicar             # grava (banco local)
npx tsx scripts/organizacao/backfill-rbac-vinculos.ts --escritorio=<id>     # só um escritório
```

Fora de banco local, gravar exige `--confirmar=<nome do banco>`, e a execução em produção é da FORGE. A saída tem só ids e contagens: `PLAN` por escritório/estado/motivo, `REVIEW` por vínculo, `APPLIED` e `INTEGRITY`.

`INTEGRITY.ok` exige zero pendentes e zero vínculos com cargo, departamento ou gestor de outro escritório, além de zero overrides sem dono. `REVIEW` não reprova: é restrição deliberada, só contada.

## 4. Escrita dupla (PR 1A)

Quem grava cargo, departamento ou gestor no `User` passa a gravar o vínculo do escritório da ação na mesma transação:

- `users/repository.ts`: `createUser` (vínculo nasce `ACTIVE`), `updateUser` (via `syncMembershipRbac`) e os overrides com `membershipId`. `removeUserFromTenant` tira a pessoa removida do papel de gestor nos vínculos **daquele** escritório; os overrides do vínculo removido saem junto (FK em cascata).
- `platform/provision-tenant.ts` e `platform/bootstrap-master.ts`: o titular nasce com o cargo Administrador e `legacyRole = ADMIN` no vínculo.
- Fora da escrita dupla, de propósito: `scripts/legispro-migration/*` e as seeds de desenvolvimento criam vínculos `PENDING`, que o backfill preenche.

No PR 1A nada **lê** esses campos para autorizar. Limitação do PR 1A, corrigida no PR 1B: em conta compartilhada, salvar permissões num escritório substituía os overrides da pessoa inteira.

## 5. Plano de PRs e ordem de deploy

### PR 1A — fundação de dados (este)

- Migration aditiva `20261207120000_membership_rbac`: colunas novas em `TenantMembership`, `membershipId` em `UserPermissionOverride`, CHECKs de vocabulário. Nenhum DROP, UPDATE ou DELETE.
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
- `updateUser`: cargo, overrides, departamentos e gestor só no vínculo do escritório da edição (overrides apagados por `membershipId`, não por pessoa).
- `requirePlatformAdmin`: allowlist + `ADMIN` no vínculo do escritório da plataforma.
- Sessões existentes: `getCurrentUser` lê o banco a cada requisição, então nenhum token precisa ser reemitido. A troca de cargo, departamento ou vínculo vale na requisição seguinte.
- Escritório ativo da sessão (`tenant/active-membership.ts`): um vínculo ativo, é ele; dois ou mais, vale o cookie `active_tenant_id` só se apontar para um vínculo da pessoa; sem cookie válido, nenhum escritório (papel `AUTHOR`, nenhuma permissão). `resolveTenantContext` recusa com 409 se o escritório resolvido não for o da sessão.
- Colegas de departamento e equipe só contam com vínculo ativo e `ACTIVE` no escritório: o departamento gravado num vínculo em `REVIEW`, ou o adicional de quem saiu, não amplia o escopo de ninguém. Remover o vínculo também tira a pessoa dos departamentos adicionais e da gestão de departamentos daquele escritório.
- Gestor de departamento (`Department.managerId`) precisa ter vínculo ativo no escritório.
- Conta compartilhada (2+ vínculos ativos): e-mail, senha, reset de senha e status são da conta e não mudam a partir de um escritório (409). Quem resolve é a própria pessoa (perfil, "esqueci a senha") ou o suporte. Revogar sessões continua permitido, porque só reduz acesso.
- Testes: `src/lib/permissions/membership-authz.integration.test.ts` (PostgreSQL) cobre a mesma pessoa em dois escritórios com cargo, papel, departamento, gestor e override diferentes, com o cadastro global preenchido de propósito como administrador; `ADMIN` só no escritório do vínculo; override de A sem efeito em B; edição em B sem efeito em A; `PENDING`/`REVIEW` sem acesso; sessão ambígua sem escritório; troca de departamento mudando o escopo `DEPARTMENT`; gestor só no próprio escritório; conta compartilhada; espelho legado; revogação preservando o acesso em A.

### PR 1C — Bearer legado e rede de vínculos

- Remover `getTokenFromRequest`/`authenticateRequest` de `src/lib/auth.ts`. Nenhuma rota, script ou teste usa (verificado em 2026-12-07). Esse caminho aceitava o JWT de sessão por header `Authorization`, à parte do cookie.
- Revisar a rede de vínculos entre módulos (cliente → processo → ação → prazo/audiência → publicação → agenda) com o escopo por vínculo, sem ampliar nenhum escopo automaticamente.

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
