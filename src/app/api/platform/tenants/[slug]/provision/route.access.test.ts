import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  provisionTenant: vi.fn(),
  updateMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { tenant: { updateMany: mocks.updateMany } },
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
  process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
  mocks.provisionTenant.mockResolvedValue({
    status: "PROVISIONED",
    tenantId: "t1",
    tenantCreated: false,
    ownerCreated: false,
    ownerUserId: null,
  });
});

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

  it("active libera o que a LeadForge tinha bloqueado", async () => {
    await call({ access: "active" });
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { accessBlock: null },
    });
  });

  it("sem o campo (LeadForge antiga) ou com valor estranho, nada muda", async () => {
    await call({});
    await call({ access: "SUSPENDED" });
    await call({ access: { x: 1 } });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });
});
