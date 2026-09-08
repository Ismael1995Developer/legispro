import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `agenda` (visão consolidada de prazos+audiências)
 * usava `requireAuth()`. Prova que agora exige `agenda:VIEW` de verdade.
 *
 * Fase 1.2E (MT-4) — achado de CI: mockava `@/lib/auth`'s `requirePermission`,
 * mas a rota usa `requireTenantPermission` de `@/lib/tenant/context` desde o
 * MT-3 — só "passava" localmente porque `.env` apontava pro banco paralelo
 * real. Corrigido para o padrão de `processos/[id]/route.test.ts`.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

class FakeAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

const repoMock = vi.hoisted(() => ({ getAgenda: vi.fn() }));
vi.mock("@/lib/agenda/repository", () => repoMock);

const googleMock = vi.hoisted(() => ({ getGoogleStatus: vi.fn() }));
vi.mock("@/lib/integracoes/google", () => googleMock);

const { GET } = await import("./route");

const TENANT = {
  tenantId: "t1",
  tenantSlug: "t1",
  tenantName: "Tenant 1",
  membershipId: "m1",
  membershipRole: "owner",
};

function ctx(userId: number, scope: string) {
  return { user: { id: userId }, scope, tenant: TENANT };
}

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/agenda");
}

describe("GET /api/painel/agenda — RBAC (BUG-003)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "agenda",
      "VIEW",
    );
    expect(repoMock.getAgenda).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem agenda:VIEW", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      new FakeAuthError("Acesso negado: sem permissão para agenda:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.getAgenda).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede agenda:VIEW", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(1, "ALL"));
    repoMock.getAgenda.mockResolvedValue([]);
    googleMock.getGoogleStatus.mockResolvedValue({ connected: false });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.getAgenda).toHaveBeenCalledTimes(1);
    expect(repoMock.getAgenda).toHaveBeenCalledWith("t1", undefined);
  });
});
