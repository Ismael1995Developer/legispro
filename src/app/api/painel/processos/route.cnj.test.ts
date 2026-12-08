import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Etapa 3A — POST /api/painel/processos com os extras do cadastro pelo CNJ:
 * a origem dos campos é conferida no servidor (nunca vem pronta do corpo) e
 * o vínculo das comunicações exige a permissão de editar.
 */

const tenantMock = vi.hoisted(() => ({ requireTenantPermission: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenantMock);

const repoMock = vi.hoisted(() => ({
  listProcesses: vi.fn(),
  createProcess: vi.fn(),
}));
vi.mock("@/lib/processos/process-repository", () => repoMock);

const lookupMock = vi.hoisted(() => ({
  resolveFieldSources: vi.fn(),
  linkReceivedCommunications: vi.fn(),
}));
vi.mock("@/lib/processos/cnj-lookup", () => lookupMock);

const authMock = vi.hoisted(() => ({ hasPermission: vi.fn() }));
vi.mock("@/lib/auth", () => authMock);

const { POST } = await import("./route");

const CNJ = "1000123-38.2025.5.04.0011";
const SOURCES = {
  court: {
    origem: "MONITORAMENTO",
    publicacaoId: 1,
    registradoEm: "2026-12-01T00:00:00.000Z",
  },
};

function ctx(role: string) {
  return {
    user: { id: 9, role, tenantId: "t1" },
    scope: "ALL",
    tenant: { tenantId: "t1" },
    scopeCtx: { userId: 9, departmentPeerIds: [] },
  };
}

const post = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/painel/processos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

const base = { clientId: 1, area: "trabalhista", processNumber: CNJ };

describe("POST /api/painel/processos — cadastro pelo CNJ", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    repoMock.createProcess.mockResolvedValue({
      id: 50,
      processNumber: "10001233820255040011",
    });
  });

  it("origem enviada pronta no corpo é ignorada; o servidor confere", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("LAWYER"));
    lookupMock.resolveFieldSources.mockResolvedValue(SOURCES);
    const res = await post({
      ...base,
      court: "1ª Vara",
      fieldSources: { court: { origem: "MONITORAMENTO", registradoEm: "x" } },
      lookupFields: ["court"],
    });
    expect(res.status).toBe(201);
    expect(lookupMock.resolveFieldSources).toHaveBeenCalledWith(
      "t1",
      "10001233820255040011",
      expect.objectContaining({ court: "1ª Vara" }),
      ["court"],
    );
    expect(repoMock.createProcess).toHaveBeenCalledWith(
      expect.objectContaining({ fieldSources: SOURCES }),
      "t1",
      9,
    );
  });

  it("sem campos da consulta, nenhuma origem é gravada", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("LAWYER"));
    await post({
      ...base,
      fieldSources: { court: { origem: "MONITORAMENTO", registradoEm: "x" } },
    });
    expect(lookupMock.resolveFieldSources).not.toHaveBeenCalled();
    expect(repoMock.createProcess.mock.calls[0][0]).not.toHaveProperty(
      "fieldSources",
    );
  });

  it("vincular comunicações exige processes:EDIT", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("LAWYER"));
    authMock.hasPermission.mockResolvedValue({ allowed: false, scope: null });
    const res = await post({ ...base, linkCommunications: true });
    expect(authMock.hasPermission).toHaveBeenCalledWith(
      9,
      "t1",
      "processes",
      "EDIT",
    );
    expect(lookupMock.linkReceivedCommunications).not.toHaveBeenCalled();
    expect((await res.json()).linkedCommunications).toBe(0);
  });

  it("com permissão, vincula no escritório da sessão", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("LAWYER"));
    authMock.hasPermission.mockResolvedValue({ allowed: true, scope: "ALL" });
    lookupMock.linkReceivedCommunications.mockResolvedValue(2);
    const res = await post({ ...base, linkCommunications: true });
    expect(lookupMock.linkReceivedCommunications).toHaveBeenCalledWith(
      "t1",
      50,
      "10001233820255040011",
      9,
    );
    expect((await res.json()).linkedCommunications).toBe(2);
  });

  it("falha no vínculo não desfaz nem esconde o cadastro", async () => {
    tenantMock.requireTenantPermission.mockResolvedValue(ctx("ADMIN"));
    lookupMock.linkReceivedCommunications.mockRejectedValue(
      new Error("publicação mudou"),
    );
    const res = await post({ ...base, linkCommunications: true });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      process: { id: 50 },
      linkedCommunications: 0,
      linkFailed: true,
    });
  });
});
