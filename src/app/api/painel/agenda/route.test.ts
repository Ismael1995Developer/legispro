import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `agenda` (visão consolidada de prazos+audiências)
 * usava `requireAuth()`. Prova que agora exige `agenda:VIEW` de verdade.
 */

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return { requirePermission: vi.fn(), AuthError: FakeAuthError };
});
vi.mock("@/lib/auth", () => authMock);
const { AuthError: FakeAuthError } = authMock;

const repoMock = vi.hoisted(() => ({ getAgenda: vi.fn() }));
vi.mock("@/lib/agenda/repository", () => repoMock);

const googleMock = vi.hoisted(() => ({ getGoogleStatus: vi.fn() }));
vi.mock("@/lib/integracoes/google", () => googleMock);

const { GET } = await import("./route");

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/agenda");
}

describe("GET /api/painel/agenda — RBAC (BUG-003)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(authMock.requirePermission).toHaveBeenCalledWith("agenda", "VIEW");
    expect(repoMock.getAgenda).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem agenda:VIEW", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Acesso negado: sem permissão para agenda:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.getAgenda).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede agenda:VIEW", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.getAgenda.mockResolvedValue([]);
    googleMock.getGoogleStatus.mockResolvedValue({ connected: false });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.getAgenda).toHaveBeenCalledTimes(1);
  });
});
