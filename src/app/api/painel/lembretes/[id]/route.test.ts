import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — resolver/adiar um lembrete de OUTRO usuário
 * (fora do escopo configurado) agora é bloqueado antes de tocar o registro.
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
  entityReminder: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const repoMock = vi.hoisted(() => ({
  resolveReminder: vi.fn(),
  snoozeReminder: vi.fn(),
}));
vi.mock("@/lib/reminders/repository", () => repoMock);

const { PATCH } = await import("./route");

const params = { params: Promise.resolve({ id: "3" }) };

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/painel/lembretes/[id] — escopo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("404 quando o lembrete não existe", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.entityReminder.findUnique.mockResolvedValue(null);
    const res = await PATCH(makeRequest({ action: "resolve" }), params);
    expect(res.status).toBe(404);
  });

  it("escopo ASSIGNED: 403 quando o lembrete é de outro usuário — nunca resolve", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.entityReminder.findUnique.mockResolvedValue({
      assignedUserId: 55,
    });
    const res = await PATCH(makeRequest({ action: "resolve" }), params);
    expect(res.status).toBe(403);
    expect(repoMock.resolveReminder).not.toHaveBeenCalled();
  });

  it("escopo ASSIGNED: resolve quando o lembrete é do próprio usuário", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.entityReminder.findUnique.mockResolvedValue({
      assignedUserId: 1,
    });
    repoMock.resolveReminder.mockResolvedValue({ id: 3, status: "RESOLVED" });
    const res = await PATCH(makeRequest({ action: "resolve" }), params);
    expect(res.status).toBe(200);
    expect(repoMock.resolveReminder).toHaveBeenCalledTimes(1);
  });

  it("lembrete sem responsável (assignedUserId null): escopo não-ALL nega por padrão", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.entityReminder.findUnique.mockResolvedValue({
      assignedUserId: null,
    });
    const res = await PATCH(makeRequest({ action: "resolve" }), params);
    expect(res.status).toBe(403);
  });
});
