import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `contratos` usava `requireStaff()`. Prova que
 * agora exige `contracts:VIEW`/`contracts:CREATE` de verdade.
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
  listContractsByClient: vi.fn(),
  signContract: vi.fn(),
}));
vi.mock("@/lib/contracts/repository", () => repoMock);

const { GET, POST } = await import("./route");

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/contratos?clientId=1");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/contratos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/contratos — RBAC (BUG-003)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("401 quando não autenticado", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError("Não autenticado", 401),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
    expect(authMock.requirePermission).toHaveBeenCalledWith(
      "contracts",
      "VIEW",
    );
    expect(repoMock.listContractsByClient).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem contracts:VIEW", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para contracts:view",
        403,
      ),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listContractsByClient).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede contracts:VIEW", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.listContractsByClient.mockResolvedValue([]);
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listContractsByClient).toHaveBeenCalledTimes(1);
  });

  it("POST 403 quando falta contracts:CREATE — não chega a assinar", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para contracts:create",
        403,
      ),
    );
    const res = await POST(makePostRequest({ clientId: 1 }));
    expect(res.status).toBe(403);
    expect(repoMock.signContract).not.toHaveBeenCalled();
  });
});
