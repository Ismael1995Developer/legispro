import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdmin = vi.fn();
const requireTenant = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireAdmin: () => requireAdmin(),
  AuthError: class AuthError extends Error {
    status = 403;
  },
}));
vi.mock("@/lib/tenant/context", () => ({
  requireTenant: () => requireTenant(),
}));

import {
  fetchNotifications,
  fetchSurvey,
  postNotificationAction,
  postSurveyAnswer,
} from "./leadforge-client";
import { notificacoesRoute } from "./notificacoes-route";

const ENV = {
  LEADFORGE_BRIDGE_URL: "https://lf.test",
  LEGISPRO_PLATFORM_SECRET: "s".repeat(40),
};

beforeEach(() => {
  requireAdmin.mockReset().mockResolvedValue({ id: 42 });
  requireTenant.mockReset().mockResolvedValue({
    tenant: { tenantSlug: "org-abc123" },
  });
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
});

describe("notificacoesRoute", () => {
  it("o sujeito vem da SESSÃO (lp:<id>) e o slug do escritório logado", async () => {
    const run = vi.fn(async () => ({
      ok: true as const,
      data: { unread: 3 },
    }));
    const body = await (await notificacoesRoute(run)).json();
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({ baseUrl: "https://lf.test" }),
      "org-abc123",
      "lp:42",
    );
    expect(body).toMatchObject({ available: true, unread: 3 });
  });

  it("não administrador: 403 e nenhuma chamada à LeadForge", async () => {
    const { AuthError } = await import("@/lib/auth");
    requireAdmin.mockRejectedValue(new AuthError("negado"));
    const run = vi.fn();
    const res = await notificacoesRoute(run);
    expect(res.status).toBe(403);
    expect(run).not.toHaveBeenCalled();
  });

  it("LeadForge fora do ar: available false, sem erro", async () => {
    const res = await notificacoesRoute(async () => ({
      ok: false,
      status: 503,
      code: "UNREACHABLE",
      error: "x",
    }));
    expect(res.status).toBe(200);
    expect((await res.json()).available).toBe(false);
  });
});

describe("cliente da ponte de notificações", () => {
  const config = { baseUrl: "https://lf.test", secret: "k" };

  it("GET leva slug, sujeito e filtros, com o segredo", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ items: [] })),
    );
    await fetchNotifications(
      config,
      "org-abc",
      "lp:7",
      { modo: "lista", categoria: "SUPPORT" },
      fetchImpl as unknown as typeof fetch,
    );
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const u = new URL(url);
    expect(u.pathname).toBe("/api/platform/legispro/notificacoes");
    expect(u.searchParams.get("tenantSlug")).toBe("org-abc");
    expect(u.searchParams.get("sujeito")).toBe("lp:7");
    expect(u.searchParams.get("categoria")).toBe("SUPPORT");
    expect((init.headers as Record<string, string>)["x-platform-secret"]).toBe(
      "k",
    );
  });

  it("POST leva a ação e o sujeito no corpo", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ ok: true })),
    );
    await postNotificationAction(
      config,
      "org-abc",
      "lp:7",
      { acao: "arquivar", id: "n1" },
      fetchImpl as unknown as typeof fetch,
    );
    const [, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(init.body as string)).toEqual({
      acao: "arquivar",
      id: "n1",
      sujeito: "lp:7",
    });
  });
});

describe("pesquisa de satisfação (Feature-054.1)", () => {
  const config = { baseUrl: "https://lf.test", secret: "k" };

  it("GET pede a pesquisa devida da pessoa, pelo slug", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ survey: null })),
    );
    await fetchSurvey(
      config,
      "org-abc",
      "lp:7",
      fetchImpl as unknown as typeof fetch,
    );
    const [url] = fetchImpl.mock.calls[0] as unknown as [string];
    const u = new URL(url);
    expect(u.pathname).toBe("/api/platform/legispro/pesquisa");
    expect(u.searchParams.get("sujeito")).toBe("lp:7");
    expect(u.searchParams.get("tenantSlug")).toBe("org-abc");
  });

  it("POST leva a nota e o sujeito da sessão, nunca outro", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ created: true })),
    );
    await postSurveyAnswer(
      config,
      "org-abc",
      "lp:7",
      { surveyId: "s1", periodKey: "2026-Q4", score: 9 },
      fetchImpl as unknown as typeof fetch,
    );
    const [, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(init.body as string)).toEqual({
      surveyId: "s1",
      periodKey: "2026-Q4",
      score: 9,
      sujeito: "lp:7",
    });
  });
});
