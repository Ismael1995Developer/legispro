/**
 * Feature-046.5 — tempo-limite nas chamadas externas do servidor. `fetch` é
 * substituído: nada sai da máquina. Cada chamada leva um `signal`, e o tempo
 * esgotado cai no caminho de erro que já existia (sem travar a tela).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAddressByCep } from "./cep";
import { verifyTurnstile } from "./security/turnstile";

const timeoutError = () =>
  Object.assign(new Error("The operation was aborted due to timeout"), {
    name: "TimeoutError",
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("tempo-limite (Feature-046.5)", () => {
  it("CEP: leva signal e, com o ViaCEP mudo, devolve null", async () => {
    const fetchMock = vi.fn().mockRejectedValue(timeoutError());
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchAddressByCep("95010-000")).toBeNull();
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("Turnstile: leva signal e, sem resposta, a verificação falha (nega)", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
    const fetchMock = vi.fn().mockRejectedValue(timeoutError());
    vi.stubGlobal("fetch", fetchMock);
    const r = await verifyTurnstile("token-de-teste", "127.0.0.1");
    expect(r).toMatchObject({
      success: false,
      reason: "verify_request_failed",
    });
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });
});
