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

import { fetchPlanoView } from "./leadforge-client";
import { leadforgePlanoUrl, painelPonteRoute } from "./plano-route";

const ENV = {
  LEADFORGE_BRIDGE_URL: "https://lf.test",
  LEGISPRO_PLATFORM_SECRET: "s".repeat(40),
  LEADFORGE_PLANO_URL: "https://lf.test/conta/plano?produto=erp_juridico",
};

beforeEach(() => {
  requireAdmin.mockReset().mockResolvedValue({ id: 1 });
  requireTenant.mockReset().mockResolvedValue({
    tenant: { tenantSlug: "org-abc123" },
  });
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
});

describe("leadforgePlanoUrl", () => {
  it("aceita só http(s)", () => {
    expect(
      leadforgePlanoUrl({ LEADFORGE_PLANO_URL: "javascript:x" }),
    ).toBeNull();
    expect(leadforgePlanoUrl({})).toBeNull();
    expect(leadforgePlanoUrl({ LEADFORGE_PLANO_URL: " https://a.b/c " })).toBe(
      "https://a.b/c",
    );
  });
});

describe("painelPonteRoute", () => {
  it("não ADMIN: erro de autorização e nenhuma chamada à LeadForge", async () => {
    const { AuthError } = await import("@/lib/auth");
    requireAdmin.mockRejectedValue(new AuthError("negado"));
    const fetcher = vi.fn();
    const res = await painelPonteRoute(fetcher);
    expect(res.status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sem ponte configurada: available false", async () => {
    vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "");
    const fetcher = vi.fn();
    const body = await (await painelPonteRoute(fetcher)).json();
    expect(body.available).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("LeadForge fora do ar: available false, sem erro", async () => {
    const res = await painelPonteRoute(async () => ({
      ok: false,
      status: 503,
      code: "UNREACHABLE",
      error: "x",
    }));
    expect(res.status).toBe(200);
    expect((await res.json()).available).toBe(false);
  });

  it("sucesso: usa o slug do escritório logado e junta os dados", async () => {
    const fetcher = vi.fn(async () => ({
      ok: true as const,
      data: { invoices: [] },
    }));
    const body = await (await painelPonteRoute(fetcher)).json();
    expect(fetcher).toHaveBeenCalledWith(
      expect.objectContaining({ baseUrl: "https://lf.test" }),
      "org-abc123",
    );
    expect(body).toEqual({
      available: true,
      planoUrl: ENV.LEADFORGE_PLANO_URL,
      invoices: [],
    });
  });
});

describe("fetchPlanoView", () => {
  it("chama a rota de plano com o segredo e o slug codificado", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ invoices: [] })),
    );
    await fetchPlanoView(
      { baseUrl: "https://lf.test", secret: "k" },
      "org-abc",
      fetchImpl as unknown as typeof fetch,
    );
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://lf.test/api/platform/legispro/plano?tenantSlug=org-abc",
    );
    expect((init.headers as Record<string, string>)["x-platform-secret"]).toBe(
      "k",
    );
  });
});
