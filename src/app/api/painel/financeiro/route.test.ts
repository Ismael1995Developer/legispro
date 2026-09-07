import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 — antes desta correção, GET/POST usavam `requireStaff()` (só
 * checava "é da equipe interna", nunca consultava o RBAC granular). Estes
 * testes provam que a rota agora exige `finance:VIEW`/`finance:CREATE` de
 * verdade: sem sessão → 401, sem a permissão → 403, com a permissão → passa.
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

const repoMock = vi.hoisted(() => ({
  listEntries: vi.fn(),
  createEntries: vi.fn(),
}));
vi.mock("@/lib/financeiro/finance-repository", () => repoMock);

const { GET, POST } = await import("./route");

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/financeiro");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/financeiro", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/financeiro — RBAC (BUG-003)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(authMock.requirePermission).toHaveBeenCalledWith("finance", "VIEW");
    expect(repoMock.listEntries).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem finance:VIEW", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Acesso negado: sem permissão para finance:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listEntries).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede finance:VIEW", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.listEntries.mockResolvedValue({ entries: [], total: 0 });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listEntries).toHaveBeenCalledTimes(1);
  });

  it("POST 403 quando falta finance:CREATE — não chega a criar lançamento", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para finance:create",
        403,
      ),
    );
    const res = await POST(
      makePostRequest({ type: "receita", description: "x", amount: 100 }),
    );
    expect(res.status).toBe(403);
    expect(repoMock.createEntries).not.toHaveBeenCalled();
  });
});
