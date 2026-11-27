# Roadmap

Cada fase precisa de aprovação própria antes de começar. Ao concluir uma fase, entregar: evidências, arquivos alterados, testes executados, riscos, custos e pendências. Nada de commit, push, merge ou deploy sem autorização. Nada de migration em produção.

Ferramentas aprovadas em 26/11/2026: Valkey, BullMQ ou pg-boss (por comparação), Semgrep, Trivy, Prisma + EXPLAIN, k6, Vitest e Grafana (com Prometheus a avaliar). O status de cada uma está em [README.md → Ferramentas](./README.md#ferramentas).

## ⏸ Ponto de parada (27/11/2026)

Projeto **pausado** a pedido do dono, para priorizar o monitoramento jurídico (`docs/monitoramento-juridico/`).

| Item                     | Estado na pausa                                                                                                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fases 0–3                | Concluídas, exceto as pendências externas: SEC-001 (rotação da credencial Google), OPS-004 (backup) e a infra do SEC-004                                                                       |
| Fases 4 e 5              | Varreduras iniciais feitas; achados SEC-024 a SEC-027 no backlog (SEC-025, nodemailer, é P1)                                                                                                   |
| Fase 6 (Valkey)          | Plano pronto em REDIS.md, **não iniciada**. Decisão pendente: Turnstile no login                                                                                                               |
| Gate da versão candidata | Typecheck 0 erros; lint 0 erros (11 avisos antigos); Prettier limpo; 336 arquivos / 4744 testes com integração; **build de produção OK** (feito numa cópia, sem tocar o `.next` do `next dev`) |
| Publicação               | Checklist e rollback em RUNBOOK.md → "Publicação da versão candidata"                                                                                                                          |

**Para retomar:** reler esta tabela, o CHANGELOG e o backlog; começar pela Fase 6 ou pelo SEC-025.

## Visão geral

| Fase | Nome                            | Depende de             | Status                                                                          |
| ---- | ------------------------------- | ---------------------- | ------------------------------------------------------------------------------- |
| 0    | Preparação e credenciais        | —                      | **Parcial**: falta a rotação do client secret do Google (ação do dono)          |
| 1    | Auditoria inicial               | —                      | **Concluída** (26/11/2026)                                                      |
| 2    | Correções críticas de segurança | 1                      | **Concluída** (26/11/2026), incluindo a Fase 2.1; pendências de operação abaixo |
| 3    | Vitest e bugs confirmados       | 2                      | **Concluída** (blocos 1 e 2, 26–27/11/2026)                                     |
| 4    | Semgrep                         | 2                      | **Varredura inicial feita** (27/11); regras a afinar                            |
| 5    | Trivy                           | 2                      | **Varredura inicial feita** (27/11); imagem final pendente                      |
| 6    | Valkey                          | 3                      | **Preparada** (plano pronto em REDIS.md); aguardando aprovação                  |
| 7    | BullMQ ou pg-boss               | 6, 10 (dados de carga) | Pendente                                                                        |
| 8    | Prisma + EXPLAIN                | 3                      | Pendente                                                                        |
| 9    | Grafana e observabilidade       | 6                      | Pendente                                                                        |
| 10   | k6 e testes de capacidade       | 6, 8                   | Pendente                                                                        |
| 11   | Qualidade contínua e CI/CD      | 4, 5                   | Pendente                                                                        |

**Ordem recomendada:** 0 → 2 → 3 → 4 → 5 → 6 → 8 → 10 → 9 → 7 → 11. As fases 4 e 5 são curtas e podem rodar em paralelo com a 3.

---

## Fase 0 — Preparação e credenciais

- **Objetivo:** conter credenciais expostas e preparar o ambiente de trabalho.
- **Dependências:** nenhuma.
- **Critérios de aceitação:**
  - [x] `client_secret_*.json` fora de `public/`, ignorado por Git e Docker (SEC-001).
  - [x] Exposição anterior verificada: histórico Git, artefatos de build, imagens Docker e arquivos públicos (ver SECURITY.md → SEC-001).
  - [ ] **Client secret rotacionado e o antigo revogado no Google Cloud** (ação do dono da conta).
  - [ ] `GOOGLE_OAUTH_CLIENT_SECRET` atualizado no `.env` local e no da VPS.
- **Evidências:** `git check-ignore` positivo; `git log --all -S` sem ocorrências em 669 commits; nenhuma imagem local do LegisPro.
- **Rollback:** não se aplica (só remoção de exposição).

## Fase 1 — Auditoria inicial

- **Objetivo:** mapa de módulos, auditoria não destrutiva, backlog priorizado, arquitetura do Valkey e plano de fases.
- **Dependências:** nenhuma.
- **Critérios de aceitação:** `docs/reliability/*` criado; todo item com os 10 campos. ✅
- **Evidências:** AUDIT.md, BUGS.md, SECURITY.md, PERFORMANCE.md, REDIS.md, ADR-0009.
- **Rollback:** só documentação.

## Fase 2 — Correções críticas de segurança

- **Objetivo:** fechar os P0 de autenticação e de isolamento entre escritórios, e auditar os mecanismos equivalentes.
- **Dependências:** Fase 1.
- **Critérios de aceitação:**
  - [x] SEC-002: token de sessão com finalidade explícita (`typ`), algoritmo fixo, `exp` obrigatório; state do OAuth com chave, `typ` e `aud` próprios.
  - [x] SEC-003: responsável e participantes da agenda validados na escrita; leitura e lembretes filtrados por vínculo com o escritório.
  - [x] Auditoria dos mecanismos equivalentes: SEC-022 (acordos) e SEC-013 (usuários) confirmados e corrigidos.
  - [x] Testes de regressão (Vitest), incluindo acesso entre escritórios e token de finalidade errada, com teste de mutação provando que detectam a falha.
  - [x] Consulta somente leitura para detectar vínculos antigos entre escritórios.
  - [ ] Rodar a consulta de detecção na VPS e decidir a limpeza (ação do operador).
  - [ ] Coletar as evidências da VPS para OPS-004 e SEC-004 (script pronto; ação do operador).
- **Evidências:** ver CHANGELOG.md → Fase 2.
- **Rollback:** reverter os arquivos da fase (lista no CHANGELOG). Não há migration. Atenção: depois do deploy, os states de OAuth em andamento (máx. 10 min) deixam de valer, e quem estiver conectando o Google precisa clicar de novo. Sessões existentes continuam válidas (ramo legado).

## Fase 2.1 — Encerramento técnico das falhas críticas

- **Objetivo:** fechar as pontas dos P0 e do ambiente de testes antes dos bugs.
- **Dependências:** Fase 2.
- **Critérios de aceitação:**
  - [x] SEC-002: o ramo legado não aceita state OAuth antigo (prova pelo histórico + testes); travas de vida útil e data limite.
  - [x] SEC-003: listagens da agenda e kanban sem responsável de outro escritório (delta de uma linha nos arquivos do WIP).
  - [x] SEC-011: análise de reset, convite, desbloqueio e cifra do Google; plano por severidade (SECURITY.md).
  - [x] SEC-023: dev escuta só em `127.0.0.1` por padrão.
  - [x] Trava de integração: só `TEST_DATABASE_URL` local `_test`/`_ci`, sem fallback, banco conectado conferido, testes da própria trava.
  - [x] DB-001: ordem, dependências e estado validados por simulação; decisão sem renomear e sem reset.
  - [ ] SEC-001, OPS-004 e SEC-004 continuam pendentes até as evidências reais (rotação; scripts na VPS).
- **Rollback:** reverter os arquivos listados no CHANGELOG; nenhuma migration.

## Fase 3 — Vitest e bugs confirmados

- **Objetivo:** corrigir os bugs P1 confirmados, cada um com teste de regressão que falha antes da correção.
- **Dependências:** Fase 2.
- **Status:** **bloco 1 concluído** (26/11/2026): BUG-001, 002, 003, 004, 007, 012 e 013. Causa, correção e prova de cada um em BUGS.md → "Resultado da Fase 3".
- **Critérios de aceitação (bloco 1):**
  - [x] Teste que falha antes da correção, para cada bug (concorrência real no Postgres para 001, 002, 003, 007).
  - [x] Menor delta; sem migration nova. O `UNIQUE` do BUG-007 fica condicionado à detecção de duplicatas em produção.
  - [x] Typecheck, ESLint e Prettier limpos.
  - [x] Suíte completa com integração no banco `_test`: 328 arquivos, 4692 testes, 0 falhas.
- **Bloco 2 (concluído em 27/11/2026):** SEC-004 (IP do cliente), BUG-005, BUG-006, SEC-005, SEC-007, SEC-015, BUG-014, BUG-015; cota de armazenamento avaliada (DB-006). Resultado em BUGS.md e SECURITY.md. Gate: 336 arquivos, 4744 testes, 0 falhas.
- **Rollback:** cada correção é independente. Nenhuma migration nova. Arquivos por bug no CHANGELOG. `requestKey` e a trava de cota não exigem mudança de dados.

## Fase 4 — Semgrep

- **Objetivo:** análise estática local com regras de segurança para a stack.
- **Dependências:** Fase 2 (as regras customizadas nascem dos padrões de SEC-002, 003, 012, 013, 022).
- **Escopo:**
  - Semgrep CE via Docker, `--metrics=off`; o código não sai da máquina.
  - Rulesets `p/typescript`, `p/nodejsscan`, `p/secrets`, `p/jwt`.
  - Regras próprias em `.semgrep/`:
    - `jwt.verify` sem `algorithms`;
    - Prisma `where` com `tenantId ?` (filtro opcional, SEC-012);
    - `responsibleId`/`participantIds`/`managerId` gravado sem `assertActiveMembers`;
    - `console.*` com objeto de requisição;
    - `NextResponse.json` com `error.stack`.
- **Critérios de aceitação:** relatório inicial em `private/`; falsos positivos marcados; zero achado ERROR novo sem item no backlog.
- **Evidências:** saída SARIF/JSON local.
- **Rollback:** ferramenta externa; remover `.semgrep/`.

## Fase 5 — Trivy

- **Objetivo:** vulnerabilidades em dependências, imagem Docker, configuração (Dockerfile e compose) e segredos.
- **Dependências:** Fase 2.
- **Escopo:** Trivy via Docker: `fs` (package-lock), `config` (Dockerfile, compose), `secret` (working tree) e `image` (build local da imagem, sem push).
- **Critérios de aceitação:** cada achado com severidade, possibilidade real de exploração e correção disponível. **Sem atualização de dependências em massa:** uma por vez, com teste.
- **Evidências:** relatório JSON em `private/`.
- **Rollback:** ferramenta externa.

## Fase 6 — Valkey

- **Objetivo:** presença, rate limit e cache seletivo, conforme REDIS.md e ADR-0009.
- **Dependências:** Fase 3.
- **Critérios de aceitação:**
  - TTL em toda chave, invalidação por versão do escritório e isolamento por tenant.
  - Fallback seguro com o Valkey fora do ar.
  - Nunca usar o cache como fonte de permissão, dado jurídico ou regra comercial.
  - Testes com e sem Valkey; `docker compose config` válido; sem deploy.
- **Rollback:** esvaziar `REDIS_URL` faz o app voltar ao comportamento em memória.

## Fase 7 — BullMQ ou pg-boss

- **Objetivo:** fila persistente para e-mail, push do Google e SIJ por escritório.
- **Dependências:** Fases 6 e 10.
- **Critérios de aceitação:**
  - Comparação registrada (consumo, persistência, retries, idempotência, recuperação, concorrência, impacto no Postgres) e ADR.
  - Só **uma** das duas instalada.
  - Fila separada do cache sujeito a eviction.
- **Rollback:** feature flag por tipo de job; desligada, o envio volta a ser síncrono.

## Fase 8 — Prisma + EXPLAIN

- **Objetivo:** consultas lentas, índices, N+1, transações e pool; também retenção (DB-002), `tenantId` NOT NULL (DB-003) e backup com restore testado (OPS-004).
- **Dependências:** Fase 3. O backup depende das evidências da VPS (Fase 2, pendência do operador).
- **Critérios de aceitação:**
  - `EXPLAIN (ANALYZE, BUFFERS)` **só** no Postgres paralelo, com dados sintéticos em volume (ele executa a consulta).
  - Cada índice novo justificado por plano antes e depois.
  - Migrations testadas no paralelo.
  - Backup automatizado e restore testado num Postgres isolado.
- **Rollback:** `DROP INDEX CONCURRENTLY` documentado por índice.

## Fase 9 — Grafana e observabilidade

- **Objetivo:** monitorar app, PostgreSQL, Valkey, workers, Docker e disponibilidade, integrado ao cartão de capacidade da Gestão SaaS.
- **Dependências:** Fase 6.
- **Escopo:** avaliar Prometheus e o mínimo de exporters (postgres_exporter, redis_exporter, cAdvisor ou node_exporter) contra o custo na VPS de 8 GB. Grafana e Prometheus só na rede interna, acessados por túnel SSH.
- **Critérios de aceitação:**
  - Nada exposto publicamente.
  - Consumo medido (CPU, RAM, disco e retenção).
  - Alertas com limites configuráveis.
  - `x-request-id` ponta a ponta (OPS-002).
- **Rollback:** remover os serviços do compose; o app não depende deles.

## Fase 10 — k6 e testes de capacidade

- **Objetivo:** validar 25, 50, 100 e 150 usuários em ambiente isolado.
- **Dependências:** Fases 6 e 8.
- **Critérios de aceitação:** plano de PERFORMANCE.md executado; resultados medidos na tabela; `LEGISPRO_VALIDATED_ONLINE` só a partir deles. Sem produção, sem dado real, sem API externa que gere cobrança.
- **Rollback:** ambiente descartável.

## Fase 11 — Qualidade contínua e CI/CD

- **Objetivo:** levar Semgrep, Trivy, `npm audit` e os testes de integração para o CI, e configurar o dependabot.
- **Dependências:** Fases 4 e 5.
- **Critérios de aceitação:** passos no CI primeiro como não bloqueantes, depois bloqueantes em ERROR/CRITICAL; integração rodando contra um Postgres de serviço do CI.
- **Rollback:** desligar o passo no workflow.

---

## Histórico de numeração

A numeração foi reorganizada em 26/11/2026, a pedido do dono do projeto. A versão anterior, da Fase 1, era:

| Antiga | Nome antigo                       | Corresponde a   |
| ------ | --------------------------------- | --------------- |
| 0      | Contenção do segredo OAuth        | 0               |
| 1      | Projeto, documentação e auditoria | 1               |
| 2      | Redis (Valkey) em dev             | 6               |
| 3      | Segurança P0/P1                   | 2 (P0) e 3 (P1) |
| 4      | Integridade dos dados P1          | 3               |
| 5      | Observabilidade e Gestão SaaS     | 9               |
| 6      | Teste de carga                    | 10              |
| 7      | Fila persistente                  | 7               |
| 8      | Ferramentas de segurança          | 4, 5 e 11       |
| 9      | PostgreSQL: retenção, backup      | 8               |

## Trilha de progresso (evita reler o que já foi lido)

| Data                                                          | O que foi lido ou auditado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Resultado                                                                                                                                                                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 26/11/2026                                                    | `CLAUDE.md`, composes (dev, paralelo, prod), entrypoint, Dockerfile, CI, `rate-limit.ts`, `cache.ts`, `runtime/*`, `prisma.ts`, `middleware.ts`, auth (login, logout, reset, senha, sessão), `integracoes/google.ts` (state), `agenda-event-repository.ts`, `action-sync.ts` (WIP), `contracts/repository.ts`, `publicacoes/sync.ts`, `process-repository.ts` (dependentes), `client-repository.ts`, `modules/quotas.ts`, `dashboard/repository.ts`, `schema.prisma` (tenant, unique, onDelete), docs de deploy, backup, licenças e ADRs          | AUDIT.md, BUGS.md, SECURITY.md, PERFORMANCE.md                                                                                                                                                                           |
| 26/11/2026 (Fase 2)                                           | Todos os usos de `jsonwebtoken`/`getJwtSecret` (`auth.ts`, `support-session.ts`, `google.ts`, `password-reset.ts`, `integracoes/crypto.ts`); escrita de IDs de usuário em agenda, acordos, usuários, processos (prazos, audiências), contratos, lembretes, ações, casos, parceiros, departamentos; leitura de participantes e responsáveis; destinatários de lembretes e avisos; `dev-single-instance.js`                                                                                                                                         | SEC-002, 003, 013, 022 corrigidos; SEC-023 registrado; AUDIT.md → Rodada 2                                                                                                                                               |
| 26/11/2026 (Fases 2.1 e 3)                                    | Histórico git de `jwt.sign` (4 commits); `agenda/repository.ts`, `kanban-repository.ts` (só o retorno); `password-reset.ts`, `integracoes/crypto.ts`; `dev-single-instance.js`; `test-support/*`, `vitest.config.ts`, os 28 `*.integration.test.ts` (guarda); migrations `20261125210000`/`20261126013000` (simulação); `contracts/repository.ts` + `ContratoForm.tsx`; `modules/quotas.ts`, `process-repository.ts`, `users/repository.ts`; `clientes/client-repository.ts`; `action-sync.ts`; `dashboard/repository.ts`; rota de troca de senha | SEC-002 (travas), SEC-003 (listagens), SEC-023 corrigidos; SEC-011 analisado e planejado; trava de testes nova; DB-001 decidido; BUG-001, 002, 003, 004, 007, 012, 013 corrigidos; BUG-014, BUG-015, OPS-010 registrados |
| 27/11/2026 (Fase 3 bloco 2, Fases 4/5 iniciais, preparo da 6) | Todos os leitores de cabeçalho de IP (9 rotas + 3 implementações); `publicacoes/sync.ts`; relações de `Process`/`Client` no schema; `login/route.ts` + `login-lock.ts`; logout; troca de senha; `acoes/repository.ts` (4 transações); `contracts/repository.ts`; `documentos/*` (cota); advisories do Trivy (GHSA-69fq-xp46-6x23) e verificação Sigstore; saídas do Semgrep/Trivy                                                                                                                                                                 | SEC-004/005/007/015 e BUG-005/006/014/015 corrigidos; SEC-024 a 027 e DB-006 registrados; plano da Fase 6                                                                                                                |
