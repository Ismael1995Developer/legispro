# Desempenho e escalabilidade

> **Capacidade comprovada: nenhuma.** Nenhum teste de carga foi executado. Os tetos atuais (`LEGISPRO_COMFORTABLE_ONLINE=100`, 2 GB / 2 CPU no app, pool de 25) são estimativas de configuração, não medições. `LEGISPRO_VALIDATED_ONLINE` só deve ser preenchido com o resultado da Fase 10.

## Recursos atuais (produção, `deploy/legispro/docker-compose.yml`)

A VPS tem 8 GB e 4 vCPU, compartilhados com Karine, LeadForge e o NPM.

| Container                   | Memória             | CPU | Observação                                                                     |
| --------------------------- | ------------------- | --- | ------------------------------------------------------------------------------ |
| `legispro_app`              | 2 GB (heap 1536 MB) | 2   | Réplica única (`container_name` fixo)                                          |
| `legispro_postgres`         | 1 GB                | —   | `max_connections=80`, `shared_buffers=256MB`, `work_mem=2MB`, `shm_size=512mb` |
| `legispro_cron`             | 64 MB               | 0,1 | Loop em shell, chamadas sequenciais                                            |
| `legispro_watchtower`       | 128 MB              | —   |                                                                                |
| `legispro_redis` (proposto) | 192 MB              | —   | Ver [REDIS.md](./REDIS.md)                                                     |

Pool do Prisma no app: `connection_limit=25&pool_timeout=20` (`docker-entrypoint-legispro.sh`).

## Métricas que já existem

Fonte: `src/lib/runtime/capacity.ts`, exposto em `GET /api/platform/capacity`, protegido pela ponte.

| Métrica    | Como é medida                                                                     | Limitação                                            |
| ---------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Online     | Pulso a cada 60 s; online = pulso nos últimos 2 min                               | Em memória (ver REDIS.md)                            |
| Memória    | RSS sobre o limite do container                                                   | —                                                    |
| CPU        | Diferença de duas leituras do cgroup                                              | A primeira leitura vem nula                          |
| Event loop | Média de `monitorEventLoopDelay`; atenção em 50 ms, crítico em 100 ms             | Média, não p99                                       |
| Banco      | `pg_stat_activity`: total, máximo e conexões do app (`application_name=legispro`) | —                                                    |
| Tráfego    | req/s, taxa de erro, p95 e p99 numa janela de 60 s                                | **Só as 2 rotas do dashboard** usam `observeHandler` |
| Jobs       | Contagens de `IntegrationSyncRun`                                                 | `pending` sempre 0                                   |
| Redis      | —                                                                                 | `null` fixo                                          |
| Web vitals | LCP, INP e CLS em `WebVitalSample`, p75 em `/api/painel/vitals`                   | —                                                    |

## Gargalos

### PERF-001 — Dashboard: ~32 consultas por carga contra um pool de 25

- **Módulo:** Dashboard · **Categoria:** Consultas / pool · **Severidade:** P2 · **Status:** Aberto · **Esforço:** M
- **Evidência:**
  - `src/lib/dashboard/repository.ts:236-374`: `Promise.all` com 27 itens; o financeiro expande para 4 `findMany` + 2 agregados (`payment-where.ts:47-56`).
  - Pull do Google de até 4 s no mesmo caminho (`:206`).
  - `executive-repository.ts` faz mais ~21 chamadas.
- **Impacto:** uma única carga pode ocupar o pool inteiro por um instante. Com várias pessoas abrindo o painel ao mesmo tempo (início do expediente), as requisições entram na fila do pool (`pool_timeout=20`), e a latência sobe para todos.
- **Correção proposta:**
  1. Cache Redis de 30 s por tenant e usuário (Fase 6).
  2. Limitar a concorrência interna do `Promise.all` (lotes de ~6).
  3. Tirar o pull do Google do caminho síncrono.
- **Validação:** no teste de carga com 100 usuários, p95 do dashboard abaixo de 800 ms, zero timeout de pool e `waiting` do pool perto de 0.

### PERF-002 — Financeiro somado em JavaScript

- **Severidade:** P2 · **Esforço:** M · **Status:** Aberto
- **Evidência:** `src/lib/dashboard/repository.ts:106-157` traz linhas com `findMany` e soma no Node.
- **Correção proposta:** `aggregate`/`groupBy` no banco.
- **Validação:** mesmo resultado (teste de repositório) e menos linhas transferidas (`EXPLAIN ANALYZE` no Postgres paralelo).

### PERF-003 — Cota de armazenamento recalculada por soma total

- **Severidade:** P2 · **Esforço:** M · **Status:** Aberto
- **Evidência:** `src/lib/modules/quotas.ts:82-99` (`usedStorageBytes`) soma `octet_length` de todos os modelos e documentos gerados a cada gravação. O `OR` impede o uso de índice, e os uploads ficam de fora.
- **Correção proposta:** contador incremental por tenant (coluna + transação), com recálculo periódico só para auditoria.
- **Validação:** o custo da gravação deixa de crescer com o volume (medido com 10 mil documentos sintéticos).

### PERF-004 — Importação carrega todas as linhas em memória

- **Severidade:** P2 · **Esforço:** M · **Status:** Aberto
- **Evidência:** `src/lib/dados/batch-runner.ts:210-260` carrega o `rawData` de todas as linhas. Reverter também percorre linha a linha (`rollback.ts:42`).
- **Correção proposta:** processar em lotes paginados por cursor.
- **Validação:** importar 50 mil linhas sintéticas com RSS estável (pico abaixo de 300 MB).

### PERF-005 — Instrumentação de tráfego cobre só 2 rotas

- **Severidade:** P2 · **Esforço:** P · **Status:** Aberto
- **Evidência:** `observeHandler` (`src/lib/runtime/traffic.ts`) só envolve as rotas do dashboard. A latência e a taxa de erro do restante da API não são medidas.
- **Correção proposta:** aplicar nas rotas mais usadas (Fase 9) ou num wrapper comum de rota.
- **Validação:** o cartão de capacidade mostra p95 e taxa de erro gerais.

### PERF-006 — Rate limit e presença em memória sem teto

- Ver SEC-004 e REDIS.md. A memória cresce com chaves de IP sem poda.

## Plano de carga (Fase 10)

**Ambiente:** somente local ou isolado.

- `docker-compose.legispro-paralelo.yml` (Postgres na 5434) mais app em modo produção (`npm run build && npm start`, ou a imagem Docker), com os **mesmos limites** do compose de produção: `--memory 2g --cpus 2` e Postgres com 1 GB.
- Nunca contra a VPS.

**Dados sintéticos** (script de seed novo, sem dado real):

- 20 escritórios, com 5 a 15 usuários cada;
- por escritório, cerca de 300 clientes, 500 processos, 2 mil eventos de agenda e 3 mil lançamentos financeiros.

**Ferramenta:** k6 (AGPL, mas apenas executado via Docker `grafana/k6`, como ferramenta, sem ser incorporado ao produto, o que é compatível com ADR-0006). Alternativa MIT: `autocannon`, para cenários simples.

**Jornadas** (usuário autenticado, cookie por VU, escritórios distribuídos):

| Jornada     | Peso     | Passos                                       |
| ----------- | -------- | -------------------------------------------- |
| Abrir o dia | 30 %     | login → dashboard → agenda da semana         |
| Consulta    | 30 %     | lista de processos → detalhe → movimentações |
| Cadastro    | 15 %     | criar cliente → criar evento → editar evento |
| Financeiro  | 10 %     | lista de lançamentos → resumo do mês         |
| Presença    | contínua | pulso a cada 60 s por VU                     |
| Ocioso      | 15 %     | think time longo (simula a pessoa lendo)     |

Think time de 3 a 10 s entre passos.

**Degraus:**

- 25, 50, 100 e 150 VUs, com 10 min de platô em cada;
- depois, um degrau de recuperação: cai para 25 e mede quanto tempo leva para voltar ao p95 de base;
- teste de pico: de 25 para 150 em 30 s.

**Critérios de aprovação** (propostos; ajustar com o dono do produto):

| Métrica                         | 100 VUs          | 150 VUs (pico) |
| ------------------------------- | ---------------- | -------------- |
| p95 da API                      | < 800 ms         | < 1500 ms      |
| p99 da API                      | < 2000 ms        | < 4000 ms      |
| Taxa de erro (5xx + timeout)    | < 0,5 %          | < 2 %          |
| Event loop (p99)                | < 100 ms         | < 200 ms       |
| Memória do app                  | < 75 % do limite | < 85 %         |
| Pool (`pool_timeout` estourado) | 0                | 0              |
| Conexões no Postgres            | < 60 de 80       | < 75 de 80     |
| Reinício ou OOM                 | 0                | 0              |
| Recuperação após o pico         | < 2 min          | —              |

**Coleta:** relatório do k6 (JSON e resumo), `docker stats` a cada 5 s, amostras de `/api/platform/capacity` a cada 15 s, `pg_stat_activity`/`pg_stat_statements` (ligar só no ambiente de teste) e `INFO` do Redis.

**Resultado:** a tabela abaixo é preenchida só com números medidos. Sem número, sem declaração de capacidade.

| Degrau | p95 | p99 | Erros | CPU app | Mem app | Pool | Redis | Veredito      |
| ------ | --- | --- | ----- | ------- | ------- | ---- | ----- | ------------- |
| 25     | —   | —   | —     | —       | —       | —    | —     | não executado |
| 50     | —   | —   | —     | —       | —       | —    | —     | não executado |
| 100    | —   | —   | —     | —       | —       | —    | —     | não executado |
| 150    | —   | —   | —     | —       | —       | —    | —     | não executado |
