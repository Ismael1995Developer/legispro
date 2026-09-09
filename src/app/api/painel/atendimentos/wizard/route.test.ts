import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** BUG-013 — a rota não pode virar atalho: exige a mesma permissão que o
 * endpoint individual de cada módulo já exige, conforme o que o payload
 * pede para criar (cliente novo / processo / lançamento financeiro).
 *
 * Fase 1.2E (MT-4) — migrado para `requireTenantPermission`, mesmo padrão
 * de `processos/[id]/route.test.ts`. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

class FakeAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

const wizardMock = vi.hoisted(() => ({
  runAttendanceWizard: vi.fn(),
  AttendanceWizardError: class extends Error {
    status: number;
    issues?: unknown;
    constructor(message: string, status = 400, issues?: unknown) {
      super(message);
      this.status = status;
      this.issues = issues;
    }
  },
}));
vi.mock("@/lib/atendimentos/wizard", () => wizardMock);

const { POST } = await import("./route");

const TENANT = {
  tenantId: "t1",
  tenantSlug: "t1",
  tenantName: "Tenant 1",
  membershipId: "m1",
  membershipRole: "owner",
};

function ctx(userId: number, scope: string) {
  return { user: { id: userId }, scope, tenant: TENANT };
}

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/atendimentos/wizard", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/painel/atendimentos/wizard — BUG-013 (permissões)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue(ctx(9, "ALL"));
  });

  it("exige attendances:CREATE sempre", async () => {
    wizardMock.runAttendanceWizard.mockResolvedValue({
      clientId: 1,
      processId: null,
      attendanceId: 1,
    });
    await POST(
      makeRequest({
        client: { mode: "existing", id: 1 },
        attendance: { area: "civil" },
      }),
    );
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "attendances",
      "CREATE",
    );
    expect(wizardMock.runAttendanceWizard).toHaveBeenCalledWith(
      expect.anything(),
      "t1",
      9,
    );
  });

  it("cliente novo: exige TAMBÉM clients:CREATE", async () => {
    wizardMock.runAttendanceWizard.mockResolvedValue({
      clientId: 1,
      processId: null,
      attendanceId: 1,
    });
    await POST(
      makeRequest({
        client: { mode: "new", data: { name: "X" } },
        attendance: { area: "civil" },
      }),
    );
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "clients",
      "CREATE",
    );
  });

  it("cliente EXISTENTE: não exige clients:CREATE", async () => {
    wizardMock.runAttendanceWizard.mockResolvedValue({
      clientId: 1,
      processId: null,
      attendanceId: 1,
    });
    await POST(
      makeRequest({
        client: { mode: "existing", id: 1 },
        attendance: { area: "civil" },
      }),
    );
    expect(tenantMock.requireTenantPermission).not.toHaveBeenCalledWith(
      "clients",
      "CREATE",
    );
  });

  it("com processo no payload: exige processes:CREATE; sem falta essa permissão, 403 e nunca chama o wizard", async () => {
    tenantMock.requireTenantPermission.mockImplementation(
      async (resource: string) => {
        if (resource === "processes") {
          throw new FakeAuthError("Acesso negado", 403);
        }
        return ctx(9, "ALL");
      },
    );

    const res = await POST(
      makeRequest({
        client: { mode: "existing", id: 1 },
        process: { processNumber: "1" },
        attendance: { area: "civil" },
      }),
    );

    expect(res.status).toBe(403);
    expect(wizardMock.runAttendanceWizard).not.toHaveBeenCalled();
  });

  it("propaga o status do AttendanceWizardError (ex.: 404 cliente não encontrado)", async () => {
    wizardMock.runAttendanceWizard.mockRejectedValue(
      new wizardMock.AttendanceWizardError("Cliente não encontrado.", 404),
    );

    const res = await POST(
      makeRequest({
        client: { mode: "existing", id: 999 },
        attendance: { area: "civil" },
      }),
    );
    expect(res.status).toBe(404);
  });
});
