import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  createClientFee: vi.fn(),
  listClientFees: vi.fn(),
}));
vi.mock("@/lib/processos/client-fee-repository", () => repoMock);

const { GET, POST } = await import("./route");

function post(body: unknown) {
  return new NextRequest("http://localhost/api/painel/financeiro/honorarios", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/painel/financeiro/honorarios", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 9 },
      tenant: { tenantId: "t1" },
    });
  });

  it("GET exige finance:VIEW e clientId", async () => {
    repoMock.listClientFees.mockResolvedValue([]);
    const ok = await GET(new NextRequest("http://localhost/x?clientId=3"));
    expect(ok.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "VIEW",
    );
    expect(repoMock.listClientFees).toHaveBeenCalledWith("t1", 3);
    const semCliente = await GET(new NextRequest("http://localhost/x"));
    expect(semCliente.status).toBe(400);
  });

  it("POST exige finance:CREATE e recusa tenantId no corpo", async () => {
    repoMock.createClientFee.mockResolvedValue({ id: 1 });
    const ok = await POST(post({ clientId: 3, kind: "hora", hourlyRate: 300 }));
    expect(ok.status).toBe(201);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "CREATE",
    );
    expect(repoMock.createClientFee).toHaveBeenCalledWith(
      "t1",
      expect.objectContaining({ clientId: 3, kind: "hora", hourlyRate: 300 }),
      9,
    );
    const extra = await POST(
      post({ clientId: 3, kind: "hora", hourlyRate: 300, tenantId: "t2" }),
    );
    expect(extra.status).toBe(400);
    expect(repoMock.createClientFee).toHaveBeenCalledTimes(1);
  });

  it("sem permissão: 403", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      Object.assign(new Error("Sem permissão"), { status: 403 }),
    );
    const res = await POST(post({}));
    expect(res.status).toBe(403);
  });
});
