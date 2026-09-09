# DEPLOYMENT VPS — Primeiro ambiente isolado do LegisPro (Fase 1.3A/1.3B)

> Este documento prepara o terreno para o PRIMEIRO deploy do LegisPro. **Nenhum deploy foi feito nesta fase** — os artefatos aqui (workflow de publicação, compose, bootstrap, healthcheck) foram criados e validados localmente/contra o banco paralelo/com build Docker local de TESTE nesta máquina de desenvolvimento, nunca executados na VPS nem publicados de verdade no Docker Hub. Quem for fazer o deploy real (outra sessão de IA, ou um humano) deve seguir este roteiro passo a passo.
>
> **Fase 1.3B — mudança de arquitetura**: a VPS NÃO clona o repositório, NÃO roda `npm ci`, NÃO roda `docker build`, e NÃO tem working tree de código-fonte nenhuma. A VPS só faz `docker compose pull` de uma imagem PRIVADA já publicada pelo GitHub Actions. Ver seção 1.
>
> **Regra permanente**: este ambiente NUNCA compartilha infraestrutura com a Karine — repositório diferente (`website-jur-dico-karine`), compose diferente, rede Docker diferente, volumes diferentes, banco diferente, domínio diferente (nenhum ainda). Nada aqui altera `docker-compose.yml`/`docker-entrypoint.sh`/`scripts/init-db.js` da raiz do repo (que continuam existindo só como herança do fork original — não são o deploy real da Karine, que vive no outro repositório, mas mesmo assim ficam intocados por precaução).

## 1. Arquitetura

```
GitHub (Ismael1995Developer/legispro, PRIVADO)
   │
   │  workflow_dispatch manual (.github/workflows/docker-publish.yml)
   ▼
GitHub Actions
   │  1. valida (typecheck/lint/format/testes/build — mesma bateria do CI)
   │  2. build da imagem (Buildx)
   │  3. testa a imagem (server.js / Prisma CLI / bootstrap Master CLI —
   │     sem conectar em banco nenhum, ambiente efêmero)
   │  4. só se tudo passou: publica
   ▼
Docker Hub — ismaelcodedev/legispro (repositório PRIVADO)
   tag = <commit SHA completo>, NUNCA "latest"
   │
   │  docker compose pull   (manual, na VPS)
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
│      ├── bind (ro) /opt/legispro/secrets → /run/secrets                                   │
│      │                                                                                     │
│      ▼                                                                                     │
│  legispro_postgres (postgres:16-alpine, porta 5432 — NUNCA publicada no host)             │
│      └── volume legispro_pg_data                                                          │
│                                                                                             │
│  migrate (one-shot — `docker compose run --rm migrate`, nunca sobe com `up`)              │
│  bootstrap_master (one-shot — `docker compose run --rm bootstrap_master`, idem)           │
└─────────────────────────────────────────────────────────────────────────────────────────┘
```

Sem Nginx Proxy Manager, sem Cloudflare, sem domínio público, sem Watchtower — todos esses fazem parte do pipeline pull-based da Karine (`docs/infra/DEPLOY-CICD.md`, `DEPLOY_E_ROLLBACK.md`), que não se aplica aqui. A imagem do LegisPro é PRIVADA no Docker Hub, construída SOMENTE pelo GitHub Actions a partir do repositório privado — a VPS nunca vê código-fonte, nunca constrói nada.

## 2. Pré-requisitos

**Na VPS**: só Docker Engine + Docker Compose v2 (`docker compose version`) e credenciais para autenticar no Docker Hub (`docker login`, para o `pull` de um repositório privado funcionar). Nada de Git, Node, npm — não são necessários.

**No GitHub**: já existem os secrets do repositório (Settings → Secrets and variables → Actions) — `DOCKERHUB_USER` e `DOCKERHUB_TOKEN` (um access token do Docker Hub com escopo de push, não a senha da conta). Nunca hardcoded em lugar nenhum, nunca impressos em log. `docker-publish.yml` usa SOMENTE esses dois — nunca as secrets de SSH/deploy que também já existem no repositório (`SERVER_HOST`/`SERVER_PORT`/`SERVER_USER`/`SERVER_SSH_KEY`/`APP_PATH_*`, do pipeline pull-based da Karine): este workflow não faz SSH, não acessa a VPS, não faz deploy — só testa/builda/publica a imagem.

**No Docker Hub** — PRÉ-REQUISITO OPERACIONAL que este documento e o workflow NÃO conseguem verificar/garantir via API com segurança (não inventamos confirmação):

```
Docker Hub repository: ismaelcodedev/legispro
Visibility: PRIVATE
```

Confirme manualmente em hub.docker.com antes do primeiro `workflow_dispatch` — o workflow (`.github/workflows/docker-publish.yml`) emite um aviso lembrando disso, mas não checa.

## 3. Publicação da imagem (GitHub Actions → Docker Hub)

Workflow: [`.github/workflows/docker-publish.yml`](../../.github/workflows/docker-publish.yml) — disparo SOMENTE `workflow_dispatch` (nunca automático a cada push). Dois jobs:

1. **`validate`** — mesma bateria do CI (`prisma validate`, `typecheck`, `lint`, `format:check`, `npm test`, `npm run build`) rodada de novo, self-contained, antes de sequer tentar construir a imagem.
2. **`build-and-push`** — Buildx constrói a imagem localmente no runner (`load: true`, ainda não publicada), roda o smoke test (seção 10), e SÓ SE tudo passar, publica com `docker push` — nenhuma imagem que falhe o smoke test chega ao Docker Hub.

Tag: **sempre o commit SHA completo** (`ismaelcodedev/legispro:<sha>`) — nunca `latest`, nunca uma tag mutável. Isso é o que torna o rollback (seção 13) trivial e seguro: mudar uma variável, nunca reconstruir.

`public_url` (input do `workflow_dispatch`, default `http://127.0.0.1`) vira `NEXT_PUBLIC_SITE_URL`/`NEXT_PUBLIC_API_URL` — variáveis **compiladas dentro do bundle do Next.js**, não lidas em runtime. **Mudar o domínio depois exige publicar uma imagem NOVA** (rodar o workflow de novo com o `public_url` certo) — trocar só a env var do compose na VPS não tem efeito nenhum sobre essas duas.

## 4. Estrutura na VPS

```
/opt/legispro/
├── infra/     # deploy/legispro/docker-compose.yml + .env (copiados manualmente,
│              # não um clone — ver seção 12)
├── secrets/   # database_password, jwt_secret, platform_master_password
│              # (mode 600, nunca no repositório — ver seção 5)
├── data/      # nada aqui diretamente — os volumes Docker nomeados
│              # (legispro_pg_data/legispro_uploads/legispro_import_files)
│              # são gerenciados pelo Docker, não bind mounts manuais
├── shared/    # reservado para uso futuro (nada nesta fase)
├── backups/   # dumps do Postgres (ver docs/legispro/BACKUP_E_RESTORE.md)
└── logs/      # logs persistidos fora do container, se/quando configurado
```

**Nunca existe**: `src/`, `node_modules/`, `.git/`, ou qualquer working tree de código. `infra/` tem só o compose (copiado do repo, não um clone) e o `.env` local (nunca versionado).

## 5. Secrets (SECURITY-2) — arquivos protegidos, nunca valores literais

Três arquivos em `/opt/legispro/secrets/` (`LEGISPRO_SECRETS_DIR` no `.env`), cada um **mode 600**, nunca criados no repositório, nunca com conteúdo em nenhum `.env.example`:

```bash
mkdir -p /opt/legispro/secrets
chmod 700 /opt/legispro/secrets

openssl rand -base64 32 > /opt/legispro/secrets/database_password
openssl rand -base64 48 > /opt/legispro/secrets/jwt_secret
openssl rand -base64 24 > /opt/legispro/secrets/platform_master_password   # ou uma senha escolhida à mão

chmod 600 /opt/legispro/secrets/*
```

| Arquivo                    | Lido por                                                                                                                            | Variável que aponta pro arquivo                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `database_password`        | `legispro_postgres` (nativo da imagem oficial), `legispro_app`, `migrate`, `bootstrap_master` (via `docker-entrypoint-legispro.sh`) | `POSTGRES_PASSWORD_FILE` / `LEGISPRO_DB_PASSWORD_FILE` |
| `jwt_secret`               | `legispro_app` (`getJwtSecret()`, `src/lib/jwt-secret.ts`)                                                                          | `JWT_SECRET_FILE`                                      |
| `platform_master_password` | só `bootstrap_master`, só na primeira execução                                                                                      | `PLATFORM_MASTER_PASSWORD_FILE`                        |

**`docker inspect`**: nenhum desses três valores aparece como literal em `Config.Env` — só os CAMINHOS dos arquivos (`/run/secrets/database_password` etc.) e, para `legispro_postgres`/`legispro_app`/`migrate`/`bootstrap_master`, a variável aponta pro arquivo, nunca embute o valor. `JWT_SECRET`/`LEGISPRO_DB_PASSWORD`/`PLATFORM_MASTER_PASSWORD` (as versões SEM `_FILE`) continuam funcionando como fallback (dev local, testes) mas nunca são usadas neste compose de produção.

**Regra dura**: arquivo informado (`*_FILE` definida) e ilegível é HARD FAIL — `getJwtSecret()`, `readMasterPassword()` e `docker-entrypoint-legispro.sh` nunca caem silenciosamente para um fallback nesse caso (mascararia um erro de configuração real). Nunca logam o valor lido, em nenhum caminho, sucesso ou erro.

## 6. Compose project

Arquivo: [`deploy/legispro/docker-compose.yml`](../../deploy/legispro/docker-compose.yml). Nomeado explicitamente `name: legispro`. Serviços:

| Serviço             | Container                   | Função                                                                                                                                 |
| ------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `legispro_app`      | `legispro_app`              | Aplicação Next.js standalone. `entrypoint-legispro.sh` monta `DATABASE_URL` a partir do secret file, depois `command: node server.js`. |
| `migrate`           | `legispro_migrate`          | One-shot `prisma migrate deploy`. Nunca sobe com `up`; roda só via `run --rm migrate` (ver seção 8).                                   |
| `bootstrap_master`  | `legispro_bootstrap_master` | One-shot, bootstrap do Platform Master. Nunca sobe com `up`; roda só via `run --rm bootstrap_master` (ver seção 9).                    |
| `legispro_postgres` | `legispro_postgres`         | PostgreSQL 16-alpine, banco `legispro`.                                                                                                |

**Fase 1.3B — nenhum serviço tem `build:`** (auditado: `grep -c "^\s*build:" deploy/legispro/docker-compose.yml` → 0). Todos os três serviços da aplicação (`legispro_app`/`migrate`/`bootstrap_master`) usam a MESMA imagem versionada:

```
image: "${LEGISPRO_IMAGE_REPOSITORY:-ismaelcodedev/legispro}:${LEGISPRO_IMAGE_TAG:?...}"
```

`LEGISPRO_IMAGE_TAG` é obrigatória (sem default) — o compose recusa subir sem uma tag explícita, nunca cai para `latest` implicitamente. Nenhum nome, container, volume ou rede reaproveita algo da Karine (`website_karine`/`karine_postgres`/`karine_pg_data`/`karine_blog_uploads`/`npm_default` — auditado, zero ocorrências operacionais).

## 7. Rede e banco

- Rede `legispro_internal` (bridge normal, **não** `internal: true` — o app precisa de saída para Google/Meta/SMTP quando essas integrações forem habilitadas por um tenant real). O isolamento do Postgres não vem de bloquear a rede inteira, vem de nunca publicar a porta dele.
- `legispro_postgres` **não tem `ports:`** — inacessível do host e da internet, só alcançável por `legispro_app`/`migrate`/`bootstrap_master` via o nome do serviço dentro de `legispro_internal`. Nunca usar `5432:5432` nem qualquer `host:5432`.
- Banco: `legispro` — usuário `legispro` — senha lida de arquivo (`database_password`, seção 5), nunca de env var literal.

## 8. Migration — operação explícita (DEPLOY-2)

O padrão antigo (herdado da Karine, em `docker-entrypoint.sh` da raiz do repo — **não usado por este compose**) fazia `prisma migrate deploy` automaticamente a cada boot, com até 10 tentativas, e **seguia em frente mesmo se a migration falhasse**. Isto é inaceitável para o LegisPro: uma migration ruim afeta N tenants, não um escritório.

**Novo fluxo — sempre nesta ordem, sempre manual:**

```bash
cd /opt/legispro/infra
docker compose pull

docker compose run --rm migrate
# ↑ Se o exit code não for 0, PARE AQUI. Não suba o app. Investigue o erro,
#   restaure de um backup se necessário (docs/legispro/BACKUP_E_RESTORE.md),
#   e só então tente de novo.

docker compose up -d legispro_app
```

Não existe `depends_on` do `legispro_app` sobre `migrate` no compose — de propósito. Se houvesse, `docker compose up` tentaria rodar a migration implicitamente a cada subida, o que é exatamente o comportamento antigo que este documento existe para eliminar. A trava é PROCEDURAL (o operador/script segue o roteiro acima), não automática.

## 9. Bootstrap do Platform Master (DEPLOY-4/6)

Serviço one-shot `bootstrap_master`, imagem versionada, EXPLÍCITO — nunca sobe com `up -d`:

```bash
docker compose run --rm bootstrap_master
```

Lógica de verdade em [`src/lib/platform/bootstrap-master.ts`](../../src/lib/platform/bootstrap-master.ts), empacotada em `dist/bootstrap-platform-master.cjs` dentro da imagem (ver seção 10) e invocada por [`scripts/bootstrap-platform-master.ts`](../../scripts/bootstrap-platform-master.ts) (o CLI que vira esse bundle).

### O que cria (idempotente, ver 9.3)

1. **Tenant interno da plataforma** `leadforge-platform` (`id`/`slug` = `leadforge-platform`, `name` = "LeadForge Digital — LegisPro Platform", `status` = `ACTIVE`) — **nunca a Karine**. A Karine será migrada depois, como tenant piloto, por processo próprio (`MIGRACAO_KARINE.md`) — este bootstrap não cria nem toca em nada relacionado a ela.
2. **TenantUnit** primária (`isPrimary: true`, nome "LeadForge Digital").
3. **Role "Administrador"** tenant-scoped, com TODAS as permissões do catálogo (`scope: ALL`) — reaproveita `src/lib/permissions/catalog.ts` + `role-templates.ts`, a MESMA lógica de `prisma/seed-rbac.ts`. Nenhum sistema de permissão novo foi inventado.
4. **User Master** — `name`/`email` vêm de `PLATFORM_MASTER_NAME`/`PLATFORM_MASTER_EMAIL` (config, nunca hardcoded). `passwordHash` via bcrypt (10 rounds). `role: "ADMIN"` (legado), `status: "ACTIVE"`, `active: true`, `roleId` do cargo Administrador, **`mustChangePassword: true`**.
5. **TenantMembership** — `tenant: leadforge-platform`, `user: Master`, `role: "owner"`, `active: true`.

### 9.1 Entradas

```
PLATFORM_MASTER_NAME            (env var direta, não é segredo)
PLATFORM_MASTER_EMAIL           (env var direta, não é segredo)
PLATFORM_MASTER_PASSWORD_FILE   (arquivo — ver seção 5)
```

### 9.2 Saída — três status possíveis

```
MASTER_CREATED
PLATFORM_MASTER_USER_ID=<id>
```

1ª execução bem-sucedida.

```
MASTER_EXISTS
PLATFORM_MASTER_USER_ID=<id>
```

Execuções seguintes — o e-mail já pertence a um usuário com membership `owner` ATIVA em `leadforge-platform` (o único caso legítimo de "já é o Master"). Senha NUNCA é resetada.

```
MASTER_EMAIL_CONFLICT
```

**Fase 1.3B (SECURITY-1)** — HARD FAIL, exit code != 0, **`PLATFORM_MASTER_USER_ID` NUNCA é impresso** neste caso (o tipo de retorno da função nem tem esse campo quando o status é este — impossível vazar por engano). Acontece quando o e-mail já pertence a um `User` que **não** é o Master de verdade:

- existe em outro tenant (nenhuma membership em `leadforge-platform`);
- existe sem nenhuma `TenantMembership`;
- tem membership em `leadforge-platform` mas **revogada** (`active: false`);
- tem membership em `leadforge-platform` **ativa mas não `owner`** (ex.: `role: "member"`).

Nenhuma correção automática em nenhum desses casos — não cria membership, não promove o usuário, não mexe em senha/role/tenant. Exige verificação manual antes de tentar de novo. Nunca loga senha nem hash, em nenhum caminho.

### 9.3 Idempotência

Provada com 9 testes reais contra o banco paralelo (`src/lib/tenant/fase-1-3a-platform-master-bootstrap.integration.test.ts`): 1ª execução cria tudo; 2ª execução com senha diferente retorna `MASTER_EXISTS` sem duplicar nada e sem resetar a senha; os 4 cenários de conflito (outro tenant, sem membership, revogada, `role=member`) retornam `MASTER_EMAIL_CONFLICT` sem nenhuma alteração; só `role=owner` + `active=true` retorna `MASTER_EXISTS`.

### 9.4 Platform Admin — sem bypass cross-tenant

O bootstrap **não cria** nenhuma flag `isMaster`/`isSuperAdmin`/`role=SUPER_ADMIN` no banco. A arquitetura de "Platform Admin" continua sendo exclusivamente a allowlist `PLATFORM_ADMIN_USER_IDS` (`src/lib/tenant/context.ts`, `isPlatformAdmin`), lida de variável de ambiente. Depois de `MASTER_CREATED`, pegue o `PLATFORM_MASTER_USER_ID` impresso (não é segredo, é só um id numérico) e coloque-o em `PLATFORM_ADMIN_USER_IDS` no `.env`:

```
PLATFORM_ADMIN_USER_IDS=<id>
```

Isto **não muda** `resolveTenantContext` nem qualquer outra regra de resolução de tenant — ser Platform Admin não isenta o Master de `TenantMembership` para operar dentro de um tenant. Nenhuma alteração foi feita nessa regra.

## 10. Imagem autossuficiente (DELIVERY-3)

Como a VPS só tem a imagem (nunca o código-fonte), ela precisa conter TUDO necessário para: (1) rodar o Next.js, (2) rodar `prisma migrate deploy`, (3) rodar o bootstrap do Master.

- **(1) e (2)** já garantidos desde antes — `node_modules` completo copiado no `runner` stage (Prisma CLI + engines), `.next/standalone` + `prisma/` (schema + migrations).
- **(3)** — o `Dockerfile` agora tem um passo extra no `builder`: `npm run build:bootstrap` empacota `scripts/bootstrap-platform-master.ts` (que importa `src/lib/platform/bootstrap-master.ts` + `src/lib/permissions/{catalog,role-templates}.ts`) num único arquivo CJS via esbuild (`dist/bootstrap-platform-master.cjs`, ~18kb), com `@prisma/client`/`bcryptjs` como `--external` (resolvidos do `node_modules` já copiado). O `runner` copia SÓ esse arquivo — nunca a árvore `src/`/`scripts/` inteira.

Validado localmente (build Docker de TESTE nesta máquina, não na VPS — ver seção 14):

```
docker run --rm --entrypoint sh <imagem> -c "test -f server.js && echo OK"                              → OK
docker run --rm --entrypoint node <imagem> node_modules/prisma/build/index.js --version                  → versão impressa
docker run --rm --entrypoint node <imagem> dist/bootstrap-platform-master.cjs                             → falha limpa (env vars ausentes), exit 1
```

O mesmo smoke test roda automaticamente em `.github/workflows/docker-publish.yml` antes de qualquer `docker push`.

## 11. Entrypoint (DEPLOY-3/SECURITY-2)

[`docker-entrypoint-legispro.sh`](../../docker-entrypoint-legispro.sh) (raiz do repo, diferente de `docker-entrypoint.sh` da Karine — não alterado) é o entrypoint dos 3 serviços do compose. Faz SOMENTE:

1. Se `LEGISPRO_DB_PASSWORD_FILE` estiver definida: lê o arquivo, monta `DATABASE_URL` em memória (nunca ecoa/loga a senha). Arquivo ilegível → HARD FAIL, exit 1, nunca cai para um `DATABASE_URL` alternativo.
2. `exec "$@"` — roda o `command:` do serviço (`node server.js`, `node node_modules/prisma/... migrate deploy`, ou `node dist/bootstrap-platform-master.cjs`).

**Nunca**: roda migration/seed/bootstrap sozinho, nem chama Cloudflare — isso é decidido pelo `command:` de cada serviço, nunca pelo entrypoint.

## 12. Cloudflare

Não há Cloudflare neste primeiro ambiente (sem domínio público ainda). `CF_ZONE_ID`/`CF_API_TOKEN` nem aparecem no compose do LegisPro — o purge automático de cache é uma particularidade do `docker-entrypoint.sh` da Karine, que este fluxo não usa.

## 13. Seeds

`scripts/init-db.js` (raiz do repo) é o bootstrap LEGADO da Karine/blog — `BLOG_ADMIN_*`/`DEV_ADMIN_*`/posts/document templates/`SystemOption` **globais, sem `tenantId`**. Este fluxo **não é usado** para criar o Master do LegisPro nem é referenciado pelo compose novo. Se, no futuro, algum seed de dado tenant-aware for necessário para o tenant `leadforge-platform`, ele precisa receber `tenantId` explícito. Nenhum dado da Karine é carregado dentro do tenant interno LeadForge por este bootstrap.

## 14. Primeira inicialização — roteiro completo (sem clone, sem build na VPS)

```bash
# 1. Estrutura de diretórios (uma vez)
mkdir -p /opt/legispro/{infra,secrets,data,shared,backups,logs}
chmod 700 /opt/legispro/secrets

# 2. Secrets (ver seção 5 para os comandos completos)
openssl rand -base64 32 > /opt/legispro/secrets/database_password
openssl rand -base64 48 > /opt/legispro/secrets/jwt_secret
openssl rand -base64 24 > /opt/legispro/secrets/platform_master_password
chmod 600 /opt/legispro/secrets/*

# 3. Copiar (NÃO clonar) o compose + .env.example para /opt/legispro/infra
#    (via scp, ou colar o conteúdo — o operador decide o mecanismo; o ponto
#    é que não existe `git clone` nem working tree do repo na VPS)
#    Arquivos: deploy/legispro/docker-compose.yml, deploy/legispro/.env.example
cd /opt/legispro/infra
cp .env.example .env
# editar .env: LEGISPRO_IMAGE_TAG (o commit SHA publicado — seção 3),
# LEGISPRO_HOST_PORT (porta livre escolhida pela infra),
# PLATFORM_MASTER_NAME/EMAIL, LEGISPRO_SECRETS_DIR=/opt/legispro/secrets

# 4. Login no Docker Hub (repositório privado) — login MANUAL do operador
#    na VPS, sem relação com os secrets DOCKERHUB_USER/DOCKERHUB_TOKEN do
#    GitHub Actions (esses só existem no workflow de publicação, seção 3)
docker login -u <usuário do Docker Hub>
# (senha/token pedido interativamente — nunca em texto puro num script)

# 5. Pull da imagem (nunca build)
docker compose pull

# 6. Subir só o Postgres primeiro
docker compose up -d legispro_postgres

# 7. Migration — EXPLÍCITA, e só prossiga se o exit code for 0
docker compose run --rm migrate

# 8. Bootstrap do Platform Master — uma única vez
docker compose run --rm bootstrap_master
# Copiar o PLATFORM_MASTER_USER_ID impresso (só se MASTER_CREATED) para
# PLATFORM_ADMIN_USER_IDS em .env

# 9. Subir a aplicação
docker compose up -d legispro_app

# 10. Confirmar saúde
docker compose ps
curl -s http://127.0.0.1:$LEGISPRO_HOST_PORT/api/health
```

## 15. Rollback — sem rebuild

```bash
cd /opt/legispro/infra
# Editar .env: LEGISPRO_IMAGE_TAG = <SHA anterior conhecido-bom>
docker compose pull
docker compose up -d legispro_app
```

Nenhum rebuild, nenhum clone, nenhum acesso a código-fonte — só troca a tag e faz `pull`/`up` de novo. Isso só funciona porque cada imagem publicada é imutável (tag = SHA completo, nunca `latest` — seção 3): o SHA anterior sempre aponta pro mesmo conteúdo exato.

- **Com migration envolvida**: mesma regra já vigente no resto do projeto (`DEPLOY_E_ROLLBACK.md` seção 5) — nenhuma migration crítica sem backup validado antes e SQL de rollback conhecido ANTES de aplicar para frente. Ver `docs/legispro/BACKUP_E_RESTORE.md`.

## 16. Acesso — SSH tunnel, nunca público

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

`LEGISPRO_BIND_ADDRESS=127.0.0.1` (default do compose) garante que a porta do app só escuta localmente na VPS — inacessível de fora mesmo sem firewall adicional. Quando um domínio real existir, este documento precisa ser revisado antes de qualquer exposição pública (Nginx/Cloudflare/TLS ficam fora do escopo desta fase, de propósito) — e uma imagem NOVA precisa ser publicada com o `public_url` correto (seção 3).

## 17. Nunca compartilhar infraestrutura com a Karine

- Repositório: `legispro` (este), nunca `website-jur-dico-karine`.
- Compose: `deploy/legispro/docker-compose.yml`, nunca `docker-compose.yml` da raiz (herança do fork, intocada).
- Registry: `ismaelcodedev/legispro` (Docker Hub PRIVADO), nunca a imagem/registry da Karine.
- Rede: `legispro_internal`, nunca `npm_default`.
- Banco: `legispro_postgres`/banco `legispro`, nunca `karine_postgres`/`karine_dev`/`karine_pg_data`.
- Volumes: `legispro_uploads`/`legispro_import_files`/`legispro_pg_data`, nunca `karine_blog_uploads`/`karine_import_files`/`karine_pg_data`.
- Tenant: `leadforge-platform` (interno da plataforma), nunca um tenant `karine` — a migração da Karine como tenant piloto é um processo à parte (`MIGRACAO_KARINE.md`), não parte deste bootstrap.

## 18. Validação local desta fase (não é a VPS)

Um `docker build` LOCAL foi rodado nesta máquina de desenvolvimento — nunca na VPS — só para provar que o Dockerfile/compose novos funcionam antes de confiar neles num workflow real: build completo, `docker compose config` validando o compose sem `build:`, e os 3 smoke tests da seção 10 rodados manualmente contra a imagem construída localmente. A imagem de teste foi removida (`docker rmi`) depois — nada foi publicado, nada foi deployado.

## 19. O que esta fase NÃO fez

- Não fez deploy real na VPS (nenhum comando da seção 14 foi executado fora do ambiente local/paralelo desta sessão).
- Não disparou o `workflow_dispatch` de `docker-publish.yml` de verdade (não publicou nenhuma imagem no Docker Hub).
- Não confirmou/alterou a visibilidade do repositório Docker Hub (pré-requisito operacional manual, seção 2).
- Não criou domínio público, não configurou Nginx/Cloudflare/TLS.
- Não criou o tenant Karine.
- Não alterou `docker-compose.yml`/`docker-entrypoint.sh`/`scripts/init-db.js` da raiz (herança do fork, usada só como referência de comparação).
- Não modificou `main`, não tocou produção da Karine.
