# Runbook — incidentes e recuperação

Procedimentos para a VPS de produção. Comandos rodam em `/srv/sistemas/legispro/infra`, salvo indicação. **Nunca** tocar em containers de outros projetos (Karine, LeadForge, NPM). Nunca imprimir segredos no terminal compartilhado.

Referências: `docs/legispro/DEPLOYMENT_VPS.md`, `docs/legispro/DEPLOY_E_ROLLBACK.md`, `docs/legispro/BACKUP_E_RESTORE.md`.

## Triagem rápida

```bash
docker compose -f docker-compose.yml ps
docker stats --no-stream legispro_app legispro_postgres legispro_redis legispro_cron
docker logs --since 15m legispro_app | tail -200
curl -fsS http://127.0.0.1:${LEGISPRO_HOST_PORT}/api/health
docker inspect -f '{{.RestartCount}} {{.State.OOMKilled}}' legispro_app
```

## App lento ou com timeouts

1. Ver `pg_stat_activity` para saber se o pool está esgotado:
   ```bash
   docker exec legispro_postgres psql -U legispro -d legispro -c \
     "select state, count(*) from pg_stat_activity where application_name like 'legispro%' group by 1;"
   ```
   Perto de 25 conexões `active` ou `idle in transaction` indica pool esgotado.
2. Event loop alto no cartão de capacidade (acima de 100 ms) indica CPU do app. Verificar `docker stats`.
3. Consultas lentas: o log `slow-query` do Prisma registra tabela e operação acima de 1 s.
4. **Mitigação:** reiniciar só o app (`docker compose restart legispro_app`). Nunca reiniciar o Postgres sem necessidade.

## OOM ou reinícios do app

1. `OOMKilled=true` ou `RestartCount` crescendo.
2. Comparar o RSS do cartão de capacidade com o limite de 2 GB. O heap está limitado a 1536 MB (`NODE_OPTIONS`).
3. Coletar os logs anteriores ao reinício (`docker logs --since 1h`).
4. Abrir item `OPS-` com a evidência. Não aumentar limites sem medir o consumo da VPS inteira.

## Redis (Valkey) indisponível — Fase 6 em diante

**Sintomas:** `/api/health` com `redis: "degraded"`, log `[redis] fallback`. O app **continua funcionando**: rate limit e presença em memória, dashboard sem cache.

1. `docker compose ps legispro_redis` e `docker logs --since 15m legispro_redis`.
2. `docker compose restart legispro_redis`. O cache é descartável e não há o que recuperar.
3. Se não subir, desligar com segurança: esvaziar `REDIS_URL` no `.env` e rodar `docker compose up -d legispro_app`. O app volta 100 % ao comportamento em memória.

## Redis com memória cheia

1. `docker exec legispro_redis sh -c 'REDISCLI_AUTH="$(cat /run/secrets/redis_password)" valkey-cli --user legispro INFO memory'`.
2. Com `volatile-lru`, chaves antigas são despejadas e nada quebra. Se `evicted_keys` subir sem parar, investigar a chave que cresce: `--bigkeys` usa SCAN e é seguro.
3. Nunca rodar `FLUSHALL`; a ACL bloqueia. Para limpar o cache de um escritório, use `INCR lp:prod:cache:t:<tenantId>:ver`.

## Cron ou lembretes não estão saindo

1. `docker logs --since 2h legispro_cron`: procurar `FALHOU`.
2. `CRON_SECRET` vazio faz as rotas responderem 503.
3. SMTP sem `SMTP_HOST`/`SMTP_PASS` faz os lembretes virarem FAILED depois de 3 tentativas (BUG-011).
4. Reexecutar uma rota manualmente pela rede interna:
   ```bash
   docker exec legispro_cron sh -c 'curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" http://legispro_app:3000/api/cron/agenda-reminders'
   ```
   As rotas são idempotentes: lembretes por claim, SIJ por trava RUNNING, recorrências por unique.

## Rotação de segredo

| Segredo                      | Onde fica                   | Efeito da rotação                                                                                                     |
| ---------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `jwt_secret`                 | `secrets/jwt_secret`        | Desloga todos. **Os tokens Google cifrados ficam ilegíveis** (SEC-011), e os escritórios precisam reconectar o Google |
| `database_password`          | `secrets/database_password` | `ALTER USER` no Postgres, depois recriar o app                                                                        |
| `redis_password`             | `secrets/redis_password`    | Recriar `legispro_redis` e o app                                                                                      |
| `LEGISPRO_PLATFORM_SECRET`   | `.env`                      | Coordenar com a LeadForge no mesmo minuto                                                                             |
| `GOOGLE_OAUTH_CLIENT_SECRET` | `.env`                      | Gerar no Google Cloud, atualizar, recriar o app (SEC-001)                                                             |
| `CRON_SECRET`                | `.env`                      | Recriar o app e o cron                                                                                                |

Arquivos de segredo com `chmod 600`, fora do repositório.

## Deploy com problema

Ver `DEPLOY_E_ROLLBACK.md`: voltar a tag do app para o SHA anterior. **Rollback de imagem não desfaz migration.**

## Restore de backup

Hoje não há backup automatizado confirmado (OPS-004). O procedimento planejado está em `BACKUP_E_RESTORE.md`. Testar o restore **sempre** num Postgres isolado antes de qualquer ação em produção.

## Antes de subir o Redis em produção (checklist da Fase 6)

- [ ] `free -m` e `docker stats --no-stream` na VPS: há pelo menos 512 MB livres além dos limites somados?
- [ ] `secrets/redis_password` criado (`openssl rand -base64 32`), `chmod 600`.
- [ ] `docker compose config` sem `ports:` no `legispro_redis`.
- [ ] Imagem pinada por digest.
- [ ] Depois do `up -d`: `/api/health` com `redis: "ok"` e cartão de capacidade com métricas do Redis.
- [ ] Teste de fallback: `docker compose stop legispro_redis`, o login continua funcionando, `start` de novo.

## Evidências da VPS (OPS-004 e SEC-004)

Script **somente leitura**: lista crons e timers de backup, dumps recentes, volume e tamanho do banco, e os cabeçalhos de IP do Nginx Proxy Manager. Não lê `.env` nem `/run/secrets` e omite linhas com senha ou token.

```bash
# copiar para a VPS (ex.: scp) e rodar como o usuário que opera o Docker
sh coletar-evidencias-vps.sh > evidencias-$(date +%Y%m%d).txt 2>&1
```

Revise a saída antes de trazer para a máquina local, e guarde-a em `docs/reliability/private/`, nunca no Git.

**Como ler o resultado:**

- **OPS-004:** sem cron ou timer com `pg_dump` e sem dump recente, o OPS-004 vira P0. Confira também, no painel da Hostinger, se há snapshot automático da VPS.
- **SEC-004:** se o NPM tiver `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for` (padrão do NPM), o valor mais à esquerda vem do cliente e o limite por IP é contornável. Isso confirma o SEC-004, cuja correção é a Fase 6. Se `X-Real-IP $remote_addr` estiver presente, ele é o IP confiável.

## Vínculos antigos entre escritórios (SEC-003, SEC-022, SEC-013)

1. **Detectar** (somente leitura, só ids):
   ```bash
   docker exec -i legispro_postgres psql -U legispro -d legispro -v ON_ERROR_STOP=1 \
     < scripts/reliability/detectar-vinculos-cross-tenant.sql
   ```
2. **Sem resultado:** nada a fazer. Registre a data no SECURITY.md.
3. **Com resultado:** não apague nada sem decisão. Para cada linha, confirme com o escritório dono do registro. A limpeza recomendada:
   - remover o participante estranho;
   - zerar o responsável do evento ou do acordo;
   - zerar o gestor ou departamento do usuário.

   Isso é feito com um script de UPDATE revisado, numa transação, com backup antes. **Não está pronto de propósito:** depende do resultado da detecção.

## SEC-001: rotação do client secret do Google

1. Google Cloud Console → APIs & Services → Credentials → o cliente OAuth do LegisPro.
2. Adicione um novo secret e atualize `GOOGLE_OAUTH_CLIENT_SECRET` no `.env` da VPS e no `.env` local.
3. Recrie o app (`docker compose up -d legispro_app`) e teste "Conectar Google Agenda" num escritório de teste.
4. **Desative e exclua o secret antigo** no console.
5. Apague a cópia local em `secrets/google-oauth/` se não precisar mais dela; o app lê das variáveis de ambiente.
6. Registre a data no SECURITY.md (SEC-001 → Corrigido).

## Pós-deploy da Fase 2

- Quem estiver no meio do "Conectar Google Agenda" no momento do deploy recebe erro de state e precisa clicar de novo. A janela é de 10 minutos.
- As sessões abertas continuam válidas, porque o ramo legado aceita tokens sem `typ`. Remova o ramo legado (`src/lib/auth/session-token.ts`) **10 dias depois do deploy**.

## SEC-004: contrato do IP do cliente (para a IA da VPS)

O app só confia no cabeçalho declarado em `LEGISPRO_TRUSTED_PROXY`. No compose de produção, o padrão é `x-real-ip`.

**Confirmar na VPS, somente leitura:**

1. O host do LegisPro no NPM tem `proxy_set_header X-Real-IP $remote_addr;`. É o padrão do NPM, em `/etc/nginx/conf.d/include/proxy.conf`. O `scripts/reliability/coletar-evidencias-vps.sh` mostra isso.
2. A porta do app só escuta em `127.0.0.1`, e o app está só na rede `legispro_proxy`, ou seja, ninguém chega ao app sem passar pelo NPM.
3. Há Cloudflare na frente? Rode `curl -sI https://<domínio>/ | grep -i cf-ray`. Se houver, `X-Real-IP` traria o IP da Cloudflare e todos dividiriam poucos baldes. Nesse caso, use `LEGISPRO_TRUSTED_PROXY=cloudflare`, restringindo a origem às faixas da Cloudflare, ou `xff:2`.

**Sintoma de contrato errado:** log `[seguranca] LEGISPRO_TRUSTED_PROXY não definido`, ou 429 em massa no login (todos no balde `unknown`).

## SEC-007: migration de revogação de sessão

A `20261126200000_session_revocation` é **aditiva** (tabela nova). Ela é aplicada pelo `migrate deploy` do entrypoint no deploy. Rollback: `DROP TABLE "SessionRevocation";`, depois de reverter o código. Linhas vencidas são apagadas a cada logout; não há job.

## Publicação da versão candidata (preparada em 27/11/2026, NÃO publicada)

### Bloqueios antes do deploy

| #   | Bloqueio                                                                                                                      | Quem resolve     | Como confirmar                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | **Backup recuperável (OPS-004).** A migration do WIP grava dados (espelho ação→agenda), então é preciso ter um ponto de volta | Operador / FORGE | `pg_dump -Fc` recém-feito **e restaurado** num Postgres isolado, com contagens batendo                         |
| 2   | **Contrato do IP do cliente (SEC-004).** Com o contrato errado, o login pode responder 429 a todos                            | FORGE            | NPM com `X-Real-IP $remote_addr`; app só atrás do NPM; existência de Cloudflare definida (seção SEC-004 acima) |
| 3   | **Escopo da versão.** O working tree mistura o trabalho do Reliability com WIP do dono                                        | Dono             | Decidir o que entra (tabela abaixo)                                                                            |
| 4   | **Rotação da credencial Google (SEC-001)**                                                                                    | Dono             | Pode ser feita antes ou depois; não bloqueia o código                                                          |
| 5   | **Autorização final** de commit, push, imagem e deploy                                                                        | Dono             | —                                                                                                              |

### O que está pronto × o que é WIP

| Grupo                            | Conteúdo                                                                                                                          | Estado                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Reliability (concluído)          | Correções SEC-002/003/004/005/007/013/015/022/023 e BUG-001 a 007, 012 a 015; trava de testes; scripts e docs                     | Testado (4744) e com build OK                            |
| WIP do dono: espelho ação→agenda | `action-sync.ts`, migration `20261125210000`, ajustes em agenda/kanban/dashboard/ações, com BUG-003/004/013/014/015 já corrigidos | Testado; **a confirmar com o dono se está completo**     |
| WIP do dono: landing             | `components/landing/*`, `app/page.tsx`, `ModuleScreens.tsx`, `module-icons.ts`                                                    | Testes passam; **funcionalidade a confirmar com o dono** |
| WIP do dono: capacidade          | `deploy/legispro/docker-compose.yml` (2 GB/2 CPU, Postgres 1 GB), `docker-entrypoint-legispro.sh` (pool 25), `CapacitySample`     | A confirmar se a VPS comporta (checar com a FORGE)       |

### Migrations que vão rodar no deploy (entrypoint: `migrate deploy`)

| Migration                                        | Tipo                                                                                  | Rollback                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `20261125210000_agenda_event_legal_action` (WIP) | Coluna + índice único + FK + **carga de dados** (eventos espelho das ações com prazo) | Ver abaixo. **Perde edições feitas nesses eventos depois do deploy** |
| `20261126200000_session_revocation`              | Tabela nova (aditiva)                                                                 | `DROP TABLE "SessionRevocation";`                                    |
| `20261126013000_capacity_sample`                 | Já na `main`; provavelmente já aplicada em produção                                   | —                                                                    |

Rollback do espelho, **só com o código revertido e depois de um backup**:

```sql
BEGIN;
DELETE FROM "AgendaEvent" WHERE "legalActionId" IS NOT NULL AND "categorySource" = 'AUTO';
ALTER TABLE "AgendaEvent" DROP CONSTRAINT "AgendaEvent_legalActionId_fkey";
DROP INDEX "AgendaEvent_legalActionId_key";
ALTER TABLE "AgendaEvent" DROP COLUMN "legalActionId";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261125210000_agenda_event_legal_action';
COMMIT;
```

Para a revogação de sessão, o mesmo padrão: `DROP TABLE` e depois o `DELETE` em `_prisma_migrations`.

**Rollback da aplicação:** voltar a imagem para o SHA anterior (`DEPLOY_E_ROLLBACK.md`). Rollback de imagem **não** desfaz migration.

### Manifesto da versão (27/11/2026)

**Fonte:** o congelamento **v2** em `docs/reliability/private/release-candidate-20261127-v2/`. O v1 (`release-candidate-20261127/`) fica guardado como histórico; o v2 é o v1 com a correção de texto da landing e este manifesto:

- base `a16a37f`;
- `tracked.patch` e `untracked.tar`, com `SHA256SUMS`.

**Correção da landing (v2):** a landing não promete mais "movimentações". O texto passou a falar em publicações, intimações e comunicações judiciais, que é o que o SIJ e o DJEN entregam. Teste novo: `src/components/landing/landing-claims.test.ts`.

Nada do Bloco A do monitoramento jurídico está nele (conferido por busca). A árvore de trabalho atual tem o Bloco A **por cima**; a versão **não** sai da árvore, sai do congelamento.

**Gate do congelamento v2** (rodado num worktree limpo do v2):

- typecheck: 0 erros;
- ESLint: 0 erros (11 avisos antigos);
- Prettier: limpo;
- 337 arquivos e 4746 testes com integração (`_test`), 0 falhas;
- build de produção OK.

**Caminho até a produção** (cada passo exige autorização):

1. Criar a branch `release/estavel-20261127` a partir de `a16a37f` e aplicar o congelamento.
2. Fazer os commits por grupo (tabela abaixo).
3. Push, PR para a `main`, CI verde (typecheck, lint, format, test, build).
4. Merge na `main`.
5. Disparar à mão **Docker Publish** (`workflow_dispatch`, `publicar_latest=true`).
6. O `legispro_watchtower` recria o `legispro_app` com a nova `:latest`.
7. O entrypoint roda `prisma migrate deploy` (as duas migrations acima).

**Commits propostos** (o agrupamento final é por hunk; dois arquivos têm partes de grupos diferentes):

| #   | Grupo                                                          | Arquivos principais                                                                                                                                                                                                                                                                               |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Trava de banco de teste e ajustes de testes                    | `test-support/*` (guard, setup, global setup, script guard, db), `vitest.config.ts`, `scripts/legispro-migration/*`, `demo-entry` e `mt3` (integração), `dev-host.js`, `dev-single-instance.js`, `package.json` (`-H 127.0.0.1`)                                                                  |
| 2   | Sessão e login (SEC-002/005/007/013/015/023)                   | `auth/session-token.ts`, `auth.ts`, `jwt-secret.ts`, `integracoes/google.ts`, `platform/support-session.ts`, `auth/login-lock.ts`, rotas `auth/login`, `auth/logout`, `perfil/senha` e seus testes, migration `20261126200000_session_revocation`, `schema.prisma` (só `SessionRevocation`)       |
| 3   | Isolamento da agenda e IP do cliente (SEC-003/004/022)         | `tenant/assert-in-tenant.ts`, `agenda-event-repository.ts`, `member-redaction.ts`, rota `agenda/eventos/[id]`, `acordos/repository.ts`, `security/client-ip.ts`, `rate-limit.ts`, `crm/track`, `website/booking`, testes SEC-003; no `docker-compose.yml` **só** a linha `LEGISPRO_TRUSTED_PROXY` |
| 4   | Integridade (BUG-001/002/005/006/007/012)                      | `contracts/*`, `ContratoForm.tsx`, `modules/quotas.ts`, `users/repository.ts`, `process-repository.ts`, `client-repository.ts`, `publicacoes/sync.ts` (só BUG-005), testes de integração correspondentes                                                                                          |
| 5   | Espelho ação→agenda (WIP do dono, com BUG-003/004/013/014/015) | `agenda/action-sync.ts`, `acoes/repository.ts`, `reminder-repository.ts`, `agenda/repository.ts`, `kanban-repository.ts`, rota `agenda/kanban`, `agenda/filters.ts`, `dashboard/*`, `DashboardBody.tsx`, migration `20261125210000`, `schema.prisma` (só `legalActionId`), testes                 |
| 6   | Landing (WIP do dono)                                          | `app/page.tsx`, `components/landing/*`                                                                                                                                                                                                                                                            |
| 7   | Capacidade (WIP do dono): **só com o aval da FORGE**           | `docker-compose.yml` (limites do app e do Postgres), `docker-entrypoint-legispro.sh` (pool)                                                                                                                                                                                                       |
| 8   | Documentação e scanners                                        | `docs/reliability/*` (fora `private/`), ADR-0009, `adr/README.md`, `.semgrep/`, `scripts/reliability/*`, `.gitignore`, `.dockerignore`                                                                                                                                                            |

**Fica fora da versão:**

- `docs/monitoramento-juridico/`: vai com o Bloco A;
- todo o Bloco A: `MonitoredOab`, `Sij*`, `central-sync`, rotas novas e migration `20261127120000`;
- `.env` e `docs/acoes-ia-e-checklist.md` (ignorados pelo Git).

**Verificação depois do deploy** (sem dados de cliente):

- `/api/health` 200;
- login e logout (o token antigo deixa de valer);
- 6 senhas erradas → 429 só para aquele e-mail+IP, não para todos (prova do contrato do NPM);
- abrir a agenda e um evento espelho;
- a capacidade na Gestão SaaS;
- `docker logs legispro_app` sem o aviso de proxy não configurado;
- `_prisma_migrations` com as duas migrations novas.

**Gatilhos de rollback:**

- 429 generalizado no login → contrato do NPM errado: corrigir o NPM ou definir `LEGISPRO_TRUSTED_PROXY`, sem rollback de código;
- erro 5xx novo na agenda ou nas ações → rollback de imagem e, se preciso, o SQL do espelho acima;
- falha no `migrate deploy` → o container não sobe: voltar a imagem; as migrations são transacionais.
