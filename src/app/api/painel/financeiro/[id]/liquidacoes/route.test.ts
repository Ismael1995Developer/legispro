import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/** Liquidações: permissão no servidor (VIEW lista, EDIT grava), entrada
 * estrita e escopo do escritório repassado ao serviço. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const serviceMock = vi.hoisted(() => ({
  createSettlement: vi.fn(),
  listSettlements: vi.fn(),
}));
vi.mock("@/lib/financeiro/settlement", () => serviceMock);

const { GET, POST } = await import("./route");

const params = { params: Promise.resolve({ id: "12" }) };
const KEY = "0123456789abcdef0123456789abcdef"; // gitleaks:allow

function post(body: unknown) {
  return new NextRequest("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/painel/financeiro/[id]/liquidacoes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tenantMock.requireTenantPermission.mockResolvedValue({
      user: { id: 9 },
      tenant: { tenantId: "t1" },
    });
  });

  it("GET exige finance:VIEW e filtra pelo escritório", async () => {
    serviceMock.listSettlements.mockResolvedValue([]);
    const res = await GET(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "VIEW",
    );
    expect(serviceMock.listSettlements).toHaveBeenCalledWith(12, "t1");
  });

  it("POST exige finance:EDIT e repassa a liquidação validada", async () => {
    serviceMock.createSettlement.mockResolvedValue({
      settlement: { id: 1 },
      entry: { id: 12 },
    });
    const res = await POST(
      post({
        kind: "pagamento",
        amount: 150,
        settledAt: "2026-12-01",
        requestKey: KEY,
      }),
      params,
    );
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "EDIT",
    );
    expect(serviceMock.createSettlement).toHaveBeenCalledWith(
      12,
      "t1",
      expect.objectContaining({
        kind: "pagamento",
        amount: 150,
        requestKey: KEY,
      }),
      9,
    );
  });

  it("POST sem chave ou com campo desconhecido: 400, nada gravado", async () => {
    const semChave = await POST(
      post({ kind: "pagamento", amount: 150, settledAt: "2026-12-01" }),
      params,
    );
    expect(semChave.status).toBe(400);
    const extra = await POST(
      post({
        kind: "pagamento",
        amount: 150,
        settledAt: "2026-12-01",
        requestKey: KEY,
        tenantId: "outro",
      }),
      params,
    );
    expect(extra.status).toBe(400);
    expect(serviceMock.createSettlement).not.toHaveBeenCalled();
  });

  it("sem permissão: o erro de autorização sai com o status dele", async () => {
    tenantMock.requireTenantPermission.mockRejectedValue(
      Object.assign(new Error("Sem permissão"), { status: 403 }),
    );
    const res = await POST(post({}), params);
    expect(res.status).toBe(403);
    expect(serviceMock.createSettlement).not.toHaveBeenCalled();
  });
});
