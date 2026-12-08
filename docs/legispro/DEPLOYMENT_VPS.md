# DEPLOYMENT VPS — Primeiro ambiente isolado do LegisPro (Fase 1.3A/1.3B/1.3C)

> Este documento prepara o terreno para o PRIMEIRO deploy do LegisPro. **Nenhum deploy foi feito nesta fase** — os artefatos aqui (workflow de publicação, compose, Watchtower, bootstrap, healthcheck) foram criados e validados localmente/contra o banco paralelo/com build Docker local de TESTE nesta máquina de desenvolvimento, nunca executados na VPS nem publicados de verdade no Docker Hub. Quem for fazer o deploy real (outra sessão de IA, ou um humano) deve seguir este roteiro passo a passo.
>
> **Fase 1.3B — mudança de arquitetura**: a VPS NÃO clona o repositório, NÃO roda `npm ci`, NÃO roda `docker build`, e NÃO tem working tree de código-fonte nenhuma. A VPS só faz `docker compose pull` de imagens PRIVADAS já publicadas pelo GitHub Actions. Ver seção 1.
>
> **SHA imutável + `:latest` + Watchtower controlado** (desde 2026-11-13; antes havia a promoção manual `:stable`, removida): cada publicação envia `<commit SHA>` (nunca muda depois de publicado) e, com a opção `publicar_latest` (padrão), a MESMA imagem testada como `:latest`, sem rebuild. Um Watchtower com escopo restrito observa só `legispro_app` e o recria quando `:latest` muda — **publicar com latest é fazer deploy**. `migrate`/`bootstrap_master` continuam usando o SHA explícito escolhido pelo operador, nunca `latest`. Ver seções 3, 3B e 3C.
>
> **Regra permanente**: este ambiente NUNCA compartilha infraestrutura com a Karine — repositório diferente (`website-jur-dico-karine`), compose diferente, rede Docker diferente, volumes diferentes, banco diferente, domínio diferente (nenhum ainda). Nada aqui altera `docker-compose.yml`/`docker-entrypoint.sh`/`scripts/init-db.js` da raiz do repo (que continuam existindo só como herança do fork original — não são o deploy real da Karine, que vive no outro repositório, mas mesmo assim ficam intocados por precaução).

> **Atualização 2026-11-14 (Feature-031.6) — vale sobre o que estiver em contrário nas seções 3B e 8:**
>
> - **O `legispro_app` migra sozinho ao subir.** O comando do serviço é `prisma migrate deploy && exec node server.js`: com o Watchtower recriando o container a cada `:latest`, uma migration nova roda ANTES do servidor. Se a migration falhar, o container não sobe (fica reiniciando) em vez de rodar quebrado. Por isso **não é mais preciso desmarcar `publicar_latest`** quando há migration nova. O serviço `migrate` continua existindo para rodar uma migration à mão contra um SHA específico.
> - **`/api/health` falha (503)** quando a imagem traz migration que o banco não aplicou (responde só a contagem). O healthcheck do Docker passa a acusar isso.
> - **`:latest` só é publicado a partir da `main`.** Disparar o workflow de outro branch publica só o SHA.
> - **Há um serviço `legispro_cron`** que chama `/api/cron/*` (lembretes a cada 15 min, recorrências por hora, SIJ a cada 12 h, retenção do CRM por dia) com o `CRON_SECRET`. Sem ele nada disso rodava.
> - **Variáveis repassadas ao app** (vazio = recurso desligado): `LEGISPRO_PLATFORM_SECRET`, `LEADFORGE_BRIDGE_URL`, `LEADFORGE_PLANO_URL`, `SIJ_API_TOKEN`, `SIJ_BASE_URL`, `TURNSTILE_SECRET_KEY`, `BOOKING_NOTIFY_EMAIL` — ver `deploy/legispro/.env.example`.
> - Node 22 na imagem e no CI.

## 1. Arquitetura

```
GitHub (Ismael1995Developer/legispro, PRIVADO)
   │
   │  workflow_dispatch manual (.github/workflows/docker-publish.yml)
   ▼
GitHub Actions — BUILD
   │  1. valida (typecheck/lint/format/testes/build — mesma bateria do CI)
   │  2. build da imagem (Buildx), com label OCI revision=<commit SHA>
   │  3. testa a imagem (server.js / Prisma CLI / bootstrap Master CLI —
   │     sem conectar em banco nenhum, ambiente efêmero)
   │  4. só se tudo passou: publica <commit SHA>
   │  5. com publicar_latest (padrão): docker tag da MESMA imagem → :latest
   │     (sem rebuild). DECISÃO HUMANA — existe migration nova? então
   │     publique só o SHA, aplique a migration (seção 8) e publique de novo
   ▼
Docker Hub — ismaelcodedev/legispro (repositório PRIVADO)
   tag <commit SHA completo>: IMUTÁVEL, nunca sobrescrita
   tag latest: última publicação feita com publicar_latest
   │
   │  docker compose pull   (manual, na VPS — primeira vez/troca de SHA
   │  de migrate/bootstrap_master)
   │  legispro_watchtower detecta mudança em :latest a cada 300s e faz
   │  pull + recria SÓ legispro_app automaticamente
   ▼
VPS — 127.0.0.1:LEGISPRO_HOST_PORT
   │
   ▼
┌──────────────────────────── rede legispro_internal (bridge) ────────────────────────────┐
│                                                                                             │
│  legispro_app (Next.js standalone, porta 3000 interna) — imagem SEMPRE :latest            │
│      labels: com.centurylinklabs.watchtower.enable=true, .scope=legispro                  │
│      │                                                                                     │
│      ├── volume legispro_uploads       (/app/public/uploads)                              │
│      ├── volume legispro_import_files  (/app/var/imports)                                 │
│      ├── bind (ro) /srv/sistemas/legispro/secrets → /run/secrets                          │
│      │                                                                                     │
│      ▼                                                                                     │
│  legispro_postgres (postgres:16-alpine, porta 5432 — NUNCA publicada no host)             │
│      └── volume legispro_pg_data                                                          │
│                                                                                             │
│  migrate (one-shot — `docker compose run --rm migrate`, imagem = SHA explícito)           │
│  bootstrap_master (one-shot — `docker compose run --rm bootstrap_master`, idem)           │
└─────────────────────────────────────────────────────────────────────────────────────────┘

┌──────────────────────── rede legispro_watchtower_net (bridge, isolada) ──────────────────┐
│  legispro_watchtower (nickfedor/watchtower, versão+digest pinados)                        │
│      --label-enable --scope legispro --interval 300, SEM --cleanup                        │
│      /var/run/docker.sock montado :ro (componente PRIVILEGIADO — ver seção 3C)            │
│      Só alcança legispro_app via label/scope (Docker API pelo socket, não pela rede) —    │
│      nunca alcança legispro_postgres/migrate/bootstrap_master pela rede (rede própria,    │
│      nunca legispro_internal) e não tem motivo pra alcançá-los mesmo assim.                │
└─────────────────────────────────────────────────────────────────────────────────────────┘
```

Sem Nginx Proxy Manager, sem Cloudflare, sem domínio público — isso faz parte do pipeline pull-based da Karine (`docs/infra/DEPLOY-CICD.md`, `DEPLOY_E_ROLLBACK.md`), que não se aplica aqui. A imagem do LegisPro é PRIVADA no Docker Hub, construída SOMENTE pelo GitHub Actions a partir do repositório privado — a VPS nunca vê código-fonte, nunca constrói nada. O LegisPro TEM Watchtower (seção 3C) — mas com escopo restrito a um único container (`legispro_app`, que roda `:latest`) e sem `--cleanup`.

## 2. Pré-requisitos

**Na VPS**: só Docker Engine + Docker Compose v2 (`docker compose version`) e credenciais para autenticar no Docker Hub (`docker login`, para o `pull` de um repositório privado funcionar). Nada de Git, Node, npm — não são necessários.

**No GitHub**: já existem os secrets do repositório (Settings → Secrets and variables → Actions) — `DOCKERHUB_USER` e `DOCKERHUB_TOKEN` (um access token do Docker Hub com escopo de push, não a senha da conta). Nunca hardcoded em lugar nenhum, nunca impressos em log. `docker-publish.yml` usa SOMENTE esses dois — nunca as secrets de SSH/deploy que também já existem no repositório (`SERVER_HOST`/`SERVER_PORT`/`SERVER_USER`/`SERVER_SSH_KEY`/`APP_PATH_*`, do pipeline pull-based da Karine): o workflow não faz SSH nem acessa a VPS — só testa e publica imagens no Docker Hub (o deploy em si é o Watchtower da VPS reagindo a `:latest`).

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

Tags: **o commit SHA completo** (`ismaelcodedev/legispro:<sha>`) — IMUTÁVEL, nunca sobrescrita — e, com a opção `publicar_latest` (padrão), **`:latest`**, que é só uma etiqueta da mesma imagem testada (`docker tag`, sem rebuild). Ver seção 3B.

`public_url` (input do `workflow_dispatch`, default `https://legispro.leadforgedigital.com.br`; até 2026-11-13 era `http://127.0.0.1`) vira `NEXT_PUBLIC_SITE_URL`/`NEXT_PUBLIC_API_URL` no build (o `Dockerfile` também usa esse domínio como padrão dos ARG). No servidor, `APP_URL` ou `SITE_URL` podem sobrescrever em runtime; se a URL do build for localhost/`127.0.0.1`, a produção ignora e cai no domínio público. Ainda assim, o certo é publicar com o `public_url` correto.

**Rastreabilidade (Fase 1.3C)**: o build também recebe `GIT_SHA=${{ github.sha }}` como build-arg, gravado no `Dockerfile` como label OCI `org.opencontainers.image.revision` (mais `org.opencontainers.image.source` apontando para este repositório). Depois de qualquer publicação com latest (seção 3B), `docker inspect ismaelcodedev/legispro:latest --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'` (rodado onde há acesso ao Docker Hub — ex.: a própria VPS após o pull) revela exatamente qual commit está em produção, sem depender de nenhum registro externo. Nenhum segredo nesse label — só o SHA (já público em qualquer log do GitHub Actions) e a URL do repositório.

## 3B. `:latest` e o fluxo de release

Até 2026-11-13 havia um segundo workflow (`docker-promote-stable.yml`) que promovia um SHA para `:stable`. Ele foi removido: o próprio `docker-publish.yml` publica `:latest`, e é `:latest` que o `legispro_app` roda e o `legispro_watchtower` observa (seção 3C).

Input `publicar_latest` (boolean, padrão **marcado**): depois do push do SHA, faz `docker tag "$IMAGE" ismaelcodedev/legispro:latest` + `docker push` — a mesma imagem que passou nos testes, sem rebuild. Em até 300s o Watchtower recria o `legispro_app` com ela. **Publicar com latest é fazer deploy.**

O entrypoint do container NÃO aplica migrations (seção 8). Por isso a ordem importa quando a versão traz migration nova:

```
Existe migration nova nesta versão?

NÃO → dispara docker-publish.yml com publicar_latest marcado (padrão). Fim.

SIM → 1. dispara docker-publish.yml com publicar_latest DESMARCADO
         (sai só o SHA; produção continua na versão atual)
      2. backup do banco (docs/legispro/BACKUP_E_RESTORE.md), se houver dados
      3. na VPS: LEGISPRO_IMAGE_TAG=<SHA> no .env, docker compose pull migrate
      4. docker compose run --rm migrate   (seção 8 — só prossiga se exit 0)
      5. validar a migration
      6. só então: dispara docker-publish.yml de novo, com publicar_latest
         marcado, no MESMO commit
```

Pular o passo 1 publica `:latest` antes do banco migrado: o Watchtower sobe o app novo contra o schema antigo.

## 3C. Watchtower — CD controlado por labels

**Componente PRIVILEGIADO da infraestrutura** — precisa de acesso ao socket do Docker (`/var/run/docker.sock`) para poder parar/recriar containers, o que equivale, na prática, a controle total do host Docker (não só do container `legispro_app`). Tratar como tal: sem porta pública, sem outro processo dentro do container, imagem pinada por versão+digest, escopo o mais restrito possível.

- **Imagem**: `nickfedor/watchtower:1.22.1@sha256:1d3de9ce24fc88ab627149d501879197c542cfc7876c1cc0410b9eec2b724aea` — fork ativamente mantido de `containrrr/watchtower` (arquivado/read-only em 2025-12-17; ver [anúncio](https://github.com/containrrr/watchtower/discussions) e a [documentação do fork](https://watchtower.nickfedor.com/)). Mantido por Nicholas Fedor (`nicholas-fedor/watchtower` no GitHub, publicado como `nickfedor/watchtower` no Docker Hub), API-compatível com o projeto original. **Versão e digest pinados explicitamente** — nunca `latest`. Reavaliar a versão periodicamente é responsabilidade operacional (não deste documento).
- **Aviso do próprio mantenedor** (README do fork): "We do not recommend using Watchtower in a commercial or production environment" — recomendam Kubernetes+CI/CD para produção "de verdade". Decisão deste projeto: usar mesmo assim, mas com escopo restrito a UM container não-crítico para dado (app stateless, nunca o Postgres) e sem `--cleanup`, para limitar o dano de qualquer comportamento inesperado. Reavaliar se este aviso mudar de tom em versões futuras.
- **Seleção de containers** — `WATCHTOWER_LABEL_ENABLE=true` + `WATCHTOWER_SCOPE=legispro`: esta instância dedicada só atualiza containers com `com.centurylinklabs.watchtower.enable=true` **e** `com.centurylinklabs.watchtower.scope=legispro` simultaneamente. Auditado no `docker-compose.yml`: só `legispro_app` tem essas duas labels — `legispro_postgres`, `migrate` e `bootstrap_master` não têm nenhuma delas (o Watchtower não os enxerga como elegíveis, mesmo compartilhando o mesmo Docker host).

> **⚠️ AVISO CRÍTICO — pré-requisito operacional antes do primeiro deploy real, não resolvido por este compose sozinho.** A VPS já tem um **Watchtower GLOBAL** rodando para a Karine (`/opt/projects/watchtower/`, documentado em `docs/infra/DEPLOY-CICD.md`), configurado com `WATCHTOWER_LABEL_ENABLE=true` mas **SEM `--scope`** (`WATCHTOWER_SCOPE` não é definido lá). Pela própria semântica do Watchtower, uma instância **sem `--scope`** monitora **TODOS** os containers com `enable=true`, **independente de eles terem um `scope` definido ou não** — ou seja, assim que `legispro_app` subir com `com.centurylinklabs.watchtower.enable=true` (necessário para a instância dedicada `legispro_watchtower` enxergá-lo), o Watchtower GLOBAL da Karine **também vai enxergá-lo e tentar geri-lo**, mesmo ele tendo `scope=legispro`. Isso duplicaria o controle sobre `legispro_app` (duas instâncias de Watchtower monitorando o mesmo container, possível corrida de restart) e, pior, o Watchtower global roda com `WATCHTOWER_CLEANUP=true` — poderia apagar as imagens `<SHA>` do LegisPro que este documento conta preservar para rollback (seção 15).
>
> **Isto não foi corrigido nesta fase** (exigiria alterar a configuração do Watchtower global — infraestrutura compartilhada da Karine, fora do escopo desta tarefa: "NÃO alterar Karine"). Antes do primeiro `docker compose up -d legispro_watchtower legispro_app` na VPS de verdade, resolver de UMA das duas formas (decisão/execução de outra sessão ou humano, com revisão):
>
> 1. Reconfigurar o Watchtower global da Karine para rodar com `WATCHTOWER_SCOPE=none` (ou um scope explícito daquele projeto) — pela documentação do fork, `--scope none` faz a instância ignorar qualquer container que TENHA um `scope` definido, o que excluiria `legispro_app` automaticamente. Requer tocar em `/opt/projects/watchtower/` na VPS — mudança em infraestrutura compartilhada, precisa de revisão e teste cuidadosos (não é deste repositório).
> 2. Alternativa mais conservadora, sem tocar no Watchtower global: não usar a label `com.centurylinklabs.watchtower.enable` padrão em `legispro_app` e, em vez disso, rodar `legispro_watchtower` com `WATCHTOWER_LABEL_ENABLE=false` (monitora todos os containers do host por padrão) combinado com `WATCHTOWER_SCOPE=legispro` — mas isso teria o MESMO problema pelo lado oposto (o Watchtower global sem `--scope` continuaria enxergando `legispro_app` por não ter `enable=false` explícito o suficiente para bloqueá-lo, já que o global nem olha pra label de scope). Na prática, a opção 1 é a única que resolve a causa raiz.
>
> Até essa reconciliação acontecer e ser validada, **não subir `legispro_watchtower` numa VPS que já tenha o Watchtower global da Karine ativo** sem antes confirmar (`docker logs watchtower --tail 50` no container global) que `legispro_app` não está sendo gerido por ele.

Nenhum container de outro projeto na mesma VPS (LeadForge, Nginx Proxy Manager, qualquer outro sem o Watchtower global da Karine na frente) tem `scope=legispro`, então nenhum é observado pela instância dedicada.

- **Sem `--cleanup`** nesta primeira configuração — preserva as imagens `<SHA>` antigas no disco da VPS para rollback (seção 15). Ativar limpeza automática de imagens exige justificativa técnica (espaço em disco) e revisão explícita, nunca é o default.
- **Intervalo**: 300s (`WATCHTOWER_POLL_INTERVAL=300`). Como `latest` só muda quando o `docker-publish.yml` é disparado (manual, seção 3B), não há necessidade de polling agressivo (o valor herdado do fluxo antigo da Karine, 120s, não se aplica aqui).
- **Rede**: `legispro_watchtower_net`, isolada — nunca `legispro_internal`. O Watchtower não tem nenhuma razão legítima para alcançar `legispro_app`/`legispro_postgres` **pela rede** (todo o controle de container passa pelo socket do Docker, não por chamada HTTP a eles); a rede própria só existe para o Watchtower alcançar o Docker Hub (internet de saída).
- **Docker socket montado `:ro`** — reduz a superfície de adulteração do arquivo do socket em si (ex.: substituir o arquivo), mas **não reduz** o controle do Watchtower sobre o daemon Docker: start/stop/pull continuam sendo chamadas de API através do socket, não escritas no arquivo. Ainda assim, tratar este container como privilegiado é a postura correta — a montagem `:ro` é defesa em profundidade, não uma garantia de baixo privilégio.
- **Credenciais do Docker Hub**: nada no `docker-compose.yml`. `DOCKERHUB_TOKEN` (escopo de PUSH, usado só pelos workflows do GitHub Actions) **nunca** deve circular na VPS. Quando a autenticação for configurada na VPS (fora do escopo desta fase), será um `docker login` MANUAL do operador com um **token READ-ONLY separado**, específico para pull — nunca o token de escrita do CI.
- **Rollback de aplicação ≠ rollback de banco** — ver seção 15.

## 4. Estrutura na VPS

Desde 23/11/2026 a árvore está em `/srv/sistemas/legispro` (antes `/opt/legispro`; sem symlink). Os dumps operacionais ficam em `/srv/backups` (manuais em `/srv/backups/manual/`, antigos em `/srv/backups/antigos/`). O proxy continua em `/opt/npm` e o Watchtower global em `/opt/projects/watchtower`. O compose tem `name: legispro` fixo; rode `docker compose` a partir de `/srv/sistemas/legispro/infra`.

```
/srv/sistemas/legispro/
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

Três arquivos em `/srv/sistemas/legispro/secrets/` (`LEGISPRO_SECRETS_DIR` no `.env`), cada um **mode 600**, nunca criados no repositório, nunca com conteúdo em nenhum `.env.example`:

```bash
mkdir -p /srv/sistemas/legispro/secrets
chmod 700 /srv/sistemas/legispro/secrets

openssl rand -base64 32 > /srv/sistemas/legispro/secrets/database_password
openssl rand -base64 48 > /srv/sistemas/legispro/secrets/jwt_secret
openssl rand -base64 24 > /srv/sistemas/legispro/secrets/platform_master_password   # ou uma senha escolhida à mão

chmod 600 /srv/sistemas/legispro/secrets/*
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

| Serviço               | Container                   | Função                                                                                                                                                                       |
| --------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `legispro_app`        | `legispro_app`              | Aplicação Next.js standalone. Imagem **sempre `:latest`**. `entrypoint-legispro.sh` monta `DATABASE_URL`, depois `command: node server.js`. Labels de Watchtower (seção 3C). |
| `migrate`             | `legispro_migrate`          | One-shot `prisma migrate deploy`. Imagem = **SHA explícito** (`LEGISPRO_IMAGE_TAG`). Nunca sobe com `up`; roda só via `run --rm migrate` (ver seção 8).                      |
| `bootstrap_master`    | `legispro_bootstrap_master` | One-shot, bootstrap do Platform Master. Imagem = **SHA explícito** (idem). Nunca sobe com `up`; roda só via `run --rm bootstrap_master` (ver seção 9).                       |
| `legispro_postgres`   | `legispro_postgres`         | PostgreSQL 16-alpine, banco `legispro`. Sem labels de Watchtower — nunca observado/atualizado por ele.                                                                       |
| `legispro_watchtower` | `legispro_watchtower`       | CD controlado por labels — só atualiza `legispro_app` (ver seção 3C). Sem `restart:` ligado a nenhum outro serviço, roda com `up -d` junto do resto.                         |

**Fase 1.3B — nenhum serviço tem `build:`** (auditado: `grep -c "^\s*build:" deploy/legispro/docker-compose.yml` → 0). **Fase 1.3C — duas imagens diferentes, de propósito** (ver comentário no topo do `docker-compose.yml`, âncoras `x-legispro-image-sha`/`x-legispro-image-latest`):

```yaml
# migrate / bootstrap_master — SHA explícito escolhido pelo operador
image: "${LEGISPRO_IMAGE_REPOSITORY:-ismaelcodedev/legispro}:${LEGISPRO_IMAGE_TAG:?...}"

# legispro_app — sempre a última publicação com publicar_latest
image: "${LEGISPRO_IMAGE_REPOSITORY:-ismaelcodedev/legispro}:latest"
```

`LEGISPRO_IMAGE_TAG` é obrigatória (sem default) — o compose recusa subir `migrate`/`bootstrap_master` sem uma tag explícita, nunca cai para `latest` implicitamente. `legispro_app` nunca lê `LEGISPRO_IMAGE_TAG` — sempre `:latest`, de propósito (uma migration precisa rodar contra o SHA exato que vai entrar em produção, nunca contra "o que estiver em latest agora"; ver seção 3B). Nenhum nome, container, volume ou rede reaproveita algo da Karine (`website_karine`/`karine_postgres`/`karine_pg_data`/`karine_blog_uploads`/`npm_default` — auditado, zero ocorrências operacionais).

## 7. Rede e banco

- Rede `legispro_internal` (bridge normal, **não** `internal: true` — o app precisa de saída para Google/Meta/SMTP quando essas integrações forem habilitadas por um tenant real). O isolamento do Postgres não vem de bloquear a rede inteira, vem de nunca publicar a porta dele.
- `legispro_postgres` **não tem `ports:`** — inacessível do host e da internet, só alcançável por `legispro_app`/`migrate`/`bootstrap_master` via o nome do serviço dentro de `legispro_internal`. Nunca usar `5432:5432` nem qualquer `host:5432`.
- Banco: `legispro` — usuário `legispro` — senha lida de arquivo (`database_password`, seção 5), nunca de env var literal.
- `legispro_watchtower_net` (seção 3C) é uma rede **separada**, só para `legispro_watchtower` — nunca a mesma que `legispro_app`/`legispro_postgres` usam.

## 8. Migration — operação explícita (DEPLOY-2)

O padrão antigo (herdado da Karine, em `docker-entrypoint.sh` da raiz do repo — **não usado por este compose**) fazia `prisma migrate deploy` automaticamente a cada boot, com até 10 tentativas, e **seguia em frente mesmo se a migration falhasse**. Isto é inaceitável para o LegisPro: uma migration ruim afeta N tenants, não um escritório.

**Fluxo — sempre nesta ordem, sempre manual, migration ANTES de publicar `:latest`:**

```bash
# 0. No GitHub: disparar docker-publish.yml com publicar_latest DESMARCADO
#    (sai só o SHA — produção continua na versão atual; ver seção 3B)

cd /srv/sistemas/legispro/infra
# 1. Editar .env: LEGISPRO_IMAGE_TAG = esse SHA
docker compose pull migrate

docker compose run --rm migrate
# ↑ Roda contra a imagem do SHA-alvo (LEGISPRO_IMAGE_TAG), NUNCA contra
#   ":latest". Se o exit code não for 0, PARE AQUI. Não publique latest.
#   Investigue o erro, restaure de um backup se necessário
#   (docs/legispro/BACKUP_E_RESTORE.md), e só então tente de novo.

# 2. Validar a migration (queries manuais, smoke test, o que for adequado
#    ao caso).

# 3. SÓ ENTÃO: disparar docker-publish.yml de novo, no MESMO commit, com
#    publicar_latest marcado.

# 4. legispro_watchtower detecta a mudança em :latest em até 300s e
#    recria SÓ legispro_app automaticamente. Para não esperar, forçar:
docker compose pull legispro_app
docker compose up -d legispro_app
```

Sem migration nova: um único disparo do `docker-publish.yml` com `publicar_latest` marcado (padrão) basta.

Não existe `depends_on` do `legispro_app` sobre `migrate` no compose — de propósito. Se houvesse, `docker compose up` tentaria rodar a migration implicitamente a cada subida, o que é exatamente o comportamento antigo que este documento existe para eliminar. A trava é PROCEDURAL (o operador segue o roteiro acima e só publica `:latest` depois de validar), não automática — e o Watchtower **nunca** roda migration, só troca a imagem de `legispro_app` e reinicia o container (ver seção 3C).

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

**(4) Backfill do RBAC por vínculo** ([RBAC_POR_ESCRITORIO.md](RBAC_POR_ESCRITORIO.md), seção 3): `npm run build:rbac-backfill` gera `dist/backfill-rbac-vinculos.cjs` (só `@prisma/client` externo), copiado para o `runner` como os outros. O smoke test do workflow confere que ele carrega e falha de forma limpa sem `DATABASE_URL`.

Roda no container da aplicação **já em execução**, com `docker exec`, sem reiniciar nada. O entrypoint monta `DATABASE_URL` a partir do secret file só para esse processo (o `docker exec` não passa pelo entrypoint sozinho). Pré-requisitos: a imagem em execução contém o bundle e a migration `20261208120000_membership_rbac_hotfix` já foi aplicada (o script confere e para sem ela). Execução em produção só pela FORGE:

```bash
# 1. Simulação (padrão, não grava): ENV, INTEGRITY_BEFORE, PLAN, REVIEW, INTEGRITY, DONE
docker exec legispro_app ./docker-entrypoint-legispro.sh node dist/backfill-rbac-vinculos.cjs

# 2. Só depois de revisar a simulação: grava (o nome do banco aparece em ENV.database)
docker exec legispro_app ./docker-entrypoint-legispro.sh node dist/backfill-rbac-vinculos.cjs \
  --aplicar --confirmar=<nome do banco>

# Opcional: --escritorio=<tenantId>[,<tenantId>] para recortar
```

A saída tem só ids, códigos e contagens, nunca credencial (mensagens de erro são mascaradas). Rodar de novo não muda nada (só vínculo `PENDING` é tocado). Com `--aplicar`, o exit code é 1 se `INTEGRITY_AFTER.ok` for `false`: o que foi gravado fica (é restritivo), e os achados vão para revisão da FORGE antes do PR 1B.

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
mkdir -p /srv/sistemas/legispro/{infra,secrets,data,shared,backups,logs}
chmod 700 /srv/sistemas/legispro/secrets

# 2. Secrets (ver seção 5 para os comandos completos)
openssl rand -base64 32 > /srv/sistemas/legispro/secrets/database_password
openssl rand -base64 48 > /srv/sistemas/legispro/secrets/jwt_secret
openssl rand -base64 24 > /srv/sistemas/legispro/secrets/platform_master_password
chmod 600 /srv/sistemas/legispro/secrets/*

# 3. Copiar (NÃO clonar) o compose + .env.example para /srv/sistemas/legispro/infra
#    (via scp, ou colar o conteúdo — o operador decide o mecanismo; o ponto
#    é que não existe `git clone` nem working tree do repo na VPS)
#    Arquivos: deploy/legispro/docker-compose.yml, deploy/legispro/.env.example
cd /srv/sistemas/legispro/infra
cp .env.example .env
# editar .env: LEGISPRO_IMAGE_TAG (o commit SHA publicado — seção 3, usado
# só por migrate/bootstrap_master — legispro_app sempre usa :latest, não lê
# essa variável), LEGISPRO_HOST_PORT (porta livre escolhida pela infra),
# PLATFORM_MASTER_NAME/EMAIL, LEGISPRO_SECRETS_DIR=/srv/sistemas/legispro/secrets

# 4. Login no Docker Hub (repositório privado) — login MANUAL do operador
#    na VPS, sem relação com os secrets DOCKERHUB_USER/DOCKERHUB_TOKEN do
#    GitHub Actions (esses só existem no workflow de publicação, seção 3).
#    Idealmente um token READ-ONLY (ver seção 3C).
docker login -u <usuário do Docker Hub>
# (senha/token pedido interativamente — nunca em texto puro num script)

# 5. ANTES do primeiro pull: ter publicado esse SHA com publicar_latest
#    marcado (seção 3B). Numa primeira instalação o banco está vazio, então
#    publicar latest antes da migration não causa problema. Sem isso,
#    ismaelcodedev/legispro:latest não existe e o pull de legispro_app no
#    passo 6 falha.

# 6. Pull das imagens (nunca build) — inclui legispro_app (:latest),
#    migrate/bootstrap_master (SHA de LEGISPRO_IMAGE_TAG) e
#    legispro_watchtower
docker compose pull

# 7. Subir só o Postgres primeiro
docker compose up -d legispro_postgres

# 8. Migration — EXPLÍCITA, e só prossiga se o exit code for 0
docker compose run --rm migrate

# 9. Bootstrap do Platform Master — uma única vez
docker compose run --rm bootstrap_master
# Copiar o PLATFORM_MASTER_USER_ID impresso (só se MASTER_CREATED) para
# PLATFORM_ADMIN_USER_IDS em .env

# 10. Subir a aplicação e o Watchtower
docker compose up -d legispro_app legispro_watchtower

# 11. Confirmar saúde
docker compose ps
curl -s http://127.0.0.1:$LEGISPRO_HOST_PORT/api/health
```

## 15. Rollback — `:latest` volta a apontar para um SHA anterior

Como `legispro_app` sempre roda `:latest` (nunca lê `LEGISPRO_IMAGE_TAG`), rollback de aplicação é fazer `:latest` voltar a apontar para um SHA anterior conhecido-bom. Duas formas:

```
1. Identificar o SHA anterior conhecido-bom (ver "Consultar o SHA atual"
   abaixo, ou o log de execuções passadas do docker-publish.yml).

2a. Preferível — disparar docker-publish.yml (GitHub Actions) escolhendo
    esse commit na UI ("Use workflow from"), com publicar_latest marcado.
    Reconstrói e revalida o mesmo código.

2b. Rápido, sem rebuild — numa máquina com credencial de PUSH do Docker
    Hub (nunca a VPS, que só tem token de leitura — seção 3C):
      docker pull ismaelcodedev/legispro:<SHA anterior>
      docker tag ismaelcodedev/legispro:<SHA anterior> ismaelcodedev/legispro:latest
      docker push ismaelcodedev/legispro:latest

3. legispro_watchtower detecta a mudança em :latest em até 300s e recria
   legispro_app sozinho. Para não esperar, forçar na VPS:
     cd /srv/sistemas/legispro/infra && docker compose pull legispro_app && docker compose up -d legispro_app
```

A forma 2b só funciona porque cada imagem `<SHA>` publicada é imutável e nunca é apagada nesta configuração (Watchtower sem `--cleanup`, seção 3C) — o SHA anterior sempre aponta pro mesmo conteúdo exato. Se a versão anterior exige uma migration DIFERENTE da atual, isto NÃO é um rollback simples — ver "Atenção" abaixo.

**Consultar o SHA atualmente em produção** (sem depender de nenhum registro externo — label OCI, ver seção 3):

```bash
docker inspect ismaelcodedev/legispro:latest --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'
```

**Atenção — rollback de imagem NÃO é rollback de banco.** Se a versão sendo revertida aplicou uma migration incompatível com o schema que a versão anterior espera, voltar a imagem sozinha não desfaz a migration — o app antigo pode quebrar contra o schema novo. Isso exige análise específica caso a caso (reverter a migration manualmente com SQL conhecido, ou restaurar de um backup — `docs/legispro/BACKUP_E_RESTORE.md`) **antes** de voltar a imagem, nunca como consequência automática do rollback de imagem. Mesma regra já vigente no resto do projeto: nenhuma migration crítica sem backup validado antes e SQL de rollback conhecido ANTES de aplicar para frente (`DEPLOY_E_ROLLBACK.md` seção 5).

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
- Registry: `ismaelcodedev/legispro` (Docker Hub PRIVADO) — tags `<SHA>`/`latest`, nunca a imagem/registry da Karine.
- CD: `legispro_watchtower`/`legispro_watchtower_net` (instância dedicada deste compose) — **ver aviso crítico na seção 3C sobre o Watchtower GLOBAL já existente na VPS** (`/opt/projects/watchtower/`, `docs/infra/DEPLOY-CICD.md`), que roda sem `--scope` e por isso vigiaria `legispro_app` também, se não for tratado antes do primeiro deploy real.
- Rede: `legispro_internal`, nunca `npm_default`.
- Banco: `legispro_postgres`/banco `legispro`, nunca `karine_postgres`/`karine_dev`/`karine_pg_data`.
- Volumes: `legispro_uploads`/`legispro_import_files`/`legispro_pg_data`, nunca `karine_blog_uploads`/`karine_import_files`/`karine_pg_data`.
- Tenant: `leadforge-platform` (interno da plataforma), nunca um tenant `karine` — a migração da Karine como tenant piloto é um processo à parte (`MIGRACAO_KARINE.md`), não parte deste bootstrap.

## 18. Validação local desta fase (não é a VPS)

**Fase 1.3B** (histórico): um `docker build` LOCAL completo foi rodado nesta máquina de desenvolvimento — nunca na VPS — para provar que o Dockerfile/compose de então funcionavam antes de confiar neles num workflow real: build completo, `docker compose config`, e os 3 smoke tests da seção 10 rodados manualmente contra a imagem construída localmente. A imagem de teste foi removida (`docker rmi`) depois — nada foi publicado, nada foi deployado.

**Fase 1.3C** (esta fase): mudanças no `Dockerfile` foram aditivas e mínimas (2 linhas — `ARG GIT_SHA` + `LABEL` OCI), validadas isoladamente com um `docker build` de um Dockerfile de teste de 5 linhas (não o real — evita repetir o build completo de ~20min desta máquina para uma mudança sem risco de regressão na lógica de build) confirmando que a sintaxe é válida e produz exatamente os labels esperados (`docker inspect --format '{{json .Config.Labels}}'`); imagem de teste removida depois. `docker compose config` foi rodado contra o `docker-compose.yml` REAL e atualizado (com `LEGISPRO_IMAGE_TAG`/`LEGISPRO_HOST_PORT`/`PLATFORM_MASTER_NAME`/`PLATFORM_MASTER_EMAIL` de teste), confirmando que resolve sem erros: `legispro_app` aponta para `:stable` com as labels de Watchtower corretas, `migrate`/`bootstrap_master` apontam para o SHA de teste, `legispro_watchtower` resolve com a imagem/env vars esperadas, nenhum `build:` em lugar nenhum. O smoke test real (server.js/Prisma CLI/bootstrap Master CLI) continua vivo em `docker-publish.yml` — só roda de verdade quando esse workflow for disparado (não nesta fase).

## 19. O que esta fase (1.3C) NÃO fez

- Não fez deploy real na VPS (nenhum comando das seções 14/15 foi executado fora do ambiente local/paralelo desta sessão).
- Não disparou o `workflow_dispatch` de `docker-publish.yml` nem de `docker-promote-stable.yml` de verdade (não publicou nenhuma imagem `<SHA>` nova, não promoveu nenhum SHA para `stable` de verdade — `ismaelcodedev/legispro:stable` ainda não existe no Docker Hub até a primeira promoção real).
- Não confirmou/alterou a visibilidade do repositório Docker Hub (pré-requisito operacional manual, seção 2).
- Não instalou nem rodou `legispro_watchtower` em nenhuma VPS.
- **Não resolveu o conflito com o Watchtower GLOBAL já existente na VPS da Karine** (seção 3C, aviso crítico) — fica registrado como pré-requisito operacional pendente para antes do primeiro deploy real, decisão/execução de outra sessão ou humano.
- Não criou domínio público, não configurou Nginx/Cloudflare/TLS.
- Não criou o tenant Karine.
- Não alterou `docker-compose.yml`/`docker-entrypoint.sh`/`scripts/init-db.js` da raiz (herança do fork, usada só como referência de comparação), nem `docs/infra/DEPLOY-CICD.md`/o Watchtower global da Karine.
- Não modificou `main`, não tocou produção da Karine nem da LeadForge Digital.
