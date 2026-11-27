# ADR-0009 — Redis (Valkey) para rate limit, presença e cache; fila decidida na Fase 7

**Status:** Proposto (26/11/2026, projeto Reliability & Security, ver `docs/reliability/`). Passa a Aceito quando a Fase 6 for aprovada.

Este ADR refina a orientação de `docs/legispro/ARQUITETURA_LEGISPRO.md` §4 (não deixar `bull`/`ioredis` "instalados e nunca ligados") e de `docs/legispro/OPEN_SOURCE_SHORTLIST.md:82` (não instalar Redis por antecipação). Não contradiz nenhum dos dois: a dependência entra já ligada e resolve problemas medidos.

## Contexto

A meta é suportar 100 usuários simultâneos, com teste de pico de 150. Hoje, todo estado efêmero vive na memória de um único processo Node:

- **Rate limit** (`src/lib/rate-limit.ts`): `Map` sem poda e IP de origem forjável (SEC-004). Zera a cada deploy, porque o Watchtower recria o container.
- **Presença** (`src/lib/runtime/presence.ts`): `Map`, zera a cada deploy e impede réplicas.
- **Dashboard** (`src/lib/dashboard/repository.ts`): ~32 consultas por carga contra um pool de 25 conexões. Sem cache.
- **Capacidade** (`src/lib/runtime/capacity.ts`): campo `redis: null` fixo.

O Postgres já garante a idempotência dos jobs: claim PENDING→SENDING nos lembretes, índice parcial RUNNING no SIJ e `FOR UPDATE` nas recorrências.

A política de licenças (ADR-0006, `LICENSING.md:22`) rejeita por padrão SSPL, BSL, AGPL e "source-available". O Redis oficial, desde a 7.4, é RSALv2/SSPLv1, e a 8.x adiciona AGPLv3.

## Decisão

1. **Servidor Valkey 8** (BSD-3-Clause, fork do Redis 7.2.4 mantido pela Linux Foundation), compatível em protocolo. Não usar o Redis oficial.
2. **Cliente `ioredis`** (MIT), a única dependência nova da Fase 6. É a mesma biblioteca que o BullMQ usaria, então não haverá segunda biblioteca se a fila for para o Redis.
3. **Duas responsabilidades separadas:**
   - Agora, uma instância **de cache** (`legispro_redis`): `volatile-lru`, sem persistência, 128 MB, para rate limit, presença, cache do dashboard e, depois, denylist de sessão e nonces anti-replay.
   - A fila persistente **não** divide a instância com o cache. Ela será decidida na Fase 7, com dados de carga: BullMQ numa segunda instância (`noeviction` + AOF) ou **pg-boss no próprio Postgres**. A recomendação preliminar é o pg-boss, que permite enfileirar na mesma transação, dispensa infra nova e já fica coberto pelo backup.
4. **O Postgres continua sendo a fonte da verdade.** Nada que precise sobreviver a um restart fica só no cache.
5. **O Redis é opcional:** sem `REDIS_URL`, ou com o Redis fora do ar, todo helper volta ao comportamento atual em memória. O healthcheck do app não depende do Redis.
6. **Sem locks distribuídos em Redis agora.** A concorrência fica no Postgres (`pg_advisory_xact_lock`, `FOR UPDATE`, unique).
7. **Rede e segredo:** a instância só existe em `legispro_internal`, sem porta publicada. A senha vem de secret file, com ACL restrita ao prefixo `lp:*`.

## Consequências

- **Ganhos:**
  - Rate limit e presença sobrevivem ao deploy e permitem réplicas no futuro.
  - O dashboard deixa de esgotar o pool sob carga, o que será confirmado na Fase 10.
  - Métricas do Redis aparecem no cartão de capacidade da Gestão SaaS.
- **Custos:**
  - Até 192 MB de RAM na VPS e um container a mais para operar (RUNBOOK).
  - Os ~10 chamadores de `isRateLimited` passam a usar `await`.
- **Risco controlado:** o fallback em memória é exatamente o comportamento atual, então a pior falha do Redis equivale ao estado de hoje.
- **Abandonado:**
  - Redis oficial (licença).
  - Instância única `noeviction` para cache e fila (o cache não despeja e passa a dar erro quando enche).
  - Locks Redis para jobs (duplicariam garantias que o Postgres já dá).
- **Detalhes:** `docs/reliability/REDIS.md`.
