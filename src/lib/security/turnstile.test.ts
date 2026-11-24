import { afterEach, describe, expect, it, vi } from "vitest";
import { requiresTurnstile, verifyTurnstile } from "./turnstile";

/**
 * Feature-051 — contrato do servidor: sem secret não bloqueia (fallback);
 * com secret, token ausente ou inválido falha. `fetch` é substituído: nada
 * sai da máquina e nenhuma chave real aparece aqui.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("requiresTurnstile", () => {
  it("exige só nas origens que gravam dado pessoal", () => {
    expect(requiresTurnstile("form")).toBe(true);
    expect(requiresTurnstile("assistant")).toBe(true);
    expect(requiresTurnstile("newsletter")).toBe(true);
    expect(requiresTurnstile("passive")).toBe(false);
    expect(requiresTurnstile(undefined)).toBe(false);
  });
});

describe("verifyTurnstile", () => {
  it("sem secret: aprova com not_configured e não chama o Cloudflare", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifyTurnstile(undefined)).toEqual({
      success: true,
      notConfigured: true,
      reason: "not_configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("secret só com espaços conta como ausente", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "   ");
    expect(await verifyTurnstile("token-de-teste")).toMatchObject({
      success: true,
      notConfigured: true,
    });
  });

  it("com secret e sem token: falha sem consultar o Cloudflare", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifyTurnstile(undefined)).toEqual({
      success: false,
      reason: "missing_token",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("com secret e token recusado pelo Cloudflare: falha", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({
          success: false,
          "error-codes": ["invalid-input-response"],
        }),
      }),
    );
    expect(await verifyTurnstile("token-invalido")).toEqual({
      success: false,
      reason: "invalid-input-response",
    });
  });

  it("com secret e token aceito: aprova", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ json: async () => ({ success: true }) }),
    );
    expect(await verifyTurnstile("token-de-teste", "203.0.113.9")).toEqual({
      success: true,
      reason: undefined,
    });
  });
});
