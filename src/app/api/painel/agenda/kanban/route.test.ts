import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Rodada RBAC AÇÃO+ESCOPO — antes, mover QUALQUER card do Kanban só exigia
 * `agenda:EDIT` (bypass: usuário sem `appointments:EDIT` movia agendamento
 * só por ter `agenda:EDIT`). Agora cada `kind` exige a permissão do recurso
 * real (deadlines/hearings/appointments/agenda) + escopo sobre o dono real.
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

const permRepoMock = vi.hoisted(() => ({ getDepartmentPeerIds: vi.fn() }));
vi.mock("@/lib/permissions/repository", () => permRepoMock);

const prismaMock = vi.hoisted(() => ({
  deadline: { findUnique: vi.fn(), update: vi.fn() },
  hearing: { findUnique: vi.fn(), update: vi.fn() },
  booking: { findUnique: vi.fn(), update: vi.fn() },
  agendaEvent: { findUnique: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

vi.mock("@/lib/agenda/agenda-event-repository", () => ({
  updateAgendaEventStatus: vi.fn(),
}));

const { PATCH } = await import("./route");

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/painel/agenda/kanban — permissão do recurso real por tipo de card", () => {
  beforeEach(() => vi.clearAllMocks());

  it("card 'agendamento': exige appointments:EDIT, não agenda:EDIT", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.booking.findUnique.mockResolvedValue({ lawyerId: 1 });
    prismaMock.booking.update.mockResolvedValue({});
    await PATCH(
      makeRequest({ kind: "agendamento", id: 1, status: "CONCLUIDO" }),
    );
    expect(authMock.requirePermission).toHaveBeenCalledWith(
      "appointments",
      "EDIT",
    );
  });

  it("card 'prazo': exige deadlines:EDIT", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.deadline.findUnique.mockResolvedValue({ responsibleId: 1 });
    prismaMock.deadline.update.mockResolvedValue({});
    await PATCH(makeRequest({ kind: "prazo", id: 1, status: "CONCLUIDO" }));
    expect(authMock.requirePermission).toHaveBeenCalledWith(
      "deadlines",
      "EDIT",
    );
  });

  it("escopo ASSIGNED: 403 quando o agendamento é de outro advogado — nunca move o card", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ASSIGNED",
    });
    prismaMock.booking.findUnique.mockResolvedValue({ lawyerId: 55 });
    const res = await PATCH(
      makeRequest({ kind: "agendamento", id: 1, status: "CONCLUIDO" }),
    );
    expect(res.status).toBe(403);
    expect(prismaMock.booking.update).not.toHaveBeenCalled();
  });

  it("403 quando falta a permissão do recurso real, mesmo tendo agenda:EDIT implícito", async () => {
    authMock.requirePermission.mockRejectedValue(
      new FakeAuthError(
        "Acesso negado: sem permissão para appointments:edit",
        403,
      ),
    );
    const res = await PATCH(
      makeRequest({ kind: "agendamento", id: 1, status: "CONCLUIDO" }),
    );
    expect(res.status).toBe(403);
    expect(prismaMock.booking.update).not.toHaveBeenCalled();
  });

  it("404 quando o item não existe", async () => {
    authMock.requirePermission.mockResolvedValue({
      user: { id: 1 },
      scope: "ALL",
    });
    prismaMock.deadline.findUnique.mockResolvedValue(null);
    const res = await PATCH(
      makeRequest({ kind: "prazo", id: 999, status: "CONCLUIDO" }),
    );
    expect(res.status).toBe(404);
  });
});
