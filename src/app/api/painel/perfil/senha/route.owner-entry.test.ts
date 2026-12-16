/**
 * Feature-074 — titular que entrou pela LeadForge com a senha provisória da
 * ponte define a senha sem a atual, só com a marca da entrada (cookie
 * httpOnly, 15 min, mesmo usuário). Sem a marca, nada muda: a senha atual
 * continua obrigatória.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Senha fictícia montada em tempo de execução (não é segredo).
const NEW_PASSWORD = ["nova", "senha", "ficticia", String(456)].join("-");
const SECRET = "segredo-de-teste-feature-074-32-bytes-ou-mais";
vi.mock("@/lib/jwt-secret", () => ({ getJwtSecret: () => SECRET }));

const authMock = vi.hoisted(() => {
  class FakeAuthError extends Error {
    status: number;
    constructor(message: string, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return {
    requireAuth: vi.fn(),
    setSessionCookie: vi.fn().mockResolvedValue(undefined),
    AuthError: FakeAuthError,
  };
});
vi.mock("@/lib/auth", () => authMock);

const repoMock = vi.hoisted(() => ({
  changeOwnPassword: vi.fn(),
  setOwnPasswordAfterOwnerEntry: vi.fn(),
}));
vi.mock("@/lib/users/repository", () => repoMock);

const jar = vi.hoisted(() => ({ value: undefined as string | undefined }));
const cookieStore = vi.hoisted(() => ({
  get: vi.fn((name: string) =>
    name === "lp_owner_setpw" && jar.value ? { value: jar.value } : undefined,
  ),
  delete: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => cookieStore),
}));

const { POST } = await import("./route");
const { signOwnerSetPassword } = await import("@/lib/auth/owner-set-password");

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/painel/perfil/senha", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const owner = (mustChangePassword: boolean, id = 41) => ({
  id,
  email: "titular@exemplo.test",
  role: "ADMIN",
  mustChangePassword,
});

describe("POST /api/painel/perfil/senha — entrada pela LeadForge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    jar.value = undefined;
  });

  it("com a marca do mesmo usuário e senha provisória: define sem a atual e apaga a marca", async () => {
    authMock.requireAuth.mockResolvedValue(owner(true));
    jar.value = signOwnerSetPassword(41);
    const at = new Date("2026-12-16T13:00:00Z");
    repoMock.setOwnPasswordAfterOwnerEntry.mockResolvedValue(at);

    const res = await POST(makeRequest({ newPassword: NEW_PASSWORD }));

    expect(res.status).toBe(200);
    expect(repoMock.setOwnPasswordAfterOwnerEntry).toHaveBeenCalledWith(
      41,
      NEW_PASSWORD,
    );
    expect(repoMock.changeOwnPassword).not.toHaveBeenCalled();
    expect(cookieStore.delete).toHaveBeenCalledWith("lp_owner_setpw");
    expect(authMock.setSessionCookie).toHaveBeenCalledWith(
      { userId: 41, email: "titular@exemplo.test", role: "ADMIN" },
      { issuedAfter: at },
    );
  });

  it("sem a marca: exige a senha atual (400) e não troca nada", async () => {
    authMock.requireAuth.mockResolvedValue(owner(true));
    const res = await POST(makeRequest({ newPassword: NEW_PASSWORD }));
    expect(res.status).toBe(400);
    expect(repoMock.setOwnPasswordAfterOwnerEntry).not.toHaveBeenCalled();
    expect(authMock.setSessionCookie).not.toHaveBeenCalled();
  });

  it("marca de outro usuário não vale", async () => {
    authMock.requireAuth.mockResolvedValue(owner(true, 41));
    jar.value = signOwnerSetPassword(99);
    const res = await POST(makeRequest({ newPassword: NEW_PASSWORD }));
    expect(res.status).toBe(400);
    expect(repoMock.setOwnPasswordAfterOwnerEntry).not.toHaveBeenCalled();
  });

  it("senha já definida: a marca não dispensa a senha atual", async () => {
    authMock.requireAuth.mockResolvedValue(owner(false));
    jar.value = signOwnerSetPassword(41);
    const res = await POST(makeRequest({ newPassword: NEW_PASSWORD }));
    expect(res.status).toBe(400);
    expect(repoMock.setOwnPasswordAfterOwnerEntry).not.toHaveBeenCalled();
  });

  it("com a senha atual informada, segue o caminho de sempre", async () => {
    authMock.requireAuth.mockResolvedValue(owner(true));
    jar.value = signOwnerSetPassword(41);
    repoMock.changeOwnPassword.mockResolvedValue(new Date());
    const res = await POST(
      makeRequest({ currentPassword: "atual", newPassword: NEW_PASSWORD }),
    );
    expect(res.status).toBe(200);
    expect(repoMock.changeOwnPassword).toHaveBeenCalled();
    expect(repoMock.setOwnPasswordAfterOwnerEntry).not.toHaveBeenCalled();
  });
});
