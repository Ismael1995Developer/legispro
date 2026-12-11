import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);
const repo = vi.hoisted(() => ({ getProfitabilityBreakdown: vi.fn() }));
vi.mock("@/lib/rentabilidade/repository", () => repo);

const { GET } = await import("./route");
const get = (qs: string) =>
  GET(
    new NextRequest(`http://localhost/api/painel/rentabilidade/cortes?${qs}`),
  );

describe("GET /api/painel/rentabilidade/cortes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 1 },
      tenant: { tenantId: "t1" },
    });
    repo.getProfitabilityBreakdown.mockResolvedValue({
      rows: [],
      totals: {},
      allocation: null,
    });
  });

  it("exige profitability:VIEW e usa o tenant da sessão", async () => {
    const res = await get("dimensao=area&rateio=1&kind=year&year=2027");
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "profitability",
      "VIEW",
    );
    const [, , tenantId, dimension, allocate] =
      repo.getProfitabilityBreakdown.mock.calls[0]!;
    expect([tenantId, dimension, allocate]).toEqual(["t1", "area", true]);
  });

  it("sem rateio por padrão", async () => {
    await get("dimensao=cliente");
    expect(repo.getProfitabilityBreakdown.mock.calls[0]![4]).toBe(false);
  });

  it("corte ou rateio inválido: 400", async () => {
    expect((await get("dimensao=tenant")).status).toBe(400);
    expect((await get("dimensao=area&rateio=sim")).status).toBe(400);
    expect(repo.getProfitabilityBreakdown).not.toHaveBeenCalled();
  });

  it("sem permissão: 403", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      Object.assign(new Error("Sem permissão"), { status: 403 }),
    );
    expect((await get("dimensao=area")).status).toBe(403);
  });
});
