import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);
const settings = vi.hoisted(() => ({
  getMetaSpendInFinance: vi.fn(),
  setMetaSpendInFinance: vi.fn(),
}));
vi.mock("@/lib/marketing/spend-settings", () => settings);

const { GET, PUT } = await import("./route");
const put = (body: unknown) =>
  PUT(
    new NextRequest(
      "http://localhost/api/painel/rentabilidade/marketing/configuracao",
      {
        method: "PUT",
        body: JSON.stringify(body),
      },
    ),
  );

describe("/api/painel/rentabilidade/marketing/configuracao", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 7 },
      tenant: { tenantId: "t1" },
    });
    settings.getMetaSpendInFinance.mockResolvedValue(false);
    settings.setMetaSpendInFinance.mockImplementation(async (_t, v) => v);
  });

  it("GET exige profitability:VIEW e lê do tenant da sessão", async () => {
    const res = await GET();
    expect(await res.json()).toEqual({ metaSpendInFinance: false });
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "profitability",
      "VIEW",
    );
    expect(settings.getMetaSpendInFinance).toHaveBeenCalledWith("t1");
  });

  it("PUT exige finance:EDIT e grava com o autor", async () => {
    const res = await put({ metaSpendInFinance: true });
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "EDIT",
    );
    expect(settings.setMetaSpendInFinance).toHaveBeenCalledWith("t1", true, 7);
  });

  it("PUT inválido ou com campo extra (tenantId) é recusado", async () => {
    expect((await put({ metaSpendInFinance: "sim" })).status).toBe(400);
    expect(
      (await put({ metaSpendInFinance: true, tenantId: "t2" })).status,
    ).toBe(400);
    expect(settings.setMetaSpendInFinance).not.toHaveBeenCalled();
  });

  it("sem permissão: 403", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      Object.assign(new Error("Sem permissão"), { status: 403 }),
    );
    expect((await put({ metaSpendInFinance: true })).status).toBe(403);
  });
});
