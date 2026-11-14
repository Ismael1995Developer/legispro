import { assertLocalDevDatabaseUrl } from "../../../prisma/local-dev-guard";

/** Hosts locais aceitos (mesmos de `prisma/local-dev-guard.ts`). */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "host.docker.internal"]);

/**
 * Feature-031.6 — o banco em que é SEGURO rodar teste de integração e script
 * que escreve (seed de teste, backfill). Antes a trava era
 * `/legispro|paralelo/i.test(DATABASE_URL)`: a URL de PRODUÇÃO (usuário, banco
 * e host se chamam `legispro`), aberta numa sessão com túnel SSH, passava, e os
 * testes gravavam e apagavam dados reais.
 *
 * Aceita só: NODE_ENV diferente de production, host LOCAL e banco `*_dev`,
 * `*_test` (regra do `assertLocalDevDatabaseUrl`) ou o banco paralelo
 * (`...paralelo...`). Sem "força" por variável de ambiente, de propósito.
 */
export function isSafeTestDatabase(
  url: string = process.env.DATABASE_URL ?? "",
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  if (nodeEnv === "production") return false;
  try {
    assertLocalDevDatabaseUrl({ NODE_ENV: nodeEnv, DATABASE_URL: url });
    return true;
  } catch {
    // não é *_dev/*_test: ainda pode ser o banco paralelo (abaixo)
  }
  try {
    const parsed = new URL(url);
    const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
    return (
      (parsed.protocol === "postgresql:" || parsed.protocol === "postgres:") &&
      LOCAL_HOSTS.has(parsed.hostname) &&
      /paralelo/i.test(database)
    );
  } catch {
    return false;
  }
}
