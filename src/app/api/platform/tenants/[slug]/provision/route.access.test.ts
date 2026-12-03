import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  provisionTenant: vi.fn(),
  updateMany: vi.fn(),
  findTenant: vi.fn(),
  deleteProgress: vi.fn(),
  createLearning: vi.fn(),
  updateLearning: vi.fn(),
  findLearning: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    tenant: { updateMany: mocks.updateMany, findUnique: mocks.findTenant },
    learningProgress: { deleteMany: mocks.deleteProgress },
    tenantLearningState: {
      createMany: mocks.createLearning,
      updateMany: mocks.updateLearning,
      findUnique: mocks.findLearning,
    },
  },
}));
vi.mock("@/config/env", () => ({
  env: { SITE_URL: "https://legispro.exemplo.test" },
}));
vi.mock("@/lib/platform/provision-tenant", () => ({
  provisionTenant: mocks.provisionTenant,
}));
vi.mock("@/lib/auth/password-reset", () => ({
  SET_PASSWORD_LINK_TTL_MS: 1,
  issueSetPasswordLink: vi.fn(),
}));
vi.mock("@/lib/email/send-template", () => ({
  sendTemplatedEmail: vi.fn(),
}));

import { POST } from "./route";

const SECRET = "segredo-de-teste-da-ponte";

function call(extra: Record<string, unknown>) {
  return POST(
    new NextRequest("http://localhost/api/platform/tenants/x/provision", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-platform-secret": SECRET,
      },
      body: JSON.stringify({
        name: "Escritório Exemplo",
        modules: ["processos"],
        owner: { name: "Titular", email: "titular@exemplo.test" },
        ...extra,
      }),
    }),
    { params: Promise.resolve({ slug: "org-abc" }) },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.updateMany.mockReset();
  mocks.updateMany.mockResolvedValue({ count: 0 });
  mocks.findTenant.mockReset();
  mocks.findTenant.mockResolvedValue({
    entitlements: { modules: ["essencial"] },
  });
  mocks.deleteProgress.mockReset();
  mocks.deleteProgress.mockResolvedValue({ count: 0 });
  mocks.createLearning.mockReset();
  mocks.updateLearning.mockReset();
  mocks.findLearning.mockReset();
  process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
  mocks.provisionTenant.mockResolvedValue({
    status: "PROVISIONED",
    tenantId: "t1",
    tenantCreated: false,
    ownerCreated: false,
    ownerUserId: null,
  });
});

/** Nenhuma chamada grava contratação nem sobe o ciclo; só anota teste. */
function expectNoReset() {
  for (const [arg] of mocks.createLearning.mock.calls) {
    for (const row of (arg as { data: Record<string, unknown>[] }).data) {
      expect(row).not.toHaveProperty("lastHiringId");
      expect(row).not.toHaveProperty("epoch");
    }
  }
  for (const [arg] of mocks.updateLearning.mock.calls) {
    const data = (arg as { data: Record<string, unknown> }).data;
    expect(data).not.toHaveProperty("epoch");
    expect(data).not.toHaveProperty("lastHiringId");
  }
}

describe("provision × acesso (048.6)", () => {
  it("grava o bloqueio do reembolso e do pagamento pendente", async () => {
    await call({ access: "suspended_refund" });
    expect(mocks.updateMany).toHaveBeenLastCalledWith({
      where: { id: "t1" },
      data: { accessBlock: "refund" },
    });
    await call({ access: "awaiting_payment" });
    expect(mocks.updateMany).toHaveBeenLastCalledWith({
      where: { id: "t1" },
      data: { accessBlock: "awaiting_payment" },
    });
  });

  it("envio atrasado (STALE) não muda acesso, contratação nem orientações", async () => {
    mocks.provisionTenant.mockResolvedValueOnce({
      status: "PROVISIONED",
      tenantId: "t1",
      tenantCreated: false,
      stale: true,
      ownerCreated: false,
      ownerUserId: null,
    });
    const res = await call({
      access: "suspended_refund",
      modules: ["processos", "sij"],
      hiring: {
        id: "assinatura-0002",
        confirmedAt: "2026-09-01T12:00:00.000Z",
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ignored: "STALE" });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.createLearning).not.toHaveBeenCalled();
    expect(mocks.deleteProgress).not.toHaveBeenCalled();
  });

  it("active libera o acesso bloqueado, sem reiniciar o aprendizado", async () => {
    const res = await call({ access: "active" });
    expect(res.status).toBe(200);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { accessBlock: null },
    });
    // Sem `hiring`: só anota que o escritório foi visto ativo (teste); nunca reinicia.
    expectNoReset();
  });

  it("Guia: só a contratação identificada (id + confirmação) mexe no aprendizado", async () => {
    mocks.createLearning.mockResolvedValue({ count: 0 });
    // Já tem outra contratação registrada: chega uma NOVA e mais recente.
    mocks.findLearning.mockResolvedValue({
      lastHiringId: "assinatura-0001",
      observedWithoutHiringAt: null,
    });
    mocks.updateLearning.mockResolvedValueOnce({ count: 1 });
    const res = await call({
      access: "active",
      hiring: {
        id: "assinatura-0002",
        confirmedAt: "2026-09-01T12:00:00.000Z",
      },
    });
    expect(res.status).toBe(200);
    expect(mocks.updateLearning).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: "t1",
          lastHiringId: { not: "assinatura-0002" },
        }),
        data: expect.objectContaining({ epoch: { increment: 1 } }),
      }),
    );
  });

  it("Guia: 'hiring' malformado, campo antigo ou acesso bloqueado é ignorado", async () => {
    await call({ access: "active", hiring: { id: "x" } });
    await call({ access: "active", hiringId: "contrato-2026-0002" });
    await call({
      access: "awaiting_payment",
      hiring: { id: "assinatura-0002", confirmedAt: "2026-09-01T12:00:00Z" },
    });
    expectNoReset();
  });

  it("sem o campo (LeadForge antiga) ou com valor estranho, nada muda", async () => {
    await call({});
    await call({ access: "SUSPENDED" });
    await call({ access: { x: 1 } });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("upgrade: módulo novo reapresenta as orientações dele; sem módulo novo, nada", async () => {
    await call({ modules: ["processos", "sij"] });
    expect(mocks.deleteProgress).toHaveBeenCalledWith({
      where: {
        tenantId: "t1",
        guideKey: {
          in: ["oab.distribuicao", "monitoramento.processos-identificados"],
        },
      },
    });
    mocks.deleteProgress.mockClear();
    mocks.findTenant.mockResolvedValue({
      entitlements: { modules: ["essencial", "processos", "sij"] },
    });
    await call({ modules: ["processos", "sij"] }); // reenvio
    await call({ modules: ["processos"] }); // downgrade
    expect(mocks.deleteProgress).not.toHaveBeenCalled();
  });

  it("escritório novo (sem registro anterior) não apaga nada", async () => {
    mocks.findTenant.mockResolvedValue(null);
    await call({ modules: ["processos", "sij"] });
    expect(mocks.deleteProgress).not.toHaveBeenCalled();
  });
});
