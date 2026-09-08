import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — Documentos HERDAM o escopo do Processo pai
 * (`GeneratedDocument` não tem campo de responsável próprio). Sem processo
 * vinculado, nega por padrão para escopo não-ALL (mesma regra de
 * "negar por padrão" do resto da rodada).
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

const repoMock = vi.hoisted(() => ({
  getGeneratedDoc: vi.fn(),
  getGeneratedDocOwner: vi.fn(),
  deleteGeneratedDoc: vi.fn(),
}));
vi.mock("@/lib/documentos/document-repository", () => repoMock);

const { GET, DELETE } = await import("./route");

const params = { params: Promise.resolve({ id: "6" }) };

describe("GET /api/painel/documentos/[id] — escopo herdado do processo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo ASSIGNED: 403 quando o processo do documento é de outro responsável", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: 55,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ASSIGNED: 403 quando o documento não tem processo vinculado (nega por padrão)", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: null,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(403);
  });

  it("escopo ASSIGNED: 200 quando o processo do documento é do próprio usuário", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: 1,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });

  it("escopo ALL: 200 mesmo sem processo vinculado", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    repoMock.getGeneratedDoc.mockResolvedValue({ id: 6 });
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: null,
    });
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
  });
});

describe("DELETE /api/painel/documentos/[id] — escopo herdado do processo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("escopo DEPARTMENT: exclui quando o responsável do processo está no mesmo departamento", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "DEPARTMENT",
    });
    permRepoMock.getDepartmentPeerIds.mockResolvedValue([1, 55]);
    repoMock.getGeneratedDocOwner.mockResolvedValue({
      processResponsibleLawyerId: 55,
    });
    repoMock.deleteGeneratedDoc.mockResolvedValue(undefined);
    const res = await DELETE(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
    expect(repoMock.deleteGeneratedDoc).toHaveBeenCalledTimes(1);
  });
});
