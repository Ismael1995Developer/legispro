# Estratégia de testes

## Camadas

| Camada             | Ferramenta                                                                                                                      | Onde roda                                                                                                       | Quando                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Unitário           | vitest (`src/**/*.test.ts`, ambiente node)                                                                                      | Local e CI                                                                                                      | Toda mudança                                               |
| Integração         | vitest `*.integration.test.ts` contra o banco `legispro_test` (container de `docker-compose.legispro-paralelo.yml`, porta 5434) | **Só local**, com `TEST_DATABASE_URL` (ver "Trava dos testes de integração"). No CI ficam em skip até a Fase 11 | Mudanças em repositório, migration, tenant ou concorrência |
| Regressão          | Um teste por item corrigido do backlog, nomeado com o ID (`it("BUG-007: ...")`)                                                 | Local e CI                                                                                                      | Toda correção                                              |
| Redis              | vitest com dois modos: client mockado (CI) e Valkey real do `docker-compose.dev.yml` (local, `describe.skipIf(!REDIS_URL)`)     | Local e CI                                                                                                      | Fase 6 em diante                                           |
| Carga              | k6 via Docker (`grafana/k6`) contra ambiente isolado                                                                            | **Só local/isolado**                                                                                            | Fase 10. Ver PERFORMANCE.md                                |
| Segurança estática | gitleaks, semgrep `--metrics=off`, trivy fs/image, `npm audit --omit=dev`, todos via Docker local                               | Local; depois no CI                                                                                             | Fases 4, 5 e 11                                            |

## Regras

- **Testes direcionados primeiro:** `npx vitest run <caminho>`. A suíte completa (`npm test`) roda uma vez no fim de cada fase. Não repetir `npm run build` sem necessidade.
- **Dados sintéticos sempre.** Nunca usar dump de produção, CPF real ou e-mail real. Use os geradores de `src/lib/test-support`.
- **Concorrência:** bugs de corrida (BUG-001, 002, 003, 007) são testados com `Promise.all` de N chamadas reais contra o Postgres paralelo. Mock não reproduz corrida.
- **Cross-tenant:** toda rota ou repositório que recebe ID de outra entidade ganha um teste com dois tenants, seguindo o padrão de `src/lib/tenant/*.integration.test.ts`.
- **Segurança fora de produção:** testes de segurança só rodam em ambiente local ou isolado.
- **Duas falhas repetidas sem evidência nova:** parar e reportar.

## Checklist de revisão de migration

- [ ] Nenhum `DELETE`/`DROP`/`TRUNCATE` sem guarda (`WHERE NOT EXISTS`, checagem de contagem) e sem aprovação explícita (DB-004).
- [ ] Constraint nova (UNIQUE, NOT NULL, FK) precedida de um script **somente leitura** que lista os conflitos existentes.
- [ ] Timestamp posterior à última migration commitada (DB-001).
- [ ] Aplicada no Postgres paralelo com `prisma migrate deploy`, seguida de `prisma migrate status` limpo.
- [ ] Rollback descrito no PR.
- [ ] Nunca rodar migration em produção a partir desta máquina.

## Comandos de referência

```bash
# Postgres de integração (porta 5434)
docker compose -f docker-compose.legispro-paralelo.yml up -d

# Teste direcionado
npx vitest run src/lib/agenda

# Fim de fase
npm run typecheck && npm run lint && npm test

# Fase 6: Valkey de dev (127.0.0.1:6380)
docker compose -f docker-compose.dev.yml up -d redis
```

## Trava dos testes de integração (Fase 2.1, 26/11/2026)

**Por quê:** a trava antiga aceitava bancos `*_dev` lidos de `DATABASE_URL`. Com o `.env` apontando para `legispro_dev`, um `npm test` gravava e apagava dados no banco de desenvolvimento.

**Regras** (`src/lib/test-support/database-guard.ts`, com testes em `database-guard.test.ts`):

| Regra                | Como                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fonte única          | `TEST_DATABASE_URL`. **Nunca** cai para `DATABASE_URL`                                                                                                                 |
| Só banco isolado     | Host local (`localhost`, `127.0.0.1`, `::1`) e nome terminado em `_test` ou `_ci`                                                                                      |
| Bloqueios explícitos | `*_dev`, nomes de produção (`legispro`, `*prod*`), host remoto, `NODE_ENV=production`                                                                                  |
| Sem a variável       | `vitest-setup.ts` fixa `DATABASE_URL` numa URL bloqueada (porta 9) antes de qualquer import; as suítes de integração são puladas e nenhum teste alcança o banco de dev |
| Variável inválida    | `vitest-global-setup.ts` **aborta** a execução com o motivo (não pula em silêncio)                                                                                     |
| Banco conectado      | O global setup confere `current_database()` contra a URL antes da suíte                                                                                                |
| Scripts              | `scripts/legispro-migration/*` mantêm a regra antiga (`script-database-guard.ts`), porque não são testes                                                               |

**Preparar o banco de teste** (uma vez; local; dados sintéticos):

```bash
docker compose -f docker-compose.legispro-paralelo.yml up -d
docker exec legispro_paralelo_db createdb -U legispro legispro_test
export DATABASE_URL="postgresql://legispro:<senha de dev do compose>@localhost:5434/legispro_test?schema=public"
npx prisma migrate deploy
# Pré-condição de mt1, tenant-isolation e tenant-admin-real (OPS-010):
npx tsx scripts/legispro-migration/seed-test-data.ts
npx tsx scripts/legispro-migration/backfill-karine-tenant.ts
```

**Rodar:**

```bash
# só unitários (integração pulada): seguro, nunca toca banco
npm test
# com integração, no banco isolado; TZ=UTC é pré-condição do overview-repository
TZ=UTC TEST_DATABASE_URL="postgresql://legispro:<senha>@localhost:5434/legispro_test?schema=public" npm test
```

No Windows, se `npx vitest` não for encontrado neste shell, use `node node_modules/vitest/vitest.mjs run <caminho>`. O mesmo vale para `node node_modules/typescript/bin/tsc --noEmit` e `node node_modules/prettier/bin/prettier.cjs`.

**Resultado de referência (26/11/2026):** suíte completa com integração: **328 arquivos, 4692 testes, 0 falhas, 0 pulados**.

## Testes de mutação (itens de segurança)

Para cada correção de segurança, desligue temporariamente a validação e confirme que os testes **falham**. Depois, restaure. Na Fase 2, desligar a validação da agenda derrubou 8 testes.

## Segurança estática local (Fases 4 e 5, 27/11/2026)

| Ferramenta                                | Comando                                         | Saída                                           |
| ----------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| Semgrep CE 1.153.1 (digest fixado)        | `sh scripts/reliability/scan-semgrep.sh`        | `docs/reliability/private/scans/semgrep-*.json` |
| Trivy 0.76.2 (digest fixado e verificado) | `sh scripts/reliability/scan-trivy.sh [imagem]` | `docs/reliability/private/scans/trivy-*.json`   |

**Regras:**

- Rodam via Docker, sem login nem telemetria. O código não sai da máquina; a rede só baixa regras e o banco de vulnerabilidades.
- Imagens sempre por **digest**. Para trocar a versão do Trivy, repita a verificação (checksums da release com assinatura Sigstore e hash do binário da imagem). Nunca use v0.69.4 a 0.69.6.
- Não corrigir alertas em massa: cada achado vira item no backlog, com triagem de exploração real.

## IP do cliente nos testes (SEC-004)

`vitest-setup.ts` define `LEGISPRO_TRUSTED_PROXY=xff:1`: os testes simulam um proxy confiável que anexa o IP ao `X-Forwarded-For`. Os testes do próprio contrato (`src/lib/security/client-ip.test.ts`) passam o modo explicitamente, inclusive `none`.
