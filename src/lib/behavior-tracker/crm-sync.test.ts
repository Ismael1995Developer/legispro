import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Feature-051 — o sync com o CRM envia o token do Turnstile só nas origens que
 * gravam dado pessoal (form/assistant/newsletter); o sync passivo nunca chama
 * o helper. Storage, id e helper do Turnstile são substituídos; `fetch` e
 * `window` são falsos. Token fictício.
 */

const getTurnstileToken = vi.hoisted(() => vi.fn());
vi.mock("@/lib/security/turnstile-client", () => ({ getTurnstileToken }));
vi.mock("./storage-manager", () => ({
  loadBehaviorData: () => ({
    firstVisit: 1,
    lastVisit: 2,
    visits: [{ page: "/" }],
    interactions: {},
    providedData: { consent: true },
  }),
}));
vi.mock("./uuid-manager", () => ({
  getOrCreateUserId: () => "codigo-de-teste",
}));
vi.mock("./client-bot-guard", () => ({
  shouldIgnoreTrackingSession: () => false,
}));
vi.mock("@/hooks/useCookieConsent", () => ({
  COOKIE_CONSENT_STORAGE_KEY: "k",
}));

const { flushCrmSync, hasPersonalData } = await import("./crm-sync");

const fetchMock = vi.fn();

function sentBody(call = 0): Record<string, unknown> {
  return JSON.parse(fetchMock.mock.calls[call][1].body as string);
}

beforeEach(() => {
  getTurnstileToken.mockReset();
  fetchMock.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
  vi.stubGlobal("document", { cookie: "" });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("flushCrmSync — token do Turnstile", () => {
  it.each(["form", "assistant", "newsletter"] as const)(
    "source %s: envia turnstileToken quando o helper devolve um token",
    async (source) => {
      getTurnstileToken.mockResolvedValue("token-de-teste");
      await flushCrmSync({ source });
      expect(getTurnstileToken).toHaveBeenCalledTimes(1);
      expect(sentBody()).toMatchObject({
        source,
        turnstileToken: "token-de-teste",
      });
    },
  );

  it("sem token do helper: o POST sai mesmo assim, sem turnstileToken", async () => {
    getTurnstileToken.mockResolvedValue(undefined);
    await flushCrmSync({ source: "form" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentBody()).toMatchObject({ source: "form" });
    expect(sentBody()).not.toHaveProperty("turnstileToken");
  });

  it("passive e sem extras: não chama o helper nem envia token", async () => {
    await flushCrmSync({ source: "passive" });
    await flushCrmSync();
    expect(getTurnstileToken).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentBody(0)).toMatchObject({ source: "passive" });
    expect(sentBody(1)).toMatchObject({ source: "passive" });
    expect(sentBody(1)).not.toHaveProperty("turnstileToken");
  });
});

describe("hasPersonalData", () => {
  it("true com nome, e-mail, telefone ou resposta de consentimento", () => {
    expect(hasPersonalData({ name: "Ana" })).toBe(true);
    expect(hasPersonalData({ email: "a@b.co" })).toBe(true);
    expect(hasPersonalData({ phone: "5199" })).toBe(true);
    expect(hasPersonalData({ consent: false })).toBe(true);
  });

  it("false sem nada preenchido", () => {
    expect(hasPersonalData({})).toBe(false);
    expect(hasPersonalData({ name: "  ", email: "" })).toBe(false);
  });
});
