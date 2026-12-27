import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { parseEntitlements } from "@/lib/modules/entitlements";

/** GET /api/painel/publicacoes — a tela precisa saber se o plano tem o
 * monitoramento avançado; a consulta ao diário não muda por causa disso. */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const djenMock = vi.hoisted(() => ({ fetchPublicacoesComEstado: vi.fn() }));
vi.mock("@/lib/djen/client", () => djenMock);

vi.mock("@/lib/prisma", () => ({
  prisma: { process: { findMany: vi.fn(async () => []) } },
}));

const { GET } = await import("./route");

async function call(entitlements: unknown, role = "ADMIN") {
  tenantMock.requireTenantPermission.mockResolvedValue({
    user: { id: 7, role },
    scope: "ALL",
    tenant: { tenantId: "t1", modules: parseEntitlements(entitlements) },
    scopeCtx: { userId: 7, departmentPeerIds: [7] },
  });
  const res = await GET(
    new NextRequest("http://localhost/api/painel/publicacoes?limit=50"),
  );
  return res.json();
}

describe("GET /api/painel/publicacoes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    djenMock.fetchPublicacoesComEstado.mockResolvedValue({
      publicacoes: [{ id: 1, processo: "", restricted: true, text: "" }],
      estado: { status: "atualizado" },
    });
  });

  it("plano sem o módulo: consulta o DJEN uma vez e informa sijEnabled=false", async () => {
    const body = await call({ modules: ["essencial", "processos"] });
    expect(body.sijEnabled).toBe(false);
    expect(body.canManagePlan).toBe(true);
    expect(body.publicacoes).toHaveLength(1);
    expect(djenMock.fetchPublicacoesComEstado).toHaveBeenCalledTimes(1);
  });

  it("plano com o módulo e escritório legado (nulo): sijEnabled=true", async () => {
    const modules = ["essencial", "processos", "sij"];
    expect((await call({ modules })).sijEnabled).toBe(true);
    expect((await call(null)).sijEnabled).toBe(true);
  });

  it("quem não é admin não pode contratar", async () => {
    expect((await call(null, "LAWYER")).canManagePlan).toBe(false);
  });
});
