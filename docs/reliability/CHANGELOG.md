# Changelog — Reliability & Security

## Status dos hotfixes (30/11/2026) — fora do Bloco A

Registro separado do monitoramento jurídico. Todos estão mesclados na `main`; a publicação fica com a FORGE e **não foi verificada** nesta entrega.

| Hotfix                | PR / repositório                                                       | Mesclado   | Situação                                                                                                                        |
| --------------------- | ---------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação          | #63 `fix/lp-support-login` (LegisPro)                                  | 27/11/2026 | Na `main`. A marca `lp_support` órfã deixa de trancar o login                                                                   |
| Pagamento             | #630 `fix/bug-044-isencao-plano-credencial-legispro` (LeadForge)       | 27/11/2026 | Na `main` da LeadForge. Isento não recebe cobrança; Basic não vira gratuito (Bug-044)                                           |
| Telemetria/capacidade | #64 (LegisPro) e #631 (LeadForge), `hotfix/capacidade-pool-telemetria` | 27/11/2026 | Nas duas `main`. Conexões abertas não contam como pool cheio; parser aceita telemetria v2                                       |
| Exclusão de usuários  | #65 `fix/delete-user-multi-tenant` (LegisPro)                          | 28/11/2026 | Na `main`. Exclusão física só sem vínculo ativo em outro escritório                                                             |
| Frontend              | #66 `fix/frontend-quality-ux` (LegisPro)                               | 28/11/2026 | Na `main`. Entrega 1 (PanelShell, modal, Kanban, Processos, Clientes e Login). Detalhes em `docs/frontend-quality/CHANGELOG.md` |

Os quatro hotfixes do LegisPro entram na mesma imagem que o Bloco A, porque a publicação parte da `main`. A FORGE valida cada um como item próprio.

## Fase 3 (bloco 2), Fases 4/5 iniciais e preparo da Fase 6 (27/11/2026)

Sem commit, push, PR ou deploy. **Uma migration nova, aditiva** (`20261126200000_session_revocation`), aplicada só no banco `_test`. Nenhuma ferramenta foi instalada no projeto: Semgrep, Trivy, Cosign e Valkey rodam via Docker.

| Item      | Código                                                                                                                                                                                                                                                      | Testes                                                                                                     |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| SEC-004   | `src/lib/security/client-ip.ts` (novo); `rate-limit.ts` (delegação, poda, teto); `crm/track` e `website/booking` (cópias removidas); `vitest-setup.ts` (contrato de teste); `deploy/legispro/docker-compose.yml` (+`LEGISPRO_TRUSTED_PROXY`)                | `security/client-ip.test.ts` (24)                                                                          |
| BUG-005   | `publicacoes/sync.ts` (`refreshSeenPublication`)                                                                                                                                                                                                            | `publicacoes/sync-refresh.test.ts` (2)                                                                     |
| BUG-006   | `processos/process-repository.ts`, `clientes/client-repository.ts`                                                                                                                                                                                          | `processos/delete-dependents.integration.test.ts` (5)                                                      |
| SEC-005   | `auth/login-lock.ts` (trava por conta+IP), `api/auth/login/route.ts`                                                                                                                                                                                        | `login/route.sec-005.test.ts` (4); `login/route.test.ts`: 4 casos de trava reescritos para o contrato novo |
| SEC-007   | `prisma/schema.prisma` (+`SessionRevocation`, só o modelo e a relação; efeitos do `prisma format` revertidos), migration aditiva, `auth/session-token.ts` (`jti`), `auth.ts` (`revokeSession`, checagem na consulta do usuário), `api/auth/logout/route.ts` | `logout/route.sec-007.integration.test.ts` (4)                                                             |
| SEC-015   | `api/painel/perfil/senha/route.ts`                                                                                                                                                                                                                          | `senha/route.sec-015.test.ts` (2)                                                                          |
| BUG-015   | `acoes/repository.ts` (WIP; 4 chamadas para dentro da transação)                                                                                                                                                                                            | `acoes/action-agenda-consistency.integration.test.ts` (3)                                                  |
| BUG-014   | `contracts/repository.ts`                                                                                                                                                                                                                                   | `contracts/contract-agenda.integration.test.ts` (1)                                                        |
| Fases 4/5 | `.semgrep/legispro.yml`, `scripts/reliability/scan-semgrep.sh`, `scripts/reliability/scan-trivy.sh`                                                                                                                                                         | Varreduras locais; relatórios em `private/scans/`                                                          |

**Provas de que os testes pegam a falha:** SEC-005 (3/4) e SEC-007 (4/4) rodaram contra a versão do Git e falharam. Os demais falhavam antes da correção.

**Gate:** typecheck 0 erros; ESLint e Prettier limpos; suíte completa com integração (`_test`, `TZ=UTC`): **336 arquivos, 4744 testes, 0 falhas**.

## Fase 3 (bloco 1) — Bugs confirmados (26/11/2026)

Sem commit, push ou deploy. **Sem migration nova.** Cada bug tem um teste que falhava antes (detalhes em BUGS.md → "Resultado da Fase 3").

| Bug              | Arquivos de código                                                                                       | Testes                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| BUG-001          | `contracts/repository.ts`, `contracts/validation.ts`, `components/painel/ContratoForm.tsx`               | `contract-idempotency.integration.test.ts` (4), `validation.request-key.test.ts` (2)                                   |
| BUG-002          | `modules/quotas.ts`, `processos/process-repository.ts`, `users/repository.ts`, `contracts/repository.ts` | `modules/quotas.integration.test.ts` (5); dublê de `process-repository.test.ts` ganhou `$executeRaw`                   |
| BUG-003, BUG-004 | `agenda/action-sync.ts` (WIP), `agenda/reminder-repository.ts`                                           | `agenda/action-sync.integration.test.ts` (2); `action-sync.test.ts` (WIP) ajustado para `upsert` e para o 3º argumento |
| BUG-007          | `clientes/client-repository.ts`                                                                          | `clientes/lead-conversion.integration.test.ts` (2)                                                                     |
| BUG-012          | `auth.ts`, `auth/session-token.ts`, `users/repository.ts`, `app/api/painel/perfil/senha/route.ts`        | `perfil/senha/route.bug-012.test.ts` (2); `route.test.ts` com uma expectativa ajustada                                 |
| BUG-013          | `dashboard/repository.ts` (WIP)                                                                          | `dashboard/repository.test.ts` (+1)                                                                                    |

**Operação:** `scripts/reliability/detectar-duplicatas.sql` (somente leitura; pré-requisito do UNIQUE do BUG-007).

**Incidente de processo, já corrigido:** ao criar o teste do BUG-012, sobrescrevi por engano o `perfil/senha/route.test.ts` existente. Ele foi restaurado do Git (diff vazio), e o teste novo foi para `route.bug-012.test.ts`.

## Fase 2.1 — Encerramento técnico das falhas críticas (26/11/2026)

| Item            | Mudança                                                                                                            | Arquivos                                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SEC-002         | Travas do ramo legado: vida útil ≤ 10 dias e data limite 20/12/2026; prova pelo histórico git                      | `auth/session-token.ts`, `session-token.test.ts` (+4)                                                                                                                                                                                            |
| SEC-003         | Listagens da agenda e kanban sem responsável de outro escritório                                                   | `agenda/member-redaction.ts` (novo), `agenda/repository.ts` e `kanban-repository.ts` (WIP; só o retorno), `member-redaction.test.ts` (3), caso novo no teste de integração                                                                       |
| SEC-011         | Análise e plano (sem código)                                                                                       | SECURITY.md; `scripts/reliability/verificar-tokens-google-texto-puro.sql`                                                                                                                                                                        |
| SEC-023         | Dev só em `127.0.0.1` por padrão; `LEGISPRO_DEV_HOST` para abrir                                                   | `src/dev-host.js` (novo), `dev-single-instance.js`, `package.json` (`dev:turbo`, `dev:erp`), `dev-host.test.ts` (3)                                                                                                                              |
| Trava de testes | Só `TEST_DATABASE_URL` local `_test`/`_ci`; sem fallback; banco conectado conferido; scripts mantêm a regra antiga | `test-support/database-guard.ts` (reescrito), `vitest-setup.ts` e `vitest-global-setup.ts` (novos), `script-database-guard.ts` (novo), `db.ts`, `vitest.config.ts`, imports dos 2 scripts de `legispro-migration`, `database-guard.test.ts` (23) |
| OPS-010         | Testes que dependiam de dado escondido                                                                             | `mt3-agenda-cross-tenant.integration.test.ts` (ator próprio), `demo-entry.integration.test.ts` (limpa `SystemOption`)                                                                                                                            |
| DB-001          | Simulação e decisão: não renomear                                                                                  | BUGS.md                                                                                                                                                                                                                                          |

**Ambiente local:** banco `legispro_test` criado no container de teste (porta 5434), com migrations e seed sintético. O container foi parado ao final.

## Fase 2 — Correções críticas de segurança (26/11/2026)

Sem commit, push ou deploy. Sem migration nova. O WIP da branch (espelho ação→agenda) foi preservado: nada em `action-sync.ts`, nas listagens da agenda nem no kanban foi tocado.

### Corrigido

| Item                           | O que mudou                                                                                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SEC-002** (P0)               | Sessão com finalidade explícita: `typ: "session"`, HS256 fixo, `exp` obrigatório, `purpose` recusado. State do OAuth com chave derivada própria, `typ` e `aud`. Sessões antigas seguem válidas (transição). |
| **SEC-003** (P0)               | Agenda: responsável e participantes validados na escrita; leitura do evento e lembretes filtrados por vínculo com o escritório.                                                                             |
| **SEC-022** (P1, novo)         | Acordos: responsável de outro escritório recusado.                                                                                                                                                          |
| **SEC-013** (P1, era hipótese) | Usuários: gestor e departamentos de outro escritório recusados; vínculo legado preservado na edição.                                                                                                        |
| **SEC-011** (parcial)          | Algoritmo fixado em todo `jwt.verify`; state OAuth com chave derivada.                                                                                                                                      |

### Arquivos

**Código:**

- `src/lib/auth/session-token.ts` (novo)
- `src/lib/jwt-secret.ts` (`getPurposeKey`)
- `src/lib/auth.ts`
- `src/lib/platform/support-session.ts`
- `src/lib/integracoes/google.ts`
- `src/lib/agenda/agenda-event-repository.ts`: só a validação de membros. O arquivo também tem WIP seu.
- `src/lib/agenda/reminder-repository.ts`
- `src/app/api/painel/agenda/eventos/[id]/route.ts`: só o GET. O arquivo também tem WIP seu, no PATCH.
- `src/lib/tenant/assert-in-tenant.ts` (`activeMemberOf`)
- `src/lib/acordos/repository.ts`
- `src/lib/users/repository.ts`

**Testes:**

- `src/lib/auth/session-token.test.ts` (novo, 17)
- `src/lib/agenda/agenda-event-members.test.ts` (novo, 7)
- `src/lib/agenda/reminder-repository.test.ts` (+2; fixture ajustado)
- `src/lib/acordos/repository.responsible-tenant.test.ts` (novo, 3)
- `src/lib/users/repository.test.ts` (+4; mock ganhou `department` e `userDepartment`)
- `src/lib/tenant/sec-003-agenda-members.integration.test.ts` (novo, 5, banco paralelo)

**Operação:**

- `scripts/reliability/detectar-vinculos-cross-tenant.sql`: somente leitura.
- `scripts/reliability/coletar-evidencias-vps.sh`: somente leitura, LF.
- `.gitignore`: `scripts/reliability/` liberado para versionamento (`scripts/*` é ignorado por padrão).

**Documentação:** ROADMAP (renumerado, com histórico), SECURITY, BUGS, README (ferramentas), AUDIT (rodada 2), TESTING, RUNBOOK, CHANGELOG e `private/SECURITY-FINDINGS.md`.

### Testes executados

| Gate                                                                      | Resultado                                                                                                    |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Testes direcionados (auth, agenda, acordos, usuários, callback do Google) | Verdes                                                                                                       |
| Integração no banco paralelo (novo + `mt3-agenda-cross-tenant`)           | 18/18                                                                                                        |
| Mutação                                                                   | Validação da agenda desligada → 8 testes falham. Verificação antiga reproduzida → aceita o state como sessão |
| `tsc --noEmit`                                                            | 0 erros                                                                                                      |
| ESLint nos arquivos alterados                                             | Limpo                                                                                                        |
| Prettier nos arquivos alterados                                           | Limpo                                                                                                        |
| Suíte completa                                                            | 4468 passando, 2 falhando, 167 pulados                                                                       |

As 2 falhas da suíte completa são de integração (`mt1-cross-tenant`, `tenant-isolation`) e rodaram no banco de **dev** por causa do `.env`. Elas passam no banco paralelo limpo (22/22 nos três arquivos), então vêm do estado do banco de dev, não da mudança.

### Ambiente

- Banco paralelo local (`legispro_paralelo_db`, porta 5434) iniciado e com as migrations pendentes aplicadas. É só de teste e nunca produção.
- O Prisma Client foi regenerado (tipos). A DLL do motor estava bloqueada por um processo `node` em execução; os tipos foram atualizados mesmo assim.

## Fase 1 — Projeto e auditoria inicial (26/11/2026)

### Adicionado

- `docs/reliability/`: README, ROADMAP, AUDIT, BUGS, SECURITY, PERFORMANCE, REDIS, TESTING, RUNBOOK e CHANGELOG.
- `docs/legispro/adr/ADR-0009-redis-cache-e-filas.md` (Proposto), com a linha correspondente no índice de ADRs.
- `docs/reliability/private/SECURITY-FINDINGS.md`: local, fora do Git e do Docker.
- Backlog inicial:

| Prefixo | Itens | Distribuição |
| ------- | ----- | ------------ |
| `SEC-`  | 21    | 3 P0, 4 P1   |
| `BUG-`  | 13    | —            |
| `DB-`   | 5     | —            |
| `OPS-`  | 9     | —            |
| `PERF-` | 6     | —            |

### Segurança (Fase 0, parcial)

- **SEC-001:** credencial OAuth do Google movida de `public/Api google Calendario/` para `secrets/google-oauth/`.
- `.gitignore`: `/secrets/`, `client_secret_*.json`, `docs/reliability/private/` e a liberação de `docs/reliability/` (antes ignorada pela regra `docs/*`).
- `.dockerignore`: `client_secret_*.json` e `docs/reliability/private/`.
- **Pendente:** rotação do client secret no Google Cloud (ação do dono da conta).

### Sem mudança de comportamento

- Nenhum arquivo de código da aplicação foi alterado.
- O trabalho em andamento da branch (`feat/capacidade-painel`) foi preservado.
