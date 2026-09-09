/**
 * Redação profunda por NOME de campo, em qualquer nível de aninhamento —
 * mecanismo principal de proteção contra vazamento de segredo/PII em log
 * (OSS-A3). O `redact.paths` nativo do pino (usado em `logger.ts` como
 * segunda camada) só casa caminhos conhecidos de antemão; esta função varre
 * o objeto inteiro e redige por nome de chave, então cobre formatos novos
 * sem precisar listar cada caminho possível.
 *
 * Fora do escopo automático: conteúdo de documento jurídico. Chave genérica
 * demais ("content"/"body"/"texto") para redigir com segurança sem also
 * apagar dados de diagnóstico legítimos — a defesa aqui é de DISCIPLINA:
 * nunca construir um log com o payload de um documento inteiro (ver
 * `logger.ts`), não redação automática.
 */

const SENSITIVE_KEYS = new Set([
  "password",
  "senha",
  "passwordhash",
  "token",
  "accesstoken",
  "refreshtoken",
  "authorization",
  "cookie",
  "jwt",
  "secret",
  "apikey",
  "api_key",
  "cpf",
  "cnpj",
  "email",
  // Segredo TOTP (OSS-A7) e códigos de recuperação — nunca em log, nem
  // durante o desenvolvimento da fundação de 2FA.
  "totpsecret",
  "recoverycode",
  "recoverycodes",
]);

export const REDACTED = "[REDACTED]";

/** `true` se a chave (comparação case-insensitive) é considerada sensível. */
export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key.toLowerCase());
}

/**
 * Percorre `value` recursivamente e substitui por `[REDACTED]` qualquer
 * campo cuja chave bata com a lista de sensíveis — em qualquer profundidade,
 * dentro de objetos e arrays. Nunca lança exceção; `Error`/`Date`/valores
 * primitivos passam sem alteração estrutural. Detecta referência circular
 * (`[Circular]`) para nunca travar em objetos com ciclo.
 */
export function redactSensitive<T>(
  value: T,
  seen: WeakSet<object> = new WeakSet(),
): T {
  if (value === null || value === undefined) return value;

  if (value instanceof Error) {
    // Preserva a forma que o serializer padrão do pino espera
    // (message/stack/name) — nenhum desses três é considerado sensível.
    return value;
  }

  if (value instanceof Date) return value;

  if (typeof value !== "object") return value;

  if (seen.has(value as object)) {
    return "[Circular]" as unknown as T;
  }
  seen.add(value as object);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, seen)) as unknown as T;
  }

  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    result[key] = isSensitiveKey(key) ? REDACTED : redactSensitive(val, seen);
  }
  return result as T;
}
