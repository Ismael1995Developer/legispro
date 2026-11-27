# Redis — arquitetura e configuração

Status: **proposto, aguardando aprovação da Fase 6.** Nenhum código ou serviço Redis existe ainda. Decisão formal: [ADR-0009](../legispro/adr/ADR-0009-redis-cache-e-filas.md).

## Princípios

0. **Cache nunca é fonte de permissão, dado jurídico ou regra comercial** (decisão do dono do projeto, 26/11/2026). Permissões, bloqueio de acesso, entitlements, cotas e dados de processos, prazos e clientes são sempre lidos do Postgres. O cache só guarda agregados de exibição (dashboard), contadores e presença.
1. **O PostgreSQL continua sendo a fonte da verdade.** O Redis guarda só estado efêmero (contadores, presença, cache) e, a partir da Fase 7, a fila de jobs.
2. **O cache descartável fica separado da fila persistente**, em duas instâncias com políticas opostas.
3. **O Redis é opcional para funcionar.** Com o Redis fora do ar, o LegisPro volta ao comportamento atual em memória, sem erro para o usuário.
4. **Nada é instalado sem ser ligado** (ver `ARQUITETURA_LEGISPRO.md` §4). `ioredis` entra na Fase 6 já em uso. A biblioteca de fila (BullMQ ou pg-boss, ver abaixo) só entra na Fase 7.
5. **Licença compatível com a política do projeto:** o servidor é Valkey (BSD), não o Redis oficial (RSAL/SSPL/AGPL). Ver "Licença".

## Avaliação dos usos pedidos

| Uso                                  | Decisão               | Motivo                                                                                                                                                                                                                                                      |
| ------------------------------------ | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Presença de usuários online          | **Fase 6**            | Hoje fica num `Map` por processo (`src/lib/runtime/presence.ts`), zera a cada deploy e não serve para réplicas.                                                                                                                                             |
| Rate limit distribuído               | **Fase 6**            | Hoje em memória, sem poda e com IP forjável (SEC-004). O Redis dá TTL natural e sobrevive a restart.                                                                                                                                                        |
| Cache do dashboard                   | **Fase 6**            | ~32 consultas por carga contra um pool de 25 (PERF-001). TTL de 30 s por usuário corta a repetição.                                                                                                                                                         |
| Cache de consultas repetitivas       | **Depois da Fase 10** | Sem dado de carga não se sabe quais. O teste de carga indica os candidatos. Os caches em `Map` atuais (token Google, oferta, LeadForge) funcionam bem em réplica única.                                                                                     |
| Filas de processamento               | **Fase 7**            | Os jobs atuais já são idempotentes no Postgres. A fila se justifica para tirar e-mail e push do Google do caminho da requisição (OPS-001).                                                                                                                  |
| Monitoramento de processos (SIJ)     | **Fase 7**            | O SIJ roda a cada 12 h, já com trava em Postgres (índice parcial RUNNING). A fila ajuda a dividir por escritório.                                                                                                                                           |
| Notificações e tarefas assíncronas   | **Fase 7**            | Mesmo motivo do e-mail.                                                                                                                                                                                                                                     |
| Controle de concorrência / locks     | **Não usar agora**    | Lembretes (claim PENDING→SENDING), SIJ (índice parcial) e recorrências (`FOR UPDATE`) já são seguros. Cotas (BUG-002) devem usar `pg_advisory_xact_lock`, na mesma transação do insert. Um lock Redis aqui adicionaria um segundo ponto de falha sem ganho. |
| Prevenção de jobs duplicados         | **Fase 7**            | `jobId` determinístico no BullMQ (`<tipo>:<tenant>:<chave natural>`).                                                                                                                                                                                       |
| Integrações externas                 | **Fase 7**            | Retry com backoff e DLQ via BullMQ. Hoje o SIJ tem timeout de 15 s e 3 retries próprios (`src/lib/sij/client.ts:20-22`).                                                                                                                                    |
| Denylist de sessão (logout)          | **Com SEC-007**       | `jti` com TTL até o `exp`.                                                                                                                                                                                                                                  |
| Nonce anti-replay da ponte LeadForge | **Com SEC-006**       | `SET NX` com TTL de 10 min.                                                                                                                                                                                                                                 |

## Topologia

|                          | `legispro_redis` (cache) — Fase 6                        | `legispro_redis_queue` (fila) — Fase 7      |
| ------------------------ | -------------------------------------------------------- | ------------------------------------------- |
| Conteúdo                 | Rate limit, presença, cache, denylist, nonces            | Filas BullMQ                                |
| `maxmemory`              | 128 MB                                                   | 64 MB                                       |
| `maxmemory-policy`       | `volatile-lru` (toda chave tem TTL)                      | `noeviction` (exigência do BullMQ)          |
| Persistência             | Nenhuma (`save ""`, `appendonly no`)                     | AOF `appendfsync everysec` + volume nomeado |
| `mem_limit` do container | 192 MB                                                   | 192 MB                                      |
| Rede                     | só `legispro_internal`                                   | só `legispro_internal`                      |
| Imagem                   | `valkey/valkey:8-alpine` pinada por digest (ver Licença) | idem                                        |

### Dimensionamento

O pedido inicial foi de 256 MB, validado aqui com persistência e overhead incluídos.

**Estimativa de dados para 150 usuários:**

| Uso                | Conta                           | Tamanho                                              |
| ------------------ | ------------------------------- | ---------------------------------------------------- |
| Presença           | ~150 membros × 2 ZSETs × ~100 B | < 50 KB                                              |
| Rate limit         | ~5 mil chaves × ~150 B          | < 1 MB                                               |
| Cache do dashboard | ~150 usuários × ~50 KB          | ~7,5 MB no pior caso; com TTL de 30 s fica bem menos |
| **Total**          |                                 | **< 10 MB**                                          |

**Overhead:** o processo Redis base ocupa cerca de 3 MB. A fragmentação (`mem_fragmentation_ratio`) costuma ficar em 1,2 a 1,5. O cache não tem persistência, então não há fork.

**Fila (Fase 7):** jobs com `removeOnComplete: 1000` e `removeOnFail: 5000` ocupam poucos MB. O AOF rewrite faz fork, e o copy-on-write pode, no pior caso, dobrar a memória da instância. Por isso, `mem_limit` igual a cerca de 3 × `maxmemory`.

**Conclusão:** 128 MB de cache e 64 MB de fila (192 MB de dados) cabem com folga dentro de 256 MB. Os limites de container somam **384 MB**, ou cerca de 4,7 % de uma VPS de 8 GB. O LegisPro hoje reserva cerca de 3,2 GB (app 2 GB, Postgres 1 GB, cron e watchtower).

**Validar antes do deploy:**

- Ver o consumo real de Karine, LeadForge e NPM com `docker stats --no-stream` na VPS.
- No teste de carga (Fase 10), medir `used_memory_peak`. Se ficar acima de 50 % do `maxmemory`, rever.

## Segurança

- **Sem porta publicada em produção.** O Redis só existe na rede `legispro_internal`. Em dev, fica em `127.0.0.1:6380`.
- **Senha por arquivo**, em `${LEGISPRO_SECRETS_DIR}/redis_password` com mode 600, nunca no `.env`. A imagem oficial não suporta `*_FILE`, então um entrypoint pequeno (`deploy/legispro/redis/entrypoint.sh`) lê o arquivo e gera a configuração em `tmpfs`. A senha não aparece em `docker inspect` nem em `ps`.
- **ACL:**
  - usuário `default` desligado;
  - usuário `legispro` com `~lp:*` (só o próprio prefixo), `+@all -@dangerous` (sem `FLUSHALL`, `FLUSHDB`, `CONFIG`, `KEYS`, `DEBUG`, `SHUTDOWN`), mais `+info` para as métricas.
- `protected-mode yes`, `rename-command` desnecessário (a ACL cobre).
- O app monta `REDIS_URL` no `docker-entrypoint-legispro.sh`, a partir do arquivo, no mesmo padrão do `DATABASE_URL`.
- **Sem dados sensíveis em valores de cache:** o payload do dashboard contém nomes de clientes, por isso as chaves são isoladas por tenant e usuário, com TTL curto, sem persistência e sem exposição de rede.

## Cliente (`src/lib/redis/client.ts`)

- `ioredis`, singleton em `globalThis`, no mesmo padrão de `src/lib/prisma.ts` (sobrevive ao HMR do dev).
- `connectTimeout: 2000`, `commandTimeout: 300`, `maxRetriesPerRequest: 1`, `enableOfflineQueue: false`. Um comando nunca segura a requisição mais do que ~300 ms.
- `retryStrategy`: backoff exponencial com jitter, teto de 5 s, reconexão infinita em segundo plano.
- Sem `REDIS_URL`, `getRedis()` retorna `null` e todos os helpers usam o caminho local.
- Só no runtime Node. O `src/middleware.ts` (edge) não usa Redis.

## Chaves

Todas têm prefixo `lp:{env}:` e todas têm TTL.

| Chave                                     | Tipo                               | TTL              | Escopo                |
| ----------------------------------------- | ---------------------------------- | ---------------- | --------------------- |
| `rl:{escopo}:{id}:{janela}`               | string (INCR)                      | 2 × janela       | global ou por usuário |
| `presence:all`                            | ZSET (membro = userId, score = ms) | 5 min (renovado) | global                |
| `presence:t:{tenantId}`                   | ZSET                               | 5 min            | tenant                |
| `cache:t:{tenantId}:ver`                  | string (INCR)                      | 1 dia            | tenant                |
| `cache:t:{tenantId}:dash:{userId}:v{ver}` | string (JSON)                      | 30 s             | tenant + usuário      |
| `sess:deny:{jti}`                         | string                             | até o `exp`      | — (SEC-007)           |
| `nonce:platform:{nonce}`                  | string                             | 10 min           | — (SEC-006)           |

## Comportamento de cada uso

### Rate limit

- Janela deslizante aproximada: dois buckets fixos (atual e anterior, ponderado), num script Lua atômico (`INCR` + `PEXPIRE`).
- A API passa a ser `await isRateLimited(key, windowMs, max)`, e os ~10 chamadores ganham `await`.
- `crm/track` e `website/booking` deixam suas cópias locais e passam a usar o helper.
- `getClientIp` (SEC-004) usa `x-real-ip` definido pelo NPM ou o XFF mais à direita, conforme `LEGISPRO_TRUSTED_PROXY_HOPS` (padrão 1).
- **Fallback:** o limitador em memória atual, agora com poda e teto de 50 mil chaves (LRU). O login nunca fica sem limite.

### Presença

- `recordPresence(userId, tenantId)` executa `ZADD` nos dois ZSETs e `PEXPIRE`.
- `countOnline()` executa `ZREMRANGEBYSCORE` (mais de 3 min) e depois `ZCOUNT` (até 2 min), com a mesma semântica atual.
- **Fallback:** o `Map` local atual.

### Cache do dashboard

- Envolve o payload JSON das rotas `api/painel/dashboard/*`. Datas já serializadas, então sem problema de revivência.
- Chave por tenant e usuário, porque o escopo OWN/ALL muda os dados de usuário para usuário. TTL de 30 s.
- **Invalidação:** `INCR cache:t:{tenantId}:ver` nas mutações de agenda, ações, financeiro e processos. As chaves antigas morrem pelo TTL.
- Proteção contra estouro: só um recálculo por chave a cada vez (`SET NX` de 5 s). Os demais esperam ou leem o banco.
- **Fallback:** bypass direto ao Postgres, que é o comportamento atual.

### Métricas

`src/lib/runtime/capacity.ts` hoje tem o campo `redis: null`. Ele passa a ter:

- `INFO memory`: `used_memory`, `used_memory_peak`, `maxmemory`, `mem_fragmentation_ratio`;
- `INFO stats`: `keyspace_hits`, `keyspace_misses`, `evicted_keys`;
- `INFO clients`: `connected_clients`;
- contadores do app: acertos e falhas de cache, uso do fallback, erros e latência de comando.

Isso só é exposto em `/api/platform/capacity` (protegido pela ponte), nunca em rota pública.

## Indisponibilidade (fail-safe)

| Situação                 | Comportamento                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Redis fora do ar no boot | O app sobe normalmente, `getRedis()` fica em reconexão e os helpers usam o fallback                                                                |
| Redis cai em operação    | Comandos falham em ≤ 300 ms e caem para o fallback. Log com rate-limit (1 linha por minuto) e contador de fallback                                 |
| Redis lento              | `commandTimeout` corta a espera e aciona o fallback                                                                                                |
| Redis cheio (cache)      | `volatile-lru` despeja as chaves mais antigas; nada quebra                                                                                         |
| `/api/health`            | Reporta `redis: "ok" \| "degraded" \| "disabled"`, mas **não** falha o healthcheck do container. Redis fora do ar não pode reiniciar o app em loop |

Healthcheck do container: `redis-cli --no-auth-warning -a "$(cat /run/secrets/redis_password)" ping`, ou com `REDISCLI_AUTH` lido no próprio entrypoint.

## Rollback

1. **Sem rebuild:** esvaziar `REDIS_URL` (ou remover o secret) e recriar o container do app. Ele volta 100 % ao comportamento em memória.
2. **Remover o serviço:** `docker compose rm -sf legispro_redis`. Não há perda de dados, porque o cache é descartável.
3. Esta fase não tem nenhuma migration de banco.

## Licença: Valkey em vez do Redis oficial

A política do projeto (`docs/legispro/LICENSING.md:22`, ADR-0006) rejeita por padrão SSPL, BSL, AGPL e licenças "source-available". O Redis oficial, a partir da 7.4, é RSALv2/SSPLv1, e a 8.x adiciona AGPLv3. Nenhuma dessas passa na política sem revisão.

**Valkey** (Linux Foundation, BSD-3-Clause) é o fork do Redis 7.2.4: mesmo protocolo, mesmos comandos, mesma ACL. `ioredis` e BullMQ funcionam sem mudança. Por isso, a imagem é `valkey/valkey:8-alpine`. Neste documento e no código, "Redis" designa o protocolo e o papel; o servidor é Valkey. Os comandos de CLI são `valkey-cli`, e `redis-cli` também vem na imagem.

## Fila: BullMQ ou pg-boss (decidir na Fase 7)

O catálogo OSS do projeto (`docs/legispro/OPEN_SOURCE_CATALOG.md:135-136`) já registra o `pg-boss` (MIT, fila sobre o próprio Postgres) como "aprovado com adaptação", e o BullMQ como "POC necessária".

|                                                | BullMQ + `legispro_redis_queue`    | pg-boss                                           |
| ---------------------------------------------- | ---------------------------------- | ------------------------------------------------- |
| Infra nova                                     | Segunda instância com AOF e volume | Nenhuma (usa o Postgres)                          |
| Enfileirar na mesma transação do dado          | Não (precisa de outbox)            | **Sim** (mesma conexão e transação)               |
| Backup dos jobs                                | Precisa de rotina própria          | Já coberto pelo backup do Postgres                |
| Throughput                                     | Muito alto                         | Suficiente para este volume (dezenas de jobs/min) |
| Carga no pool do Postgres                      | Nenhuma                            | 1–2 conexões do worker                            |
| Recursos (repeat, rate limit, prioridade, DLQ) | Completos                          | Completos para o uso previsto                     |

**Recomendação preliminar: pg-boss.** Fica no mesmo banco que já é a fonte da verdade, permite enfileirar na mesma transação (idempotência mais simples) e dispensa a segunda instância. A decisão final é na Fase 7, com os números da Fase 10. Se a fila ficar no Postgres, a instância `legispro_redis_queue` não é criada.

## Custo

- Sem custo de licença: Valkey sob BSD-3, `ioredis` sob MIT.
- Até 192 MB de RAM na Fase 6. Mais 192 MB na Fase 7, só se for BullMQ.
- CPU desprezível nesse volume.

## Plano de execução da Fase 6 (preparado em 27/11/2026, não iniciado)

**Pré-requisitos já cumpridos:**

- Imagem verificada e fixada: `valkey/valkey@sha256:9971099af41c36e887aabdfe22b80c0fe45df949163dfc9cb434febc57cfc3fc` (8.1.12, BSD-3).
- Cliente `ioredis` 6.1.0 (MIT) identificado, ainda **não** instalado.
- Os três estados que vão para o Valkey já estão isolados em módulos com interface estável e testes: `src/lib/rate-limit.ts` (limite), `src/lib/runtime/presence.ts` (presença) e `src/lib/auth/login-lock.ts` (trava de login do SEC-005).
- A revogação de sessão (SEC-007) **fica no Postgres** (princípio 0). Não migra.

**Passos (um bloco verificável cada):**

| #   | Entrega                                                                                                                                                                                                   | Arquivos                                                                                                     | Teste                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| 1   | Valkey no `docker-compose.dev.yml` (`127.0.0.1:6380`, senha de dev, `maxmemory 128mb`, `volatile-lru`, sem persistência)                                                                                  | `docker-compose.dev.yml`                                                                                     | `valkey-cli ping`                                                                                     |
| 2   | Cliente opcional e resiliente: `getRedis()` devolve `null` sem `REDIS_URL`; `commandTimeout` 300 ms, `enableOfflineQueue: false`, backoff com teto; métricas de acerto, falha e fallback                  | `src/lib/redis/client.ts`, `metrics.ts`; `package.json` (`ioredis`, versão fixada)                           | Unitário com cliente simulado; integração com o Valkey de dev (`describe.skipIf(!REDIS_URL)`)         |
| 3   | Limite distribuído: `isRateLimited` assíncrono (janela deslizante aproximada em script Lua), com fallback para o limitador em memória atual; os ~12 chamadores ganham `await`                             | `src/lib/rate-limit.ts` e rotas                                                                              | Os testes de SEC-004 rodando nos dois modos; Valkey derrubado → fallback                              |
| 4   | Trava de login e presença no Valkey (ZSET/hash com TTL), com fallback em memória                                                                                                                          | `login-lock.ts`, `presence.ts`                                                                               | SEC-005 nos dois modos; contagem de presença entre "duas instâncias" simuladas                        |
| 5   | Cache **seletivo** só do dashboard (30 s por escritório e usuário, invalidação por versão do escritório)                                                                                                  | rotas `api/painel/dashboard/*`                                                                               | Acerto e falha; invalidação após mutação; nunca permissão, dado jurídico nem regra comercial em cache |
| 6   | Métricas no `/api/platform/capacity` (`INFO memory/stats/clients` + contadores) e `/api/health` com `redis: ok/degraded/disabled` (sem derrubar o healthcheck)                                            | `runtime/capacity.ts`, `api/health`                                                                          | Unitário                                                                                              |
| 7   | Produção **preparada, sem deploy**: serviço `legispro_redis` sem porta, na rede `legispro_internal`, senha por secret file, ACL `~lp:*`, healthcheck, `mem_limit 192m`; `REDIS_URL` montado no entrypoint | `deploy/legispro/docker-compose.yml`, `docker-entrypoint-legispro.sh`, `deploy/legispro/redis/entrypoint.sh` | `docker compose config`; checklist do RUNBOOK                                                         |

**Gate:** typecheck, ESLint e Prettier; suíte completa com integração (banco `_test`) **e** com o Valkey de dev; teste de fallback com o Valkey parado.

**Rollback:** esvaziar `REDIS_URL` faz o app voltar ao comportamento em memória sem rebuild. Não há migration.

**Decisões pendentes, antes do passo 3:**

1. **Limite por conta do login:** manter o comportamento atual (o 429 por conta pode ser forçado por terceiros por até 10 min) ou acrescentar o Turnstile no login depois de N falhas. O Turnstile já existe no projeto (`src/lib/security/turnstile.ts`).
2. **Fila (Fase 7):** continua fora desta fase (pg-boss × BullMQ).
