import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const runIa = vi.hoisted(() => vi.fn());
const requireTenantPermission = vi.hoisted(() => vi.fn());

vi.mock("@/lib/tenant/context", () => ({ requireTenantPermission }));
vi.mock("@/lib/ia/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ia/service")>()),
  runIa,
}));

import { POST } from "./route";

const call = () =>
  POST(
    new NextRequest("https://app.test/api/painel/ia/executar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task: "corrigir_texto", text: "olá mundo" }),
    }),
  );

describe("POST /api/painel/ia/executar — Feature-031.7", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runIa.mockResolvedValue({ ok: true, data: { result: "ok" } });
  });

  it("passa o escopo da permissão para o serviço", async () => {
    requireTenantPermission.mockResolvedValue({
      user: { id: 101 },
      tenant: { tenantId: "t-escopo", tenantSlug: "s" },
      scope: "SELF",
      scopeCtx: { userId: 101, departmentPeerIds: [] },
    });

    const res = await call();

    expect(res.status).toBe(200);
    expect(runIa.mock.calls[0]![3]).toEqual({
      scope: "SELF",
      ctx: { userId: 101, departmentPeerIds: [] },
    });
  });

  it("limita as chamadas por usuário (429 depois de 30 em 10 minutos)", async () => {
    requireTenantPermission.mockResolvedValue({
      user: { id: 202 },
      tenant: { tenantId: "t-limite", tenantSlug: "s" },
      scope: "ALL",
      scopeCtx: { userId: 202, departmentPeerIds: [] },
    });

    const statuses: number[] = [];
    for (let i = 0; i < 32; i++) statuses.push((await call()).status);

    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
    expect(runIa).toHaveBeenCalledTimes(30); // as recusadas não gastam saldo
  });

  it("o limite é por usuário: outro usuário do mesmo escritório segue liberado", async () => {
    requireTenantPermission.mockResolvedValue({
      user: { id: 303 },
      tenant: { tenantId: "t-limite", tenantSlug: "s" },
      scope: "ALL",
      scopeCtx: { userId: 303, departmentPeerIds: [] },
    });
    expect((await call()).status).toBe(200);
  });
});
