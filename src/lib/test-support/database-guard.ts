/**
 * Trava dos testes de INTEGRAÇÃO (Fase 2.1, docs/reliability/TESTING.md).
 *
 * Histórico: a trava anterior (Feature-031.6) aceitava bancos `*_dev` e o
 * "paralelo", lidos de `DATABASE_URL`. Com o `.env` local apontando para
 * `legispro_dev`, um `npm test` gravava e apagava dados no banco de
 * desenvolvimento (26/11/2026).
 *
 * Regras agora:
 *   - a ÚNICA fonte é `TEST_DATABASE_URL`. Nunca há fallback para
 *     `DATABASE_URL`;
 *   - só host local (localhost, 127.0.0.1, ::1);
 *   - só banco com nome terminado em `_test` ou `_ci`;
 *   - `*_dev`, nomes de produção e `NODE_ENV=production` são recusados com
 *     motivo explícito;
 *   - o banco EFETIVAMENTE conectado é conferido uma vez, antes da suíte
 *     (`vitest-global-setup.ts`): `current_database()` tem de bater.
 * Sem "força" por variável de ambiente, de propósito.
 */

/** Hosts locais aceitos. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** Bancos isolados de teste: `<qualquer>_test` ou `<qualquer>_ci`. */
export const TEST_DATABASE_NAME = /^[a-z0-9_]+_(test|ci)$/i;

/** URL usada no lugar de `DATABASE_URL` quando não há banco de teste
 * válido: porta 9 (discard) num host local, banco inexistente. Qualquer
 * consulta acidental falha na hora, em vez de cair no banco de dev. */
export const BLOCKED_DATABASE_URL =
  "postgresql://blocked:blocked@127.0.0.1:9/no_test_database_configured";

export type TestDatabaseCheck =
  | { ok: true; url: string; database: string }
  | { ok: false; reason: string };

/** Valida uma URL candidata a banco de teste. Não conecta. */
export function checkTestDatabaseUrl(
  url: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): TestDatabaseCheck {
  if (nodeEnv === "production") {
    return { ok: false, reason: "NODE_ENV=production" };
  }
  if (!url) {
    return { ok: false, reason: "TEST_DATABASE_URL não definida" };
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "TEST_DATABASE_URL inválida" };
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    return { ok: false, reason: "TEST_DATABASE_URL não é PostgreSQL" };
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    return {
      ok: false,
      reason: `host "${parsed.hostname}" não é local (só localhost/127.0.0.1/::1)`,
    };
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (/_dev$/i.test(database)) {
    return { ok: false, reason: `banco "${database}" é de desenvolvimento` };
  }
  if (/prod/i.test(database) || /^legispro$/i.test(database)) {
    return { ok: false, reason: `banco "${database}" parece de produção` };
  }
  if (!TEST_DATABASE_NAME.test(database)) {
    return {
      ok: false,
      reason: `banco "${database}" não termina em _test nem _ci`,
    };
  }
  return { ok: true, url, database };
}

/**
 * Ambiente que os testes enxergam, calculado ANTES de qualquer import:
 *   - banco de teste válido → `DATABASE_URL` e `TEST_DATABASE_URL` apontam
 *     para ele (o `@/lib/prisma` dos repositórios usa `DATABASE_URL`);
 *   - caso contrário → os dois ficam bloqueados (`TEST_DATABASE_URL` vazia,
 *     `DATABASE_URL` = BLOCKED). As suítes de integração se pulam, e nenhum
 *     teste alcança o banco de dev, mesmo que o `.env` aponte para ele (o
 *     Prisma não sobrescreve variável já definida).
 */
export function testDatabaseEnv(env: {
  TEST_DATABASE_URL?: string;
  NODE_ENV?: string;
}): { DATABASE_URL: string; TEST_DATABASE_URL: string } {
  const check = checkTestDatabaseUrl(env.TEST_DATABASE_URL, env.NODE_ENV);
  return check.ok
    ? { DATABASE_URL: check.url, TEST_DATABASE_URL: check.url }
    : { DATABASE_URL: BLOCKED_DATABASE_URL, TEST_DATABASE_URL: "" };
}

/**
 * true só se `url` é o banco de teste validado desta execução. Mantém a
 * assinatura antiga: as suítes chamam `isSafeTestDatabase(DATABASE_URL)` ou
 * `isSafeTestDatabase(TEST_DATABASE_URL)`; as duas só valem se forem a
 * `TEST_DATABASE_URL` aprovada pelas regras acima.
 */
export function isSafeTestDatabase(
  url: string | undefined = process.env.DATABASE_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  const approved = process.env.TEST_DATABASE_URL;
  if (!url || !approved || !sameDatabaseTarget(url, approved)) return false;
  return checkTestDatabaseUrl(url, nodeEnv).ok;
}

/** Mesmo destino (usuário, host, porta e banco), ignorando parâmetros de
 * conexão: `src/lib/prisma.ts` acrescenta `application_name=legispro` à
 * DATABASE_URL ao ser importado, sem mudar o banco. */
export function sameDatabaseTarget(a: string, b: string): boolean {
  try {
    const x = new URL(a);
    const y = new URL(b);
    const proto = (p: string) => (p === "postgres:" ? "postgresql:" : p);
    return (
      proto(x.protocol) === proto(y.protocol) &&
      x.username === y.username &&
      x.hostname === y.hostname &&
      (x.port || "5432") === (y.port || "5432") &&
      x.pathname === y.pathname
    );
  } catch {
    return false;
  }
}

/** Confere o banco EFETIVAMENTE conectado contra a URL aprovada. */
export function assertConnectedTestDatabase(
  expected: TestDatabaseCheck & { ok: true },
  connectedDatabase: string,
): void {
  if (connectedDatabase !== expected.database) {
    throw new Error(
      `Banco conectado ("${connectedDatabase}") difere do configurado em TEST_DATABASE_URL ("${expected.database}").`,
    );
  }
  if (!TEST_DATABASE_NAME.test(connectedDatabase)) {
    throw new Error(
      `Banco conectado ("${connectedDatabase}") não é um banco de teste (_test/_ci).`,
    );
  }
}
