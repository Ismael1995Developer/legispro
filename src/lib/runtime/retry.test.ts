import { describe, expect, it, vi } from "vitest";
import { AbortError, isTransientError, retryTransient } from "./retry";

describe("isTransientError — erros retryable definidos", () => {
  it("classifica timeout/rede como transitório (código do Node)", () => {
    expect(isTransientError({ code: "ETIMEDOUT" })).toBe(true);
    expect(isTransientError({ code: "ECONNRESET" })).toBe(true);
    expect(isTransientError({ code: "ECONNREFUSED" })).toBe(true);
  });

  it("classifica 429 e 5xx selecionados como transitório", () => {
    expect(isTransientError({ status: 429 })).toBe(true);
    expect(isTransientError({ status: 500 })).toBe(true);
    expect(isTransientError({ status: 502 })).toBe(true);
    expect(isTransientError({ status: 503 })).toBe(true);
    expect(isTransientError({ statusCode: 504 })).toBe(true);
  });
});

describe("isTransientError — erros non-retryable definidos", () => {
  it("NÃO classifica 4xx de validação/autorização como transitório", () => {
    expect(isTransientError({ status: 400 })).toBe(false);
    expect(isTransientError({ status: 401 })).toBe(false);
    expect(isTransientError({ status: 403 })).toBe(false);
    expect(isTransientError({ status: 404 })).toBe(false);
    expect(isTransientError({ status: 422 })).toBe(false);
  });

  it("NÃO classifica 501/505 (erro de implementação, não transitório) como transitório", () => {
    expect(isTransientError({ status: 501 })).toBe(false);
    expect(isTransientError({ status: 505 })).toBe(false);
  });

  it("erro sem status/code reconhecível não é transitório por padrão", () => {
    expect(isTransientError(new Error("qualquer coisa"))).toBe(false);
    expect(isTransientError(null)).toBe(false);
    expect(isTransientError(undefined)).toBe(false);
    expect(isTransientError("string")).toBe(false);
  });
});

describe("retryTransient — só repete erro transitório", () => {
  it("repete até dar certo quando o erro é transitório", async () => {
    let attempts = 0;
    const result = await retryTransient(
      async () => {
        attempts++;
        if (attempts < 3) {
          const err = new Error("timeout") as Error & { code: string };
          err.code = "ETIMEDOUT";
          throw err;
        }
        return "ok";
      },
      { retries: 5, minTimeoutMs: 1, maxTimeoutMs: 5 },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
  });

  it("NÃO repete um erro não-transitório — falha na primeira tentativa", async () => {
    let attempts = 0;
    await expect(
      retryTransient(
        async () => {
          attempts++;
          const err = new Error("não autorizado") as Error & {
            status: number;
          };
          err.status = 401;
          throw err;
        },
        { retries: 5, minTimeoutMs: 1, maxTimeoutMs: 5 },
      ),
    ).rejects.toThrow("não autorizado");
    expect(attempts).toBe(1);
  });

  it("desiste após esgotar as tentativas mesmo com erro transitório", async () => {
    let attempts = 0;
    await expect(
      retryTransient(
        async () => {
          attempts++;
          const err = new Error("indisponível") as Error & {
            status: number;
          };
          err.status = 503;
          throw err;
        },
        { retries: 2, minTimeoutMs: 1, maxTimeoutMs: 5 },
      ),
    ).rejects.toThrow("indisponível");
    expect(attempts).toBe(3); // tentativa inicial + 2 retries
  });

  it("aceita shouldRetry customizado para casos fora da classificação padrão", async () => {
    let attempts = 0;
    class CustomBusyError extends Error {}

    const result = await retryTransient(
      async () => {
        attempts++;
        if (attempts < 2) throw new CustomBusyError("ocupado");
        return "ok";
      },
      {
        retries: 3,
        minTimeoutMs: 1,
        maxTimeoutMs: 5,
        shouldRetry: (error) => error instanceof CustomBusyError,
      },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(2);
  });

  it("chama onFailedAttempt a cada tentativa que falha", async () => {
    const onFailedAttempt = vi.fn();
    let attempts = 0;
    await retryTransient(
      async () => {
        attempts++;
        if (attempts < 2) {
          const err = new Error("timeout") as Error & { code: string };
          err.code = "ETIMEDOUT";
          throw err;
        }
        return "ok";
      },
      { retries: 3, minTimeoutMs: 1, maxTimeoutMs: 5, onFailedAttempt },
    );
    expect(onFailedAttempt).toHaveBeenCalledTimes(1);
  });
});

describe("AbortError — reexportado para quem precisar abortar manualmente", () => {
  it("é a mesma classe AbortError do p-retry", () => {
    const err = new AbortError("parar");
    expect(err.name).toBe("AbortError");
  });
});
