/**
 * Logger estruturado central (OSS-A3), sobre pino@10.3.1. Server-only —
 * nunca importar em componente client ("use client"): pino usa APIs de
 * Node (worker threads via thread-stream) que não existem no browser.
 *
 * Diferente de `src/lib/logger.ts` (utilitário leve de console para o
 * client, usado hoje só por `PerformanceMonitor.tsx` — não mexido aqui,
 * propósito diferente): este módulo é para logging de servidor
 * (API routes, services), com saída JSON estruturada e redaction
 * obrigatória.
 *
 * NÃO substitui automaticamente os `console.log` existentes — adoção é
 * incremental, ponto a ponto (ver OSS_GROUP_A_ADOPTION.md).
 *
 * Redação: dupla camada.
 *   1. `redactSensitive()` (redact.ts) — varre `data` recursivamente por
 *      NOME de campo, em qualquer profundidade. Camada principal.
 *   2. `redact.paths` do próprio pino abaixo — rede de segurança para quem
 *      usar `logger.raw` diretamente (bypassando o wrapper `createLogger`).
 *
 * NUNCA registrar payload completo de documento por padrão — nenhuma
 * redação automática cobre isso com segurança (ver redact.ts). Ao logar
 * algo relacionado a um documento, passe só identificadores (ex.:
 * `{ documentId }`), nunca `{ document }`/`{ content }` inteiro.
 */
import pino from "pino";
import { redactSensitive } from "./redact";

const level =
  process.env.LOG_LEVEL ||
  (process.env.NODE_ENV === "production" ? "info" : "debug");

/** Opções pino exportadas separadas só para o teste conseguir reconstruir uma instância apontando pra um stream em memória (mesma config de redact/timestamp, saída capturável). */
export const pinoOptions: pino.LoggerOptions = {
  level,
  redact: {
    paths: [
      "password",
      "passwordHash",
      "token",
      "authorization",
      "headers.authorization",
      "cookie",
      "headers.cookie",
      "jwt",
      "secret",
      "apiKey",
      "api_key",
      "cpf",
      "cnpj",
      "email",
      "totpSecret",
      "recoveryCode",
      "recoveryCodes",
      // Um nível de aninhamento — cobre o formato mais comum de log
      // (`{ user: { password: ... } }`). Aninhamentos mais profundos
      // dependem da camada 1 (redactSensitive), que é agnóstica de
      // profundidade.
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.cpf",
      "*.cnpj",
      "*.email",
      "*.totpSecret",
    ],
    censor: "[REDACTED]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
};

/** Instância pino crua — use `createLogger()` abaixo para redaction garantida. */
export const rawLogger = pino(pinoOptions);

export interface LogContext {
  requestId?: string;
  tenantId?: string;
  userId?: string | number;
  route?: string;
  operation?: string;
  [key: string]: unknown;
}

export interface StructuredLogger {
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
  debug(message: string, data?: Record<string, unknown>): void;
  /** Cria um logger filho com contexto adicional (ex.: acrescentar `operation` dentro de uma rota que já tem `requestId`/`tenantId`). */
  child(extra: LogContext): StructuredLogger;
  /** Instância pino crua do escopo atual — só para casos que precisam da API nativa (streams, flush). Sem a garantia de redaction do wrapper. */
  readonly raw: pino.Logger;
}

function wrap(
  pinoInstance: pino.Logger,
  context: LogContext,
): StructuredLogger {
  const log = (
    level: "info" | "warn" | "error" | "debug",
    message: string,
    data?: Record<string, unknown>,
  ) => {
    pinoInstance[level](data ? redactSensitive(data) : {}, message);
  };

  return {
    info: (message, data) => log("info", message, data),
    warn: (message, data) => log("warn", message, data),
    error: (message, data) => log("error", message, data),
    debug: (message, data) => log("debug", message, data),
    child: (extra) => createLogger({ ...context, ...extra }),
    raw: pinoInstance,
  };
}

/**
 * Cria um logger estruturado com contexto fixo (campos úteis para
 * diagnóstico: `requestId`, `tenantId`, `userId`, `route`, `operation`).
 * Uso típico numa API route:
 *
 *   const log = createLogger({ requestId, tenantId, route: "/api/x" });
 *   log.info("operação concluída", { operation: "y", duration, status });
 */
export function createLogger(context: LogContext = {}): StructuredLogger {
  return wrap(rawLogger.child(context), context);
}
