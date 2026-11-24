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

import { GET, POST } from "./route";

beforeEach(() => {
  requireAdmin.mockReset().mockResolvedValue({ id: 1 });
  requireTenant
    .mockReset()
    .mockResolvedValue({ tenant: { tenantSlug: "org-abc" } });
  vi.unstubAllEnvs();
  vi.stubEnv("LEADFORGE_BRIDGE_URL", "https://lf.test");
  vi.stubEnv("LEGISPRO_PLATFORM_SECRET", "s".repeat(40));
});

describe("/api/painel/onboarding", () => {
  it("GET usa o slug do escritório da sessão, nunca um vindo do cliente", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            steps: [],
            done: 0,
            total: 0,
            complete: false,
            snoozedUntil: null,
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await GET();
    expect(res.status).toBe(200);
    const url = String((fetchMock.mock.calls as unknown[][])[0]![0]);
    expect(url).toBe(
      "https://lf.test/api/platform/legispro/onboarding?tenantSlug=org-abc",
    );
  });

  it("POST envia o adiamento como POST à LeadForge", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ snoozedUntil: null }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await POST();
    const init = (fetchMock.mock.calls as unknown[][])[0]![1] as RequestInit;
    expect(init.method).toBe("POST");
  });

  it("LeadForge fora do ar: available false, sem quebrar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("rede");
      }),
    );
    const body = await (await GET()).json();
    expect(body.available).toBe(false);
  });

  it("não ADMIN não chega à LeadForge", async () => {
    const { AuthError } = await import("@/lib/auth");
    requireAdmin.mockRejectedValue(new AuthError("negado"));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET()).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
