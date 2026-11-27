/**
 * SEC-015 (docs/reliability/SECURITY.md) — a troca de senha limita as
 * tentativas da senha ATUAL. Sem isso, quem tivesse uma sessão aberta (ex.:
 * computador destravado) podia testar senhas à vontade até descobrir a
 * atual.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const authMock = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  setSessionCookie: vi.fn().mockResolvedValue(undefined),
  AuthError: class extends Error {},
}));
vi.mock("@/lib/auth", () => authMock);
const repoMock = vi.hoisted(() => ({ changeOwnPassword: vi.fn() }));
vi.mock("@/lib/users/repository", () => repoMock);

const { POST } = await import("./route");
const { resetRateLimitForTests } = await import("@/lib/rate-limit");

const wrongCurrent = () =>
  POST(
    new NextRequest("http://localhost/api/painel/perfil/senha", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        currentPassword: "chute",
        newPassword: "nova-senha-forte",
      }),
    }),
  );

describe("SEC-015 — limite de tentativas da senha atual", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitForTests();
    authMock.requireAuth.mockResolvedValue({
      id: 7,
      email: "a@b.test",
      role: "AUTHOR",
    });
    const err = Object.assign(new Error("Senha atual incorreta."), {
      status: 401,
    });
    repoMock.changeOwnPassword.mockRejectedValue(err);
  });

  it("depois de 5 tentativas em 10 min, a 6ª é recusada (429) sem testar a senha", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await wrongCurrent()).status).toBe(401);
    }
    const sixth = await wrongCurrent();
    expect(sixth.status).toBe(429);
    expect(repoMock.changeOwnPassword).toHaveBeenCalledTimes(5);
  });

  it("o limite é por usuário: outro usuário não é afetado", async () => {
    for (let i = 0; i < 6; i++) await wrongCurrent();
    authMock.requireAuth.mockResolvedValue({
      id: 8,
      email: "c@d.test",
      role: "AUTHOR",
    });
    expect((await wrongCurrent()).status).toBe(401);
  });
});
