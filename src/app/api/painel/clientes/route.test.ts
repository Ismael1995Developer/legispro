import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 — antes desta correção, GET/POST usavam `requireAuth()` (só
 * checava "está logado", sem nenhuma checagem de permissão — o caso mais
 * grave citado na auditoria: qualquer conta autenticada acessava/criava
 * clientes, mesmo sem clients:VIEW/CREATE). Prova que agora exige RBAC.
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
  listClients: vi.fn(),
  createClient: vi.fn(),
}));
vi.mock("@/lib/clientes/client-repository", () => repoMock);

const { GET, POST } = await import("./route");

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/clientes");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/clientes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/clientes — RBAC (BUG-003)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(authMock.requirePermission).toHaveBeenCalledWith("clients", "VIEW");
    expect(repoMock.listClients).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem clients:VIEW — caso real da auditoria (BUG-003)", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Acesso negado: sem permissão para clients:view", 403),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listClients).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede clients:VIEW", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.listClients.mockResolvedValue({ clients: [], total: 0 });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listClients).toHaveBeenCalledTimes(1);
  });

  it("POST 403 quando falta clients:CREATE", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para clients:create",
        403,
      ),
    );
    const res = await POST(makePostRequest({ name: "Fulano", type: "PF" }));
    expect(res.status).toBe(403);
    expect(repoMock.createClient).not.toHaveBeenCalled();
  });
});
