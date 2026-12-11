import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);
const service = vi.hoisted(() => ({
  listAssessments: vi.fn(),
  getAssessment: vi.fn(),
  previewPeriod: vi.fn(),
  saveAssessment: vi.fn(),
  closeAssessment: vi.fn(),
  reopenAssessment: vi.fn(),
  createProfile: vi.fn(),
  listProfiles: vi.fn(),
  markPreviouslyTaxed: vi.fn(),
  transitionCandidates: vi.fn(),
}));
vi.mock("@/lib/tributario/service", () => service);

const list = await import("./route");
const month = await import("./[mes]/route");
const close = await import("./[mes]/fechar/route");
const reopen = await import("./[mes]/reabrir/route");
const profile = await import("./perfil/route");
const transition = await import("./transicao/route");

const ctx = { user: { id: 9 }, tenant: { tenantId: "t1" } };
const req = (method: string, body?: unknown, url = "http://localhost/x") =>
  new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = (mes: string) => ({ params: Promise.resolve({ mes }) });
const forbidden = () =>
  Object.assign(new Error("Sem permissão"), { status: 403 });

beforeEach(() => {
  vi.clearAllMocks();
  tenantMock.requireTenantPermission.mockResolvedValue(ctx);
});

describe("GET /impostos", () => {
  it("valida o ano e usa o tenant da sessão", async () => {
    expect(
      (await list.GET(req("GET", undefined, "http://localhost/x?ano=27")))
        .status,
    ).toBe(400);
    service.listAssessments.mockResolvedValue([]);
    const res = await list.GET(
      req("GET", undefined, "http://localhost/x?ano=2027"),
    );
    expect(res.status).toBe(200);
    expect(service.listAssessments).toHaveBeenCalledWith("t1", "2027");
  });
});

describe("/impostos/[mes]", () => {
  it("mês inválido: 400", async () => {
    expect((await month.GET(req("GET"), params("2027-13"))).status).toBe(400);
  });

  it("fechada não recalcula a prévia", async () => {
    service.getAssessment.mockResolvedValue({ id: 1, status: "fechado" });
    const res = await month.GET(req("GET"), params("2027-01"));
    expect((await res.json()).preview).toBeNull();
    expect(service.previewPeriod).not.toHaveBeenCalled();
  });

  it("PUT exige finance:EDIT e corpo estrito", async () => {
    const extra = await month.PUT(
      req("PUT", { assessedAmount: 10, tenantId: "t2" }),
      params("2027-01"),
    );
    expect(extra.status).toBe(400);
    service.saveAssessment.mockResolvedValue({ id: 1 });
    const ok = await month.PUT(
      req("PUT", { assessedAmount: "1234,50" }),
      params("2027-01"),
    );
    expect(ok.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "EDIT",
    );
    expect(service.saveAssessment).toHaveBeenCalledWith(
      "t1",
      "2027-01",
      { assessedAmount: 1234.5 },
      9,
    );
  });
});

describe("POST /impostos/[mes]/fechar", () => {
  it("gerar título exige finance:CREATE", async () => {
    tenantMock.requireTenantPermission
      .mockResolvedValueOnce(ctx)
      .mockRejectedValueOnce(forbidden());
    const res = await close.POST(
      req("POST", { createPaymentEntry: true }),
      params("2027-01"),
    );
    expect(res.status).toBe(403);
    expect(service.closeAssessment).not.toHaveBeenCalled();
  });

  it("fecha sem título só com finance:EDIT", async () => {
    service.closeAssessment.mockResolvedValue({ id: 1, status: "fechado" });
    const res = await close.POST(req("POST", {}), params("2027-01"));
    expect(res.status).toBe(200);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledTimes(1);
  });
});

describe("POST /impostos/[mes]/reabrir", () => {
  it("exige finance:APPROVE", async () => {
    tenantMock.requireTenantPermission.mockRejectedValueOnce(forbidden());
    const res = await reopen.POST(
      req("POST", { reason: "Contador corrigiu a base" }),
      params("2027-01"),
    );
    expect(res.status).toBe(403);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "APPROVE",
    );
  });

  it("motivo curto: 400", async () => {
    const res = await reopen.POST(
      req("POST", { reason: "curto" }),
      params("2027-01"),
    );
    expect(res.status).toBe(400);
    expect(service.reopenAssessment).not.toHaveBeenCalled();
  });
});

describe("POST /impostos/perfil", () => {
  it("reserva sem percentual: 400; válido: 201", async () => {
    const bad = await profile.POST(
      req("POST", {
        regime: "simples_iv",
        mode: "reserva_percentual",
        validFrom: "2027-01-01",
      }),
    );
    expect(bad.status).toBe(400);
    service.createProfile.mockResolvedValue({ id: 1 });
    const ok = await profile.POST(
      req("POST", {
        regime: "simples_iv",
        mode: "reserva_percentual",
        reservePercent: "6",
        validFrom: "2027-01-01",
      }),
    );
    expect(ok.status).toBe(201);
  });

  it("estimativa fora do Simples Anexo IV: 400", async () => {
    const res = await profile.POST(
      req("POST", {
        regime: "presumido",
        mode: "estimativa",
        validFrom: "2027-01-01",
      }),
    );
    expect(res.status).toBe(400);
  });
});

describe("POST /impostos/transicao", () => {
  it("exige finance:APPROVE e confirmação do contador", async () => {
    const semConfirmacao = await transition.POST(
      req("POST", { entryIds: [1] }),
    );
    expect(semConfirmacao.status).toBe(400);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "finance",
      "APPROVE",
    );
    service.markPreviouslyTaxed.mockResolvedValue({ updated: 1 });
    const ok = await transition.POST(
      req("POST", { entryIds: [1], accountantConfirmation: true }),
    );
    expect(ok.status).toBe(200);
    expect(service.markPreviouslyTaxed).toHaveBeenCalledWith(
      "t1",
      { entryIds: [1], undo: false, accountantConfirmation: true },
      9,
    );
  });
});
