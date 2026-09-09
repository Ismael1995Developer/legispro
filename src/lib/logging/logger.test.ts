import { Writable } from "node:stream";
import pino from "pino";
import { describe, expect, it } from "vitest";
import { pinoOptions, type LogContext } from "./logger";
import { isSensitiveKey, redactSensitive } from "./redact";

/** Stream em memória — captura cada linha JSON que o pino escreveria. */
function createCaptureStream() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  return { stream, lines: () => lines.map((l) => JSON.parse(l)) };
}

/** Réplica mínima de `createLogger()`, mas apontando pro stream de teste (mesma config de redact). */
function buildTestLogger(context: LogContext = {}) {
  const { stream, lines } = createCaptureStream();
  const base = pino(pinoOptions, stream);
  const child = base.child(context);
  return {
    lines,
    info: (message: string, data?: Record<string, unknown>) =>
      child.info(data ? redactSensitive(data) : {}, message),
    error: (message: string, data?: Record<string, unknown>) =>
      child.error(data ? redactSensitive(data) : {}, message),
  };
}

describe("redactSensitive — camada principal (qualquer profundidade)", () => {
  it("redige campos sensíveis no nível raiz", () => {
    const result = redactSensitive({
      password: "hunter2",
      username: "ok",
    });
    expect(result).toEqual({ password: "[REDACTED]", username: "ok" });
  });

  it("redige campos sensíveis em qualquer profundidade de aninhamento", () => {
    const result = redactSensitive({
      request: {
        headers: { authorization: "Bearer abc123" },
        body: { user: { cpf: "12345678900", nome: "ok" } },
      },
    });
    expect(result).toEqual({
      request: {
        headers: { authorization: "[REDACTED]" },
        body: { user: { cpf: "[REDACTED]", nome: "ok" } },
      },
    });
  });

  it("redige dentro de arrays", () => {
    const result = redactSensitive({
      users: [{ email: "a@b.com" }, { email: "c@d.com" }],
    });
    expect(result).toEqual({
      users: [{ email: "[REDACTED]" }, { email: "[REDACTED]" }],
    });
  });

  it("preserva Error e Date sem alterar sua estrutura", () => {
    const err = new Error("boom");
    const date = new Date("2026-01-01T00:00:00.000Z");
    const result = redactSensitive({ err, date });
    expect(result.err).toBe(err);
    expect(result.date).toBe(date);
  });

  it("nunca lança em referência circular — devolve [Circular]", () => {
    const obj: Record<string, unknown> = { name: "x" };
    obj.self = obj;
    expect(() => redactSensitive(obj)).not.toThrow();
  });

  it("isSensitiveKey é case-insensitive", () => {
    expect(isSensitiveKey("PASSWORD")).toBe(true);
    expect(isSensitiveKey("Token")).toBe(true);
    expect(isSensitiveKey("username")).toBe(false);
  });

  it("cobre a lista de campos exigida: senha/token/jwt/cookie/secret/apiKey/cpf/cnpj/totpSecret/recoveryCode", () => {
    const input = {
      password: 1,
      token: 1,
      authorization: 1,
      cookie: 1,
      jwt: 1,
      secret: 1,
      apiKey: 1,
      cpf: 1,
      cnpj: 1,
      totpSecret: 1,
      recoveryCode: 1,
    };
    const result = redactSensitive(input) as Record<string, unknown>;
    for (const key of Object.keys(input)) {
      expect(result[key]).toBe("[REDACTED]");
    }
  });
});

describe("createLogger (via pinoOptions) — saída estruturada real", () => {
  it("nunca escreve senha em texto puro na saída, mesmo passada explicitamente", () => {
    const log = buildTestLogger({ tenantId: "t1" });
    log.info("login attempt", { username: "joao", password: "hunter2" });

    const [entry] = log.lines();
    expect(entry.password).toBe("[REDACTED]");
    expect(JSON.stringify(entry)).not.toContain("hunter2");
  });

  it("inclui os campos de contexto úteis para diagnóstico (tenantId/requestId/userId/route/operation)", () => {
    const log = buildTestLogger({
      tenantId: "tenant-abc",
      requestId: "req-123",
      userId: 42,
      route: "/api/x",
      operation: "create",
    });
    log.info("operação concluída", { status: 200, duration: 12 });

    const [entry] = log.lines();
    expect(entry.tenantId).toBe("tenant-abc");
    expect(entry.requestId).toBe("req-123");
    expect(entry.userId).toBe(42);
    expect(entry.route).toBe("/api/x");
    expect(entry.operation).toBe("create");
    expect(entry.status).toBe(200);
    expect(entry.msg).toBe("operação concluída");
  });

  it("erro estruturado — inclui mensagem/stack via serializer padrão do pino, nunca perde o errorCode explícito", () => {
    const log = buildTestLogger({ route: "/api/x" });
    const err = new Error("falha ao processar");
    log.error("operação falhou", { err, errorCode: "PROC_FAILED" });

    const [entry] = log.lines();
    expect(entry.errorCode).toBe("PROC_FAILED");
    expect(entry.err).toBeDefined();
    expect(entry.err.message).toBe("falha ao processar");
    expect(entry.err.stack).toBeDefined();
  });

  it("redige mesmo quando o campo sensível está aninhado dentro de `data`", () => {
    const log = buildTestLogger();
    log.info("cadastro de usuário", {
      input: { email: "usuario@example.com", nome: "Usuário Teste" },
    });

    const [entry] = log.lines();
    expect(entry.input.email).toBe("[REDACTED]");
    expect(entry.input.nome).toBe("Usuário Teste");
  });
});
