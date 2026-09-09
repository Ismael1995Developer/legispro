# DEPLOYMENT VPS — Primeiro ambiente isolado do LegisPro (Fase 1.3A)

> Este documento prepara o terreno para o PRIMEIRO deploy do LegisPro. **Nenhum deploy foi feito nesta fase** — os artefatos aqui (compose, bootstrap, healthcheck) foram criados e validados localmente/contra o banco paralelo, nunca executados na VPS. Quem for fazer o deploy real (outra sessão de IA, ou um humano) deve seguir este roteiro passo a passo.
>
> **Regra permanente**: este ambiente NUNCA compartilha infraestrutura com a Karine — repositório diferente (`website-jur-dico-karine`), compose diferente, rede Docker diferente, volumes diferentes, banco diferente, domínio diferente (nenhum ainda). Nada aqui altera `docker-compose.yml`/`docker-entrypoint.sh`/`scripts/init-db.js` da raiz do repo (que continuam existindo só como herança do fork original — não são o deploy real da Karine, que vive no outro repositório, mas mesmo assim ficam intocados por precaução).

## 1. Arquitetura

```
Operador (browser local)
   │
   │  SSH tunnel (ssh -L PORTA_LOCAL:127.0.0.1:LEGISPRO_HOST_PORT usuario@vps)
   ▼
VPS — 127.0.0.1:LEGISPRO_HOST_PORT
   │
   ▼
┌──────────────────────────── rede legispro_internal (bridge) ────────────────────────────┐
│                                                                                             │
│  legispro_app (Next.js standalone, porta 3000 interna)                                    │
│      │                                                                                     │
│      ├── volume legispro_uploads       (/app/public/uploads)                              │
│      ├── volume legispro_import_files  (/app/var/imports)                                 │
│      │                                                                                     │
│      ▼                                                                                     │
│  legispro_postgres (postgres:16-alpine, porta 5432 — NUNCA publicada no host)             │
│      └── volume legispro_pg_data                                                          │
│                                                                                             │
│  migrate (one-shot — `docker compose run --rm migrate`, nunca sobe com `up`)              │
└─────────────────────────────────────────────────────────────────────────────────────────┘
```

Sem Nginx Proxy Manager, sem Cloudflare, sem domínio público, sem Watchtower — todos esses fazem parte do pipeline pull-based da Karine (`docs/infra/DEPLOY-CICD.md`, `DEPLOY_E_ROLLBACK.md`), que não se aplica aqui. A imagem do LegisPro é construída LOCALMENTE na VPS a partir do clone do repositório privado `Ismael1995Developer/legispro` — nunca publicada no Docker Hub (o LegisPro é proprietário).

## 2. Pré-requisitos na VPS

- Docker Engine + Docker Compose v2 (`docker compose version`).
- Acesso de leitura ao repositório privado `Ismael1995Developer/legispro` (chave SSH de deploy ou token, configurado FORA deste documento — segredo de infraestrutura, nunca no repo).
- Porta livre para `LEGISPRO_HOST_PORT` — a IA/operador da VPS decide o valor depois de um inventário real das portas já em uso (Karine, outros serviços). Este repositório não fixa nenhuma porta.
- Nenhuma dependência da stack da Karine (Postgres, rede `npm_default`, volumes) — o LegisPro não se conecta a nada disso.

## 3. Compose project

Arquivo: [`deploy/legispro/docker-compose.yml`](../../deploy/legispro/docker-compose.yml). Nomeado explicitamente `name: legispro` (evita colisão de projeto Compose com qualquer outro diretório). Serviços:

| Serviço             | Container           | Função                                                                                               |
| ------------------- | ------------------- | ---------------------------------------------------------------------------------------------------- |
| `legispro_app`      | `legispro_app`      | Aplicação Next.js standalone. Entrypoint `node server.js` — nada mais (ver seção 6).                 |
| `migrate`           | `legispro_migrate`  | One-shot `prisma migrate deploy`. Nunca sobe com `up`; roda só via `run --rm migrate` (ver seção 5). |
| `legispro_postgres` | `legispro_postgres` | PostgreSQL 16-alpine, banco `legispro`.                                                              |

Nenhum nome, container, volume ou rede reaproveita algo da Karine (`website_karine`/`karine_postgres`/`karine_pg_data`/`karine_blog_uploads`/`npm_default` — auditado, zero ocorrências operacionais no arquivo novo).

## 4. Rede e banco

- Rede `legispro_internal` (bridge normal, **não** `internal: true` — o app precisa de saída para Google/Meta/SMTP quando essas integrações forem habilitadas por um tenant real). O isolamento do Postgres não vem de bloquear a rede inteira, vem de nunca publicar a porta dele.
- `legispro_postgres` **não tem `ports:`** — inacessível do host e da internet, só alcançável por `legispro_app`/`migrate` via o nome do serviço dentro de `legispro_internal`. Nunca usar `5432:5432` nem qualquer `host:5432`.
- Banco: `legispro` — usuário `legispro` — senha lida de `LEGISPRO_DB_PASSWORD` (obrigatória, sem default; `docker compose config` falha explicitamente se não for definida — ver `:?` no compose).

## 5. Migration — operação explícita (DEPLOY-2)

O padrão antigo (herdado da Karine, em `docker-entrypoint.sh` da raiz do repo — **não usado por este compose**) fazia `prisma migrate deploy` automaticamente a cada boot, com até 10 tentativas, e **seguia em frente mesmo se a migration falhasse**. Isto é inaceitável para o LegisPro: uma migration ruim afeta N tenants, não um escritório.

**Novo fluxo — sempre nesta ordem, sempre manual:**

```bash
cd /caminho/do/repo/legispro
docker compose -f deploy/legispro/docker-compose.yml build

docker compose -f deploy/legispro/docker-compose.yml run --rm migrate
# ↑ Se o exit code não for 0, PARE AQUI. Não suba o app. Investigue o erro,
#   restaure de um backup se necessário (docs/legispro/BACKUP_E_RESTORE.md),
#   e só então tente de novo.

docker compose -f deploy/legispro/docker-compose.yml up -d legispro_app
```

Não existe `depends_on` do `legispro_app` sobre `migrate` no compose — de propósito. Se houvesse, `docker compose up` tentaria rodar a migration implicitamente a cada subida, o que é exatamente o comportamento antigo que este documento existe para eliminar. A trava é PROCEDURAL (o operador/script segue o roteiro acima), não automática — registrar isso é intencional, não um esquecimento.

## 6. Entrypoint (DEPLOY-3)

`legispro_app` sobrescreve o `ENTRYPOINT`/`CMD` da imagem com `entrypoint: ["node", "server.js"]` diretamente no compose — nunca chama `docker-entrypoint.sh` (que continua existindo na raiz do repo só para a herança do fork, sem ser referenciado por este compose). Isso significa: sem migration automática, sem seed automático, sem criação de usuário automática, sem purge de Cloudflare. A aplicação só inicia o servidor Next.js, já com as migrations aplicadas manualmente no passo anterior.

## 7. Cloudflare

Não há Cloudflare neste primeiro ambiente (sem domínio público ainda). `CF_ZONE_ID`/`CF_API_TOKEN` nem aparecem no compose do LegisPro — o purge automático de cache é uma particularidade do `docker-entrypoint.sh` da Karine, que este fluxo não usa.

## 8. Bootstrap do Platform Master (DEPLOY-4)

Script: [`scripts/bootstrap-platform-master.ts`](../../scripts/bootstrap-platform-master.ts) (lógica testada em [`src/lib/platform/bootstrap-master.ts`](../../src/lib/platform/bootstrap-master.ts)). **Nunca roda automaticamente** — nem no boot do container, nem em nenhum hook. É uma ação manual, única vez, depois que `legispro_app` já está de pé (roda contra o mesmo `DATABASE_URL`, então precisa de rede até o Postgres — mais simples de rodar de dentro de um container temporário na mesma rede, ou via túnel até a porta do Postgres exposta só localmente durante o bootstrap).

### O que cria (idempotente, ver seção 8.3)

1. **Tenant interno da plataforma** `leadforge-platform` (`id`/`slug` = `leadforge-platform`, `name` = "LeadForge Digital — LegisPro Platform", `status` = `ACTIVE`) — **nunca a Karine**. A Karine será migrada depois, como tenant piloto, por processo próprio (`MIGRACAO_KARINE.md`) — este bootstrap não cria nem toca em nada relacionado a ela.
2. **TenantUnit** primária (`isPrimary: true`, nome "LeadForge Digital").
3. **Role "Administrador"** tenant-scoped, com TODAS as permissões do catálogo (`scope: ALL`) — reaproveita `src/lib/permissions/catalog.ts` + `role-templates.ts`, a MESMA lógica de `prisma/seed-rbac.ts`. Nenhum sistema de permissão novo foi inventado.
4. **User Master** — `name`/`email` vêm de configuração externa (`PLATFORM_MASTER_NAME`/`PLATFORM_MASTER_EMAIL`), NUNCA hardcoded no código. `passwordHash` via bcrypt (10 rounds, mesmo custo de `src/lib/auth.ts`). `role: "ADMIN"` (legado, mantém `requireAdmin()`/`requireStaff()` funcionando), `status: "ACTIVE"`, `active: true`, `roleId` apontando para o cargo Administrador acima, **`mustChangePassword: true`** (login já força a troca no primeiro acesso — `src/app/painel/trocar-senha`).
5. **TenantMembership** — `tenant: leadforge-platform`, `user: Master`, `role: "owner"`, `active: true`.

### 8.1 Entradas (nunca hardcoded)

```
PLATFORM_MASTER_NAME
PLATFORM_MASTER_EMAIL
PLATFORM_MASTER_PASSWORD_FILE   (preferido — o valor nunca aparece em
                                  `docker inspect`/`ps`/histórico de shell)
   ou, como alternativa direta:
PLATFORM_MASTER_PASSWORD
```

### 8.2 Uso

```bash
# Dentro de um container com acesso à rede legispro_internal e ao mesmo
# DATABASE_URL do app (ex.: `docker compose run --rm legispro_app sh`, ou
# um container ad-hoc na mesma rede):
PLATFORM_MASTER_NAME="Nome Sobrenome" \
PLATFORM_MASTER_EMAIL="master@exemplo.com" \
PLATFORM_MASTER_PASSWORD_FILE=/run/secrets/platform_master_password \
npx tsx scripts/bootstrap-platform-master.ts
```

Saída esperada (1ª execução):

```
MASTER_CREATED
PLATFORM_MASTER_USER_ID=<id>
```

Saída esperada (execuções seguintes, Master já existe):

```
MASTER_EXISTS
PLATFORM_MASTER_USER_ID=<id>
```

**Nunca loga senha nem hash**, em nenhum caminho (sucesso, erro, ou `MASTER_EXISTS`).

### 8.3 Idempotência

Segunda execução com o mesmo `PLATFORM_MASTER_EMAIL`: **não duplica** Tenant/TenantUnit/Role/TenantMembership/User, e **não reseta a senha** — mesmo que `PLATFORM_MASTER_PASSWORD`/`PLATFORM_MASTER_PASSWORD_FILE` apontem para um valor diferente do da primeira execução. A identidade do Master é o e-mail: se um `User` com aquele e-mail já existe, a função retorna `MASTER_EXISTS` imediatamente, sem tocar em mais nada. Provado com testes reais contra o banco paralelo — ver seção 12.

### 8.4 Platform Admin — sem bypass cross-tenant

O bootstrap **não cria** nenhuma flag `isMaster`/`isSuperAdmin`/`role=SUPER_ADMIN` no banco. A arquitetura de "Platform Admin" continua sendo exclusivamente a allowlist `PLATFORM_ADMIN_USER_IDS` (`src/lib/tenant/context.ts`, `isPlatformAdmin`), lida de variável de ambiente — nunca derivada de uma coluna do banco ou de um claim que o cliente possa manipular. Depois do bootstrap, pegue o `PLATFORM_MASTER_USER_ID` impresso (não é segredo, é só um id numérico) e coloque-o em `PLATFORM_ADMIN_USER_IDS` no `.env` do compose:

```
PLATFORM_ADMIN_USER_IDS=<id>
```

Isto **não muda** `resolveTenantContext` nem qualquer outra regra de resolução de tenant — ser Platform Admin não isenta o Master de `TenantMembership` para operar dentro de um tenant. Nenhuma alteração foi feita nessa regra (mesma auditoria de `FINAL_MULTITENANCY_AUDIT.md`).

## 9. Seeds (DEPLOY-5)

`scripts/init-db.js` (raiz do repo) é o bootstrap LEGADO da Karine/blog — `BLOG_ADMIN_*`/`DEV_ADMIN_*`/posts/document templates/`SystemOption` **globais, sem `tenantId`**. Este fluxo **não é usado** para criar o Master do LegisPro nem é referenciado pelo compose novo. Se, no futuro, algum seed de dado tenant-aware for necessário para o tenant `leadforge-platform`, ele precisa receber `tenantId` explícito — nenhum model tenant-aware deve ser semeado sem isso. Nenhum dado da Karine é carregado dentro do tenant interno LeadForge por este bootstrap.

## 10. Dockerfile e imagem (DEPLOY-6)

- Runtime mantido em `node:20-alpine` — igual ao CI (`.github/workflows/*.yml`, `node-version: "20"`), já validado; não trocado nesta fase por decisão explícita.
- **Achado corrigido nesta fase**: não existia `.dockerignore`. O builder faz `COPY . .`, então sem esse arquivo, `.env`/`.git`/`node_modules` locais entrariam inteiros no contexto de build e potencialmente numa layer da imagem. Criado [`/.dockerignore`](../../.dockerignore) excluindo segredos (`.env*`), controle de versão (`.git`), dependências locais (`node_modules`) e build outputs locais.
- **Achado corrigido nesta fase**: o `.dockerignore` recém-criado estava, ele mesmo, listado no `.gitignore` da raiz — ou seja, nunca seria versionado, e um `git clone` na VPS não o traria. Removida essa entrada do `.gitignore`.
- Imagem **nunca publicada no Docker Hub** — `image: legispro-app:local` no compose, construída localmente via `build:` a partir do clone do Git privado. Nenhum `docker push` em lugar nenhum deste repositório para essa imagem.

## 11. Healthcheck (DEPLOY-7)

`GET /api/health` ([`src/app/api/health/route.ts`](../../src/app/api/health/route.ts)) — rota pública de propósito (um healthcheck do Docker não tem cookie de sessão), mas a resposta **nunca** contém `DATABASE_URL`, versão de dependência, segredo ou stack trace: sucesso é `{"status":"ok"}` (200), falha é `{"status":"error"}` (503) — o motivo real da falha fica só no `console.error` do servidor, nunca na resposta HTTP. Testado (mockado) confirmando que a mensagem de erro real (que poderia conter a connection string) nunca vaza no corpo da resposta.

## 12. Storage (DEPLOY-8)

Dois volumes, exclusivos do LegisPro, sem qualquer volume da Karine:

- `legispro_uploads` → `/app/public/uploads` (equivalente ao `BLOG_UPLOAD_DIR` da Karine, mesma variável de ambiente reaproveitada — é config genérica da app, não específica da Karine — mas volume Docker completamente separado).
- `legispro_import_files` → `/app/var/imports` (equivalente ao `IMPORT_STORAGE_DIR`).

## 13. Primeira inicialização — roteiro completo

```bash
# 1. Clonar o repo privado na VPS
git clone git@github.com:Ismael1995Developer/legispro.git
cd legispro
git checkout feat/legispro-saas-foundation   # ou a branch que for mergeada em main

# 2. Preencher os segredos (nunca versionado)
cp deploy/legispro/.env.example deploy/legispro/.env
# editar deploy/legispro/.env: LEGISPRO_DB_PASSWORD, JWT_SECRET,
# LEGISPRO_HOST_PORT (porta livre escolhida pela infra)

# 3. Build da imagem (local, a partir do Git privado — nunca Docker Hub)
docker compose -f deploy/legispro/docker-compose.yml build

# 4. Subir só o Postgres primeiro
docker compose -f deploy/legispro/docker-compose.yml up -d legispro_postgres

# 5. Migration — EXPLÍCITA, e só prossiga se o exit code for 0
docker compose -f deploy/legispro/docker-compose.yml run --rm migrate

# 6. Subir a aplicação
docker compose -f deploy/legispro/docker-compose.yml up -d legispro_app

# 7. Confirmar saúde
docker compose -f deploy/legispro/docker-compose.yml ps
curl -s http://127.0.0.1:$LEGISPRO_HOST_PORT/api/health

# 8. Bootstrap do Platform Master (ver seção 8) — uma única vez
PLATFORM_MASTER_NAME="..." PLATFORM_MASTER_EMAIL="..." \
PLATFORM_MASTER_PASSWORD_FILE=... \
docker compose -f deploy/legispro/docker-compose.yml run --rm legispro_app \
  npx tsx scripts/bootstrap-platform-master.ts

# 9. Copiar o PLATFORM_MASTER_USER_ID impresso para
#    PLATFORM_ADMIN_USER_IDS em deploy/legispro/.env, depois:
docker compose -f deploy/legispro/docker-compose.yml up -d legispro_app
```

## 14. Rollback

- **Sem migration envolvida**: `docker compose -f deploy/legispro/docker-compose.yml up -d --build legispro_app` a partir de um commit anterior (`git checkout <commit-anterior>` antes do `build`). Sem Watchtower/`:latest` aqui — o rollback é local e explícito.
- **Com migration envolvida**: mesma regra já vigente no resto do projeto (`DEPLOY_E_ROLLBACK.md` seção 5) — nenhuma migration crítica sem backup validado antes e SQL de rollback conhecido ANTES de aplicar para frente. Ver `docs/legispro/BACKUP_E_RESTORE.md` para a estratégia de backup (proposta, ainda não executada).
- Nenhum mecanismo de rollback de um clique existe ainda — ação manual, documentada aqui para não ser inventada sob pressão durante um incidente real.

## 15. Acesso — SSH tunnel, nunca público

Este primeiro ambiente **não é público**. Nenhum domínio aponta para ele, nenhum Nginx/Cloudflare na frente.

```
browser local
   ↓
ssh -L 3000:127.0.0.1:$LEGISPRO_HOST_PORT usuario@vps
   ↓
http://127.0.0.1:3000  (no navegador local)
   ↓
túnel SSH
   ↓
127.0.0.1:$LEGISPRO_HOST_PORT na VPS
   ↓
container legispro_app
```

`LEGISPRO_BIND_ADDRESS=127.0.0.1` (default do compose) garante que a porta do app só escuta localmente na VPS — inacessível de fora mesmo sem firewall adicional. Quando um domínio real existir, este documento precisa ser revisado antes de qualquer exposição pública (Nginx/Cloudflare/TLS ficam fora do escopo desta fase, de propósito).

## 16. Nunca compartilhar infraestrutura com a Karine

Resumo do que já está garantido pelos artefatos desta fase, reforçado aqui para quem for operar:

- Repositório: `legispro` (este), nunca `website-jur-dico-karine`.
- Compose: `deploy/legispro/docker-compose.yml`, nunca `docker-compose.yml` da raiz (que é herança do fork, intocada).
- Rede: `legispro_internal`, nunca `npm_default`.
- Banco: `legispro_postgres`/banco `legispro`, nunca `karine_postgres`/`karine_dev`/`karine_pg_data`.
- Volumes: `legispro_uploads`/`legispro_import_files`/`legispro_pg_data`, nunca `karine_blog_uploads`/`karine_import_files`/`karine_pg_data`.
- Tenant: `leadforge-platform` (interno da plataforma), nunca um tenant `karine` — a migração da Karine como tenant piloto é um processo à parte (`MIGRACAO_KARINE.md`), não parte deste bootstrap.

## 17. O que esta fase NÃO fez

- Não fez deploy real na VPS (nenhum comando desta seção foi executado fora do ambiente local/paralelo desta sessão).
- Não criou domínio público, não configurou Nginx/Cloudflare/TLS.
- Não criou o tenant Karine.
- Não alterou `docker-compose.yml`/`docker-entrypoint.sh`/`scripts/init-db.js` da raiz (herança do fork, usada só como referência de comparação).
- Não modificou `main`, não tocou produção da Karine.
