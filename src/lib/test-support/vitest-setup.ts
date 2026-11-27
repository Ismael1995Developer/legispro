/**
 * Roda antes de CADA arquivo de teste (vitest `setupFiles`), antes de
 * qualquer import do próprio teste. Fixa o banco que os testes enxergam —
 * ver `testDatabaseEnv` em `database-guard.ts`.
 */
import { testDatabaseEnv } from "./database-guard";

Object.assign(process.env, testDatabaseEnv(process.env));

// SEC-004: os testes simulam UM proxy confiável que anexa o IP da conexão ao
// X-Forwarded-For (contrato `xff:1`). Sem contrato, o padrão é `none`
// (nenhum cabeçalho vale) — testado em `src/lib/security/client-ip.test.ts`.
process.env.LEGISPRO_TRUSTED_PROXY ??= "xff:1";
