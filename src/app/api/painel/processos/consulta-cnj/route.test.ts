import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Etapa 3A — GET /api/painel/processos/consulta-cnj: permissão de cadastro,
 * escritório e escopo resolvidos no servidor, CNJ inválido recusado e falha
 * de consulta sem detalhe técnico.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const lookupMock = vi.hoisted(() => ({ lookupProcessByCnj: vi.fn() }));
vi.mock("@/lib/processos/cnj-lookup", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/processos/cnj-lookup")>();
  return { ...original, lookupProcessByCnj: lookupMock.lookupProcessByCnj };
});
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { GET } = await import("./route");
const { CnjLookupError } = await import("@/lib/processos/cnj-lookup");

function ctx(scope: string) {
  return {
    user: { id: 5 },
    scope,
    tenant: { tenantId: "t1" },
    scopeCtx: { userId: 5, departmentPeerIds: [] },
  };
}

const request = (cnj: string) =>
  new NextRequest(
    `http://localhost/api/painel/processos/consulta-cnj?cnj=${encodeURIComponent(cnj)}&tenantId=outro`,
  );

describe("GET /api/painel/processos/consulta-cnj", () => {
  beforeEach(() => vi.resetAllMocks());

  it("exige permissão de cadastrar processo", async () => {
    const denied = Object.assign(new Error("Acesso negado"), { status: 403 });
    tenantMock.requireTenantPermission.mockRejectedValue(denied);
    const res = await GET(request("1000123-38.2025.5.04.0011"));
    expect(res.status).toBe(403);
    expect(tenantMock.requireTenantPermission).toHaveBeenCalledWith(
      "processes",
      "CREATE",
    );
    expect(lookupMock.lookupProcessByCnj).not.toHaveBeenCalled();
  });

  it("consulta no escritório da sessão, com o escopo de quem consulta", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("SELF"));
    lookupMock.lookupProcessByCnj.mockResolvedValue({ cnj: "x" });
    const res = await GET(request("1000123-38.2025.5.04.0011"));
    expect(res.status).toBe(200);
    // A5.1B: + cliente do banco e o escopo das comunicações (o da caixa).
    expect(lookupMock.lookupProcessByCnj).toHaveBeenCalledWith(
      "t1",
      "1000123-38.2025.5.04.0011",
      { responsibleLawyerId: 5 },
      expect.anything(),
      expect.objectContaining({ AND: expect.any(Array) }),
    );
  });

  it("CNJ inválido → 400 com o motivo", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("ALL"));
    lookupMock.lookupProcessByCnj.mockRejectedValue(
      new CnjLookupError(
        "Número CNJ inválido: o dígito verificador não confere.",
      ),
    );
    const res = await GET(request("1000123-39.2025.5.04.0011"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/dígito verificador/);
  });

  it("falha na consulta → 500 sem detalhe interno", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("ALL"));
    lookupMock.lookupProcessByCnj.mockRejectedValue(
      new Error("connect ECONNREFUSED 10.0.0.1:5432"),
    );
    const res = await GET(request("1000123-38.2025.5.04.0011"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/ECONNREFUSED|5432/);
  });
});
