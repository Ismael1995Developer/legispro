import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — GET/PATCH de um lead individual agora checam
 * `isOwnerInScope` contra `Lead.assignedToId` antes de devolver/alterar o
 * registro (antes só checava `crm:VIEW`/`crm:EDIT`, sem olhar o dono).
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
  lead: { findUnique: vi.fn(), update: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { GET, PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "5" }) };

function makeLead(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    assignedToId: 7,
    consentAt: null,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    events: [],
    notes: [],
    assignedTo: null,
    ...overrides,
  };
}

describe("GET /api/painel/crm/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o lead não existe", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.lead.findUnique.mockResolvedValue(null);
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(404);
  });

  it("escopo ASSIGNED: 403 quando o lead é atribuído a OUTRO usuário", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.lead.findUnique.mockResolvedValue(makeLead({ assignedToId: 7 }));
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ASSIGNED: 200 quando o lead é atribuído ao PRÓPRIO usuário", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 7 },
      scope: "ASSIGNED",
    });
    prismaMock.lead.findUnique.mockResolvedValue(makeLead({ assignedToId: 7 }));
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });

  it("escopo ALL: 200 independente de quem é o assignedToId", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.lead.findUnique.mockResolvedValue(
      makeLead({ assignedToId: 999 }),
    );
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });
});

describe("PATCH /api/painel/crm/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  function makePatchRequest(body: unknown) {
    return new NextRequest("http://localhost/x", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("escopo ASSIGNED: 403 quando o lead é de outro usuário — nunca chama update", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.lead.findUnique.mockResolvedValue({ assignedToId: 7 });
    const res = await PATCH(makePatchRequest({ status: "GANHO" }), params);
    expect(res.status).toBe(403);
    expect(prismaMock.lead.update).not.toHaveBeenCalled();
  });

  it("escopo DEPARTMENT: passa quando o dono do lead está no mesmo departamento", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "DEPARTMENT",
    });
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([1, 7]);
    prismaMock.lead.findUnique.mockResolvedValue({ assignedToId: 7 });
    prismaMock.lead.update.mockResolvedValue({ status: "GANHO" });
    const res = await PATCH(makePatchRequest({ status: "GANHO" }), params);
    expect(res.status).toBe(200);
    expect(prismaMock.lead.update).toHaveBeenCalledTimes(1);
  });
});
