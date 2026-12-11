import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const serviceMock = vi.hoisted(() => {
  class DistributionAboveProfitError extends Error {
    status = 409;
    constructor(public availableCents: number) {
      super("Distribuição acima do lucro apurado no ano.");
    }
  }
  return { createDistribution: vi.fn(), DistributionAboveProfitError };
});
vi.mock("@/lib/socios/service", () => serviceMock);

const { POST } = await import("./route");
const KEY = "0123456789abcdef0123456789abcdef"; // gitleaks:allow

function post(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/painel/financeiro/socios/distribuicoes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 9 },
      tenant: { tenantId: "t1" },
    });
  });

  it("exige finance:CREATE e devolve 201", async () => {
    serviceMock.createDistribution.mockResolvedValue({
      distribution: { id: 1 },
      alert: null,
      replayed: false,
    });
    const res = await POST(
      post({
        partnerId: 4,
        amount: 1000,
        distributionDate: "2027-03-01",
        requestKey: KEY,
      }),
    );
    expect(res.status).toBe(201);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "CREATE",
    );
    expect(tenantMock.requireTenantPermission).not.toHaveBeenCalledWith(
      "finance",
      "APPROVE",
    );
  });

  it("confirmar acima do lucro exige finance:APPROVE", async () => {
    tenantMock.requireTenantPermission
      .mockResolvedValueOnce({ user: { id: 9 }, tenant: { tenantId: "t1" } })
      .mockRejectedValueOnce(
        Object.assign(new Error("Sem permissão"), { status: 403 }),
      );
    const res = await POST(
      post({
        partnerId: 4,
        amount: 1000,
        distributionDate: "2027-03-01",
        requestKey: KEY,
        aboveProfitConfirmed: true,
        aboveProfitReason: "Motivo suficiente aqui",
      }),
    );
    expect(res.status).toBe(403);
    expect(serviceMock.createDistribution).not.toHaveBeenCalled();
  });

  it("acima do lucro: 409 com o valor disponível", async () => {
    serviceMock.createDistribution.mockRejectedValue(
      new serviceMock.DistributionAboveProfitError(250000),
    );
    const res = await POST(
      post({
        partnerId: 4,
        amount: 5000,
        distributionDate: "2027-03-01",
        requestKey: KEY,
      }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      code: "ABOVE_PROFIT",
      availableProfit: 2500,
    });
  });

  it("sem chave ou com tenantId no corpo: 400", async () => {
    const semChave = await POST(
      post({ partnerId: 4, amount: 10, distributionDate: "2027-03-01" }),
    );
    expect(semChave.status).toBe(400);
    const extra = await POST(
      post({
        partnerId: 4,
        amount: 10,
        distributionDate: "2027-03-01",
        requestKey: KEY,
        tenantId: "t2",
      }),
    );
    expect(extra.status).toBe(400);
    expect(serviceMock.createDistribution).not.toHaveBeenCalled();
  });
});
