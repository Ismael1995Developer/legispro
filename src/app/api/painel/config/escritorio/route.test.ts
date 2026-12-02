/**
 * POST /api/painel/config/escritorio passa pelo mesmo portão das outras
 * rotas de configuração: senha temporária ou maioridade pendente bloqueiam a
 * gravação também na chamada direta à API (não só a navegação do painel).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const auth = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  requireAdmin: vi.fn(),
}));
const repo = vi.hoisted(() => ({
  completeOfficeSetup: vi.fn(),
  readOfficeSetup: vi.fn(),
}));

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  ...auth,
}));
const tenant = vi.hoisted(() => ({ resolveTenantContext: vi.fn() }));
vi.mock("@/lib/tenant/context", () => tenant);
vi.mock("@/lib/config/office-setup-repository", () => repo);

import { AuthError } from "@/lib/auth";
import { POST } from "./route";

const admin = {
  id: 1,
  role: "ADMIN",
  mustChangePassword: false,
  adultPending: false,
};

function post() {
  return POST(
    new NextRequest("http://localhost/api/painel/config/escritorio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ areas: ["trabalhista"], payments: ["pix"] }),
    }),
  );
}

describe("POST /api/painel/config/escritorio — portão de senha e maioridade", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    tenant.resolveTenantContext.mockResolvedValue({ tenantId: "tenant-a" });
    repo.completeOfficeSetup.mockResolvedValue(undefined);
  });

  it.each([
    [
      "senha temporária",
      { mustChangePassword: true },
      "Troque sua senha antes de continuar usando o sistema.",
    ],
    [
      "maioridade pendente",
      { adultPending: true },
      "Complete seu cadastro (data de nascimento e declaração de maioridade) para continuar.",
    ],
  ])(
    "admin com %s não grava nada (403)",
    async (_caso, pendencia, mensagem) => {
      // requireAuth puro deixaria passar; o guard de admin aplica o portão.
      auth.requireAuth.mockResolvedValue({ ...admin, ...pendencia });
      auth.requireAdmin.mockRejectedValue(new AuthError(mensagem, 403));

      const response = await post();

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: mensagem });
      expect(repo.completeOfficeSetup).not.toHaveBeenCalled();
    },
  );

  it("quem não é admin recebe 403 e nada é gravado", async () => {
    auth.requireAuth.mockResolvedValue({ ...admin, role: "LAWYER" });
    auth.requireAdmin.mockRejectedValue(
      new AuthError("Acesso restrito a administradores", 403),
    );
    const response = await post();
    expect(response.status).toBe(403);
    expect(repo.completeOfficeSetup).not.toHaveBeenCalled();
  });

  it("admin sem pendência grava no escritório resolvido no servidor", async () => {
    auth.requireAuth.mockResolvedValue(admin);
    auth.requireAdmin.mockResolvedValue(admin);
    const response = await post();
    expect(response.status).toBe(200);
    expect(repo.completeOfficeSetup).toHaveBeenCalledWith("tenant-a", {
      areas: ["trabalhista"],
      payments: ["pix"],
    });
  });
});
