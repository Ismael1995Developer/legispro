import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Rodada RBAC AÇÃO+ESCOPO — GET/PATCH/DELETE de um evento de agenda agora
 * checam `isOwnerInScope` contra `AgendaEvent.responsibleId`. */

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
  agendaEvent: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const repoMock = vi.hoisted(() => ({
  updateAgendaEvent: vi.fn(),
  deleteAgendaEvent: vi.fn(),
}));
vi.mock("@/lib/agenda/agenda-event-repository", () => repoMock);

const { GET, PATCH, DELETE } = await import("./route");

const params = { params: Promise.resolve({ id: "8" }) };

describe("GET/PATCH/DELETE /api/painel/agenda/eventos/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("GET: escopo ASSIGNED, 403 quando o evento é de outro responsável", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.agendaEvent.findUnique.mockResolvedValue({ responsibleId: 55 });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("PATCH: escopo ASSIGNED, 403 quando o evento é de outro responsável — nunca atualiza", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.agendaEvent.findUnique.mockResolvedValue({ responsibleId: 55 });
    const res = await PATCH(
      new NextRequest("http://localhost/x", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "x" }),
      }),
      params,
    );
    expect(res.status).toBe(403);
    expect(repoMock.updateAgendaEvent).not.toHaveBeenCalled();
  });

  it("DELETE: escopo DEPARTMENT, passa quando o responsável está no mesmo departamento", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "DEPARTMENT",
    });
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([1, 55]);
    prismaMock.agendaEvent.findUnique.mockResolvedValue({ responsibleId: 55 });
    repoMock.deleteAgendaEvent.mockResolvedValue(true);
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });
});
