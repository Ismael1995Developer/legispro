import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * BUG-003 (continuação) — `atendimentos` (GET/POST avulso) usava
 * `requireAuth()`. Prova que agora exige `attendances:VIEW`/
 * `attendances:CREATE` de verdade. O DELETE (`[id]/route.ts`) continua em
 * `requireAdmin` de propósito (mesmo padrão do BUG-015/BUG-010: papel legado
 * ADMIN é mecanismo de recuperação, não parte deste bug).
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
  listAttendances: vi.fn(),
  createAttendance: vi.fn(),
}));
vi.mock("@/lib/atendimentos/repository", () => repoMock);

const { GET, POST } = await import("./route");

function makeGetRequest() {
  return new NextRequest("http://localhost/api/painel/atendimentos");
}

function makePostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/atendimentos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET/POST /api/painel/atendimentos — RBAC (BUG-003)", () => {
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
      "attendances",
      "VIEW",
    );
    expect(repoMock.listAttendances).not.toHaveBeenCalled();
  });

  it("403 quando autenticado mas sem attendances:VIEW", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para attendances:view",
        403,
      ),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(403);
    expect(repoMock.listAttendances).not.toHaveBeenCalled();
  });

  it("200 quando o cargo concede attendances:VIEW", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.listAttendances.mockResolvedValue({ attendances: [], total: 0 });
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    expect(repoMock.listAttendances).toHaveBeenCalledTimes(1);
  });

  it("POST 403 quando falta attendances:CREATE — não chega a criar", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para attendances:create",
        403,
      ),
    );
    const res = await POST(makePostRequest({ area: "trabalhista" }));
    expect(res.status).toBe(403);
    expect(repoMock.createAttendance).not.toHaveBeenCalled();
  });
});
