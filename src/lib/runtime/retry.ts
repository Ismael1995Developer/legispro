/**
 * Política de retry segura (OSS-A6), sobre p-retry@7.1.1. Retry SOMENTE
 * para erros TRANSITÓRIOS — timeout, HTTP 429, HTTP 5xx específicos, falha
 * de rede temporária. Backoff exponencial + limite de tentativas.
 *
 * NUNCA usar retry automático para operações não-idempotentes:
 *   - POST financeiro
 *   - DELETE
 *   - alteração jurídica crítica
 *   - assinatura de documento/contrato
 *   - pagamento
 *   - criação que pode duplicar (ex.: criar um registro sem chave natural)
 *   - qualquer ação destrutiva
 * Repetir automaticamente uma dessas pode executar a operação mais de uma
 * vez — o problema não é o p-retry, é a natureza da operação. `retryTransient`
 * não impede alguém de usar mal, mas os helpers de classificação abaixo
 * deixam explícito o que É seguro repetir, para o chamador decidir com
 * essa lista em mente.
 */
import pRetry, { AbortError, type Options as PRetryOptions } from "p-retry";

export { AbortError };

/** Códigos HTTP considerados transitórios — seguros para retry. 429 (rate limit) e 5xx que tipicamente são temporários (nunca 501/505, que são erros de implementação, não transitórios). */
const RETRYABLE_HTTP_STATUS = new Set([429, 500, 502, 503, 504]);

export interface HttpLikeError {
  status?: number;
  statusCode?: number;
  code?: string;
}

/** Códigos de erro de rede do Node considerados transitórios. */
const RETRYABLE_NETWORK_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EAI_AGAIN",
  "ENOTFOUND",
]);

/**
 * Classifica um erro como transitório (retryable) ou não, pelas
 * convenções mais comuns do projeto (status HTTP de resposta, ou código de
 * erro de rede do Node). Quem tem um caso mais específico deve classificar
 * na mão e usar `AbortError` para forçar parada imediata (ver `retryTransient`).
 */
export function isTransientError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as HttpLikeError;
  const status = err.status ?? err.statusCode;
  if (typeof status === "number" && RETRYABLE_HTTP_STATUS.has(status)) {
    return true;
  }
  if (typeof err.code === "string" && RETRYABLE_NETWORK_CODES.has(err.code)) {
    return true;
  }
  return false;
}

export interface RetryTransientOptions {
  retries?: number;
  minTimeoutMs?: number;
  maxTimeoutMs?: number;
  onFailedAttempt?: PRetryOptions["onFailedAttempt"];
}

/**
 * Executa `fn` com retry + backoff exponencial, MAS só continua tentando
 * se o erro for classificado como transitório por `isTransientError`. Um
 * erro não-transitório aborta na primeira tentativa (não é engolido nem
 * re-tentado) — a decisão de "isso é seguro repetir?" nunca é do p-retry,
 * é de `isTransientError` (ou do `shouldRetry` customizado, se fornecido).
 */
export async function retryTransient<T>(
  fn: (attempt: number) => Promise<T>,
  options: RetryTransientOptions & {
    /** Override da classificação padrão — para operações com regras próprias de "isso é transitório". */
    shouldRetry?: (error: unknown) => boolean;
  } = {},
): Promise<T> {
  const shouldRetry = options.shouldRetry ?? isTransientError;

  return pRetry(
    async (attempt) => {
      try {
        return await fn(attempt);
      } catch (error) {
        if (!shouldRetry(error)) {
          // Erro não-transitório — para imediatamente, nunca tenta de novo.
          throw new AbortError(
            error instanceof Error ? error : new Error(String(error)),
          );
        }
        throw error;
      }
    },
    {
      retries: options.retries ?? 3,
      minTimeout: options.minTimeoutMs ?? 200,
      maxTimeout: options.maxTimeoutMs ?? 5_000,
      onFailedAttempt: options.onFailedAttempt,
    },
  );
}
