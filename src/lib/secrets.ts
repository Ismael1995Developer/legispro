/**
 * Leitor genérico de segredo por arquivo (Fase 1.3B/SECURITY-2) — preferido
 * sobre uma env var direta, já que o valor de uma env var (ao contrário de
 * um arquivo) fica visível em `docker inspect`/`ps`/histórico de shell.
 * Usado por `getJwtSecret()` (`jwt-secret.ts`) e `readMasterPassword()`
 * (`platform/bootstrap-master.ts`) — mesma regra nos dois:
 *
 *  - `fileVar` definida: lê o arquivo. Ilegível → HARD FAIL (nunca cai
 *    silenciosamente para `valueVar`, o que mascararia um erro de
 *    configuração real).
 *  - `fileVar` ausente: usa `valueVar` (fallback direto, compatibilidade
 *    com dev/testes onde não há arquivo de segredo nenhum).
 *  - Nenhuma das duas: `undefined` (o chamador decide a mensagem de erro
 *    específica do seu contexto).
 *
 * Nunca loga o valor lido, em nenhum caminho.
 */
import { readFileSync } from "node:fs";

export function readSecretFromFileOrEnv(options: {
  fileVar: string;
  valueVar: string;
  env?: Record<string, string | undefined>;
}): string | undefined {
  const env = options.env ?? process.env;
  const file = env[options.fileVar];
  if (file) {
    try {
      return readFileSync(file, "utf8").trim();
    } catch (error) {
      throw new Error(
        `Não foi possível ler ${options.fileVar} (${file}): ${
          (error as Error).message
        }`,
      );
    }
  }
  return env[options.valueVar];
}
