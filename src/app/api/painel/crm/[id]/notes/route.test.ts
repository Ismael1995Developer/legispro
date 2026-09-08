import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — anotar um lead fora do escopo do usuário agora
 * é bloqueado (antes só checava `crm:EDIT`, sem olhar o dono do lead).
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

const permRepoMock = vi.hoisted(() => ({ getDepartmentPeerIds: vi.fn() }));
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const prismaMock = vi.hoisted(() => ({
  lead: { findUnique: vi.fn() },
  leadNote: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { POST } = await import("./route");

const params = { params: Promise.resolve({ id: "5" }) };

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/painel/crm/[id]/notes — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o lead não existe", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.lead.findUnique.mockResolvedValue(null);
    const res = await POST(makeRequest({ body: "nota" }), params);
    expect(res.status).toBe(404);
  });

  it("escopo ASSIGNED: 403 quando o lead é de outro usuário — nunca cria a nota", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.lead.findUnique.mockResolvedValue({ assignedToId: 7 });
    const res = await POST(makeRequest({ body: "nota" }), params);
    expect(res.status).toBe(403);
    expect(prismaMock.leadNote.create).not.toHaveBeenCalled();
  });

  it("escopo ASSIGNED: cria a nota quando o lead é do próprio usuário", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 7 },
      scope: "ASSIGNED",
    });
    prismaMock.lead.findUnique.mockResolvedValue({ assignedToId: 7 });
    prismaMock.leadNote.create.mockResolvedValue({
      id: 1,
      body: "nota",
      author: { name: "Fulano" },
      createdAt: new Date(),
    });
    const res = await POST(makeRequest({ body: "nota" }), params);
    expect(res.status).toBe(200);
    expect(prismaMock.leadNote.create).toHaveBeenCalledTimes(1);
  });
});
