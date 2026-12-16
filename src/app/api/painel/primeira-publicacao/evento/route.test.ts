import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  requireTenant: vi.fn(),
  isPlatformAdmin: vi.fn(() => false),
  getSupportContext: vi.fn(async () => null as unknown),
  recordFirstValue: vi.fn(async () => undefined),
}));

vi.mock("@/lib/tenant/context", () => ({
  requireTenant: mocks.requireTenant,
  isPlatformAdmin: mocks.isPlatformAdmin,
}));
vi.mock("@/lib/auth", () => ({ getSupportContext: mocks.getSupportContext }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/publicacoes/first-value", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/publicacoes/first-value")>()),
  recordFirstValue: mocks.recordFirstValue,
}));

import { POST } from "./route";

function req(body: unknown) {
  return new NextRequest(
    "http://localhost/api/painel/primeira-publicacao/evento",
    {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    },
  );
}

describe("POST /api/painel/primeira-publicacao/evento", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireTenant.mockResolvedValue({
      user: { id: 7, membershipId: "m1" },
      tenant: { tenantId: "t1" },
    });
  });

  it("grava só etapa e origem do escritório", async () => {
    const res = await POST(req({ kind: "analysis_done", origin: "exemplo" }));
    expect(res.status).toBe(204);
    expect(mocks.recordFirstValue).toHaveBeenCalledWith({}, "t1", {
      kind: "analysis_done",
      origin: "exemplo",
    });
  });

  it("recusa campo extra (texto, CNJ) e valor fora da lista", async () => {
    expect(
      (await POST(req({ kind: "analysis_done", origin: "exemplo", cnj: "1" })))
        .status,
    ).toBe(400);
    expect(
      (await POST(req({ kind: "purchase", origin: "exemplo" }))).status,
    ).toBe(400);
    expect(mocks.recordFirstValue).not.toHaveBeenCalled();
  });

  it("acesso interno não conta (suporte, plataforma, sem vínculo)", async () => {
    mocks.getSupportContext.mockResolvedValueOnce({ tenantId: "t1" });
    expect(
      (await POST(req({ kind: "task_confirmed", origin: "usuario" }))).status,
    ).toBe(204);
    mocks.isPlatformAdmin.mockReturnValueOnce(true);
    expect(
      (await POST(req({ kind: "task_confirmed", origin: "usuario" }))).status,
    ).toBe(204);
    mocks.requireTenant.mockResolvedValueOnce({
      user: { id: 7, membershipId: null },
      tenant: { tenantId: "t1" },
    });
    expect(
      (await POST(req({ kind: "task_confirmed", origin: "usuario" }))).status,
    ).toBe(204);
    expect(mocks.recordFirstValue).not.toHaveBeenCalled();
  });
});
