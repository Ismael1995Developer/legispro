import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Feature-051 — POST /api/crm/track: com secret no servidor, as origens que
 * gravam dado pessoal (form/assistant/newsletter) sem token válido recebem
 * 403 TURNSTILE_FAILED e nada é gravado; "passive" não exige token.
 * O Cloudflare (siteverify) e o banco são substituídos.
 */

const ingestLead = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ temperature: "cold", score: 1 }),
);
const withdrawMarketingConsent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/crm/lead-repository", () => ({
  ingestLead,
  withdrawMarketingConsent,
}));

vi.mock("@/lib/crm/bot-guard", () => ({
  assessTrackRequest: vi.fn(() => ({
    hardInvalid: false,
    isBot: false,
    botScore: 0,
  })),
}));

vi.mock("@/lib/tenant/public-resolution", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/tenant/public-resolution")
  >("@/lib/tenant/public-resolution");
  return {
    ...actual,
    resolvePublicTenant: vi
      .fn()
      .mockResolvedValue({ tenantId: "t1", tenantSlug: "t1", readOnly: false }),
  };
});

const { POST } = await import("./route");
const { resolvePublicTenant } = await import("@/lib/tenant/public-resolution");

// IP diferente por pedido: a rota tem rate limit em memória (40/min por IP).
let ipCounter = 0;
function makeRequest(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/crm/track", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `198.51.100.${++ipCounter}`,
    },
    body: JSON.stringify({
      trackingCode: "codigo-de-teste",
      snapshot: {
        firstVisit: 1,
        lastVisit: 1,
        visits: [],
        interactions: {},
        providedData: { consent: false },
      },
      ...body,
    }),
  });
}

const fetchMock = vi.fn();

beforeEach(() => {
  ingestLead.mockClear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/crm/track — escritório em somente leitura (A5.6)", () => {
  beforeEach(() => {
    delete process.env.TURNSTILE_SECRET_KEY;
    withdrawMarketingConsent.mockClear();
    vi.mocked(resolvePublicTenant).mockResolvedValueOnce({
      tenantId: "t1",
      tenantSlug: "t1",
      readOnly: true,
    });
  });

  it("navegação: responde bem e não grava contato", async () => {
    const res = await POST(makeRequest({ source: "passive" }));
    expect(res.status).toBe(200);
    expect(ingestLead).not.toHaveBeenCalled();
    expect(withdrawMarketingConsent).not.toHaveBeenCalled();
  });

  it("formulário: 403 com mensagem ao visitante, sem falar de plano", async () => {
    const res = await POST(makeRequest({ source: "form" }));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.message).toMatch(/entre em contato diretamente/i);
    expect(body.message).not.toMatch(/plano|pagamento|assinatura/i);
    expect(ingestLead).not.toHaveBeenCalled();
  });

  it("retirar o consentimento de marketing continua valendo", async () => {
    await POST(makeRequest({ source: "passive", marketingConsent: false }));
    expect(withdrawMarketingConsent).toHaveBeenCalledWith(
      "t1",
      "codigo-de-teste",
    );
    expect(ingestLead).not.toHaveBeenCalled();
  });
});

describe("POST /api/crm/track — Turnstile", () => {
  describe.each(["form", "assistant", "newsletter"])("source %s", (source) => {
    it("com secret e sem token: 403 TURNSTILE_FAILED e nada gravado", async () => {
      vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
      const res = await POST(makeRequest({ source }));
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({
        ok: false,
        error: "TURNSTILE_FAILED",
      });
      expect(ingestLead).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("com secret e token recusado: 403 TURNSTILE_FAILED", async () => {
      vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
      fetchMock.mockResolvedValue({ json: async () => ({ success: false }) });
      const res = await POST(
        makeRequest({ source, turnstileToken: "token-invalido" }),
      );
      expect(res.status).toBe(403);
      expect(ingestLead).not.toHaveBeenCalled();
    });

    it("com secret e token aceito: grava", async () => {
      vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
      fetchMock.mockResolvedValue({ json: async () => ({ success: true }) });
      const res = await POST(
        makeRequest({ source, turnstileToken: "token-de-teste" }),
      );
      expect(res.status).toBe(200);
      expect(ingestLead).toHaveBeenCalledTimes(1);
    });

    it("sem secret (fallback not_configured): não bloqueia", async () => {
      vi.stubEnv("TURNSTILE_SECRET_KEY", "");
      const res = await POST(makeRequest({ source }));
      expect(res.status).toBe(200);
      expect(ingestLead).toHaveBeenCalledTimes(1);
    });
  });

  it("passive não exige token, mesmo com secret", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
    const res = await POST(makeRequest({ source: "passive" }));
    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(ingestLead).toHaveBeenCalledTimes(1);
  });

  it("sem source (padrão passivo) não exige token", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "segredo-de-teste");
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(200);
  });
});
