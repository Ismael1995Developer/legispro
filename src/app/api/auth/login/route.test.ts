import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { hashPassword, setSessionCookie, verifyPassword } from "@/lib/auth";

const unlock = vi.hoisted(() => ({
  requestPasswordReset: vi.fn(),
  confirmLoginUnlock: vi.fn(),
  sendTemplatedEmail: vi.fn(),
}));
vi.mock("@/lib/auth/password-reset", () => ({
  RESET_CODE_TTL_MS: 15 * 60 * 1000,
  requestPasswordReset: unlock.requestPasswordReset,
  confirmLoginUnlock: unlock.confirmLoginUnlock,
}));
vi.mock("@/lib/email/send-template", () => ({
  sendTemplatedEmail: unlock.sendTemplatedEmail,
}));
vi.mock("@/lib/email/templates/login-unlock-code", () => ({
  LoginUnlockCodeEmail: () => null,
}));

const user = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { user } }));
const cookieJar = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => cookieJar,
}));

// Mock parcial: mantém verifyPassword real (bcrypt de verdade contra os
// hashes de teste), só troca setSessionCookie por um no-op — a versão real
// chama `cookies()` de next/headers, que exige um request-scope do Next
// inexistente ao chamar o handler diretamente num teste de unidade.
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    setSessionCookie: vi.fn().mockResolvedValue(undefined),
    // espia o bcrypt real (a chamada continua verdadeira)
    verifyPassword: vi.fn(actual.verifyPassword),
  };
});

const { POST } = await import("./route");
const { resetLoginLocksForTests } = await import("@/lib/auth/login-lock");
const { resetRateLimitForTests } = await import("@/lib/rate-limit");

function makeRequest(body: unknown, ip = "unknown") {
  return new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
    delete process.env.TURNSTILE_SECRET_KEY;
    user.update.mockResolvedValue({});
    // SEC-005: trava e limites são em memória; cada caso começa limpo.
    resetLoginLocksForTests();
    resetRateLimitForTests();
  });

  it("titular social sem hash recebe a recusa normal no login por senha", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 1,
      email: "social@exemplo.test",
      passwordHash: null,
      role: "ADMIN",
      status: "ACTIVE",
      active: true,
    });
    const res = await POST(
      makeRequest({ email: "social@exemplo.test", password: "senha-exemplo" }),
    );
    expect(res.status).toBe(401);
    expect(setSessionCookie).not.toHaveBeenCalled();
  });

  it("BUG-008: usuário INVITED consegue logar (precisa entrar para trocar a senha)", async () => {
    const passwordHash = await hashPassword("senha-temporaria-123");
    user.findUnique.mockResolvedValueOnce({
      id: 1,
      email: "novo@escritorio.com",
      passwordHash,
      role: "AUTHOR",
      status: "INVITED",
      active: false, // legado — deliberadamente false para provar que não é mais usado aqui
    });

    const res = await POST(
      makeRequest({
        email: "novo@escritorio.com",
        password: "senha-temporaria-123",
      }),
    );
    expect(res.status).toBe(200);
  });

  it("BUG-016: login bem-sucedido grava lastLoginAt", async () => {
    const passwordHash = await hashPassword("senha-123456");
    user.findUnique.mockResolvedValueOnce({
      id: 5,
      email: "ana@escritorio.com",
      passwordHash,
      role: "ADMIN",
      status: "ACTIVE",
      active: true,
    });

    await POST(
      makeRequest({ email: "ana@escritorio.com", password: "senha-123456" }),
    );

    expect(user.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: {
        lastLoginAt: expect.any(Date),
        failedLoginCount: 0,
        loginLockedAt: null,
      },
    });
  });

  it("login bem-sucedido remove lp_support antes de gravar a sessão", async () => {
    const passwordHash = await hashPassword("senha-123456");
    user.findUnique.mockResolvedValueOnce({
      id: 5,
      email: "ana@escritorio.com",
      passwordHash,
      role: "ADMIN",
      status: "ACTIVE",
      active: true,
    });

    const res = await POST(
      makeRequest({ email: "ana@escritorio.com", password: "senha-123456" }),
    );

    expect(res.status).toBe(200);
    expect(cookieJar.delete).toHaveBeenCalledWith("lp_support");
    expect(cookieJar.delete.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(setSessionCookie).mock.invocationCallOrder[0]!,
    );
  });

  it("continua bloqueando INACTIVE", async () => {
    const passwordHash = await hashPassword("senha-123456");
    user.findUnique.mockResolvedValueOnce({
      id: 2,
      email: "ex@escritorio.com",
      passwordHash,
      role: "AUTHOR",
      status: "INACTIVE",
      active: false,
    });

    const res = await POST(
      makeRequest({ email: "ex@escritorio.com", password: "senha-123456" }),
    );
    expect(res.status).toBe(401);
    expect(user.update).not.toHaveBeenCalled();
  });

  it("continua bloqueando SUSPENDED", async () => {
    const passwordHash = await hashPassword("senha-123456");
    user.findUnique.mockResolvedValueOnce({
      id: 3,
      email: "susp@escritorio.com",
      passwordHash,
      role: "AUTHOR",
      status: "SUSPENDED",
      active: true,
    });

    const res = await POST(
      makeRequest({ email: "susp@escritorio.com", password: "senha-123456" }),
    );
    expect(res.status).toBe(401);
  });

  it("continua rejeitando senha errada", async () => {
    const passwordHash = await hashPassword("senha-certa");
    user.findUnique.mockResolvedValueOnce({
      id: 4,
      email: "a@escritorio.com",
      passwordHash,
      role: "AUTHOR",
      status: "ACTIVE",
      active: true,
    });

    const res = await POST(
      makeRequest({ email: "a@escritorio.com", password: "senha-errada" }),
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.locked).toBeUndefined();
  });

  // SEC-005: a trava agora é por conta + IP (em memória), não um contador
  // global no banco. Os três casos abaixo erram a senha 3x do MESMO IP.
  async function failThreeTimes(passwordHash: string) {
    const row = {
      id: 4,
      email: "a@escritorio.com",
      name: "Ana",
      passwordHash,
      role: "AUTHOR",
      status: "ACTIVE",
    };
    user.findUnique.mockResolvedValue(row);
    let last: Response | undefined;
    for (let i = 0; i < 3; i++) {
      last = await POST(
        makeRequest(
          { email: "a@escritorio.com", password: "senha-errada" },
          "198.51.100.20",
        ),
      );
    }
    return last!;
  }

  it("na 3ª senha errada trava e pede o código do e-mail", async () => {
    unlock.requestPasswordReset.mockResolvedValue({
      delivered: true,
      email: "a@escritorio.com",
      name: "Ana",
      code: "123456",
    });
    unlock.sendTemplatedEmail.mockResolvedValue({ sent: true, messageId: "1" });
    const passwordHash = await hashPassword("senha-certa");

    const res = await failThreeTimes(passwordHash);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.locked).toBe(true);
    expect(body.error).toMatch(/código/i);
    // O envio do código não segura a resposta (SEC-005: tempo uniforme).
    await vi.waitFor(() =>
      expect(unlock.requestPasswordReset).toHaveBeenCalledWith(
        expect.anything(),
        "a@escritorio.com",
      ),
    );
    expect(setSessionCookie).not.toHaveBeenCalled();
  });

  it("conta travada não entra só com a senha: exige o código", async () => {
    const passwordHash = await hashPassword("senha-certa");
    await failThreeTimes(passwordHash);

    const res = await POST(
      makeRequest(
        { email: "a@escritorio.com", password: "senha-certa" },
        "198.51.100.20",
      ),
    );
    expect(res.status).toBe(401);
    expect((await res.json()).locked).toBe(true);
    expect(unlock.confirmLoginUnlock).not.toHaveBeenCalled();
    expect(setSessionCookie).not.toHaveBeenCalled();
  });

  it("conta travada entra com a senha e o código, e a sessão de 10 dias só vale com o interruptor", async () => {
    unlock.confirmLoginUnlock.mockResolvedValueOnce(true);
    const passwordHash = await hashPassword("senha-certa");
    await failThreeTimes(passwordHash);

    const res = await POST(
      makeRequest(
        {
          email: "a@escritorio.com",
          password: "senha-certa",
          unlockCode: "123456",
          stayLoggedIn: true,
        },
        "198.51.100.20",
      ),
    );
    expect(res.status).toBe(200);
    expect(unlock.confirmLoginUnlock).toHaveBeenCalled();
    expect(setSessionCookie).toHaveBeenCalledWith(
      { userId: 4, email: "a@escritorio.com", role: "AUTHOR" },
      { maxAgeSeconds: 60 * 60 * 24 * 10 },
    );
  });
});

describe("POST /api/auth/login — BUG-007 (rate limit)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
  });

  it("bloqueia (429) após exceder o limite POR CONTA, mesmo variando o IP a cada tentativa", async () => {
    user.findUnique.mockResolvedValue(null); // conta nem precisa existir para o limite valer

    let last: Response | undefined;
    for (let i = 0; i < 6; i++) {
      last = await POST(
        makeRequest(
          {
            email: "alvo-bruteforce@escritorio.com",
            password: `tentativa-${i}`,
          },
          `10.0.0.${i}`, // IP diferente a cada tentativa — só a conta é fixa
        ),
      );
    }
    expect(last?.status).toBe(429);
  });

  it("bloqueia (429) após exceder o limite POR IP, mesmo variando a conta a cada tentativa", async () => {
    user.findUnique.mockResolvedValue(null);

    let last: Response | undefined;
    // 120 entradas cabem no mesmo IP (um escritório inteiro). A 121ª bloqueia.
    for (let i = 0; i < 121; i++) {
      last = await POST(
        makeRequest(
          { email: `vitima-${i}@escritorio.com`, password: "qualquer" },
          "203.0.113.9", // mesmo IP em todas as tentativas
        ),
      );
    }
    expect(last?.status).toBe(429);
  }, 60_000);

  it("não bloqueia login legítimo dentro do limite", async () => {
    const passwordHash = await hashPassword("senha-correta-789");
    user.findUnique.mockResolvedValue({
      id: 42,
      email: "legitimo@escritorio.com",
      passwordHash,
      role: "AUTHOR",
      status: "ACTIVE",
      active: true,
    });
    user.update.mockResolvedValue({});

    const res = await POST(
      makeRequest(
        { email: "legitimo@escritorio.com", password: "senha-correta-789" },
        "198.51.100.7",
      ),
    );
    expect(res.status).toBe(200);
  });

  it("Feature-031.7: e-mail inexistente também roda o bcrypt (o tempo não revela quem tem conta)", async () => {
    user.findUnique.mockResolvedValueOnce(null);

    const res = await POST(
      makeRequest({ email: "ninguem@x.com", password: "qualquer-coisa-123" }),
    );

    expect(res.status).toBe(401);
    expect(verifyPassword).toHaveBeenCalledTimes(1);
    const [, hash] = vi.mocked(verifyPassword).mock.calls[0];
    expect(hash).toMatch(/^\$2[aby]\$10\$/); // hash bcrypt de custo 10, como os reais
  });

  it("Feature-031.7: conta suspensa também roda o bcrypt e recusa", async () => {
    user.findUnique.mockResolvedValueOnce({
      id: 9,
      email: "susp@x.com",
      passwordHash: await hashPassword("senha-123456"),
      role: "AUTHOR",
      status: "SUSPENDED",
    });

    const res = await POST(
      makeRequest({ email: "susp@x.com", password: "senha-123456" }),
    );

    expect(res.status).toBe(401);
    expect(verifyPassword).toHaveBeenCalledTimes(1);
  });

  it("campo invisível preenchido não abre sessão", async () => {
    const res = await POST(
      makeRequest({
        email: "novo@escritorio.com",
        password: "senha-temporaria-123", // gitleaks:allow
        website: "http://spam.example",
      }),
    );
    expect(res.status).toBe(401);
    expect(user.findUnique).not.toHaveBeenCalled();
    expect(setSessionCookie).not.toHaveBeenCalled();
  });

  it("com Turnstile configurado, login sem token humano é recusado", async () => {
    process.env.TURNSTILE_SECRET_KEY = "segredo-turnstile-de-teste";
    const res = await POST(
      makeRequest({
        email: "novo@escritorio.com",
        password: "senha-temporaria-123", // gitleaks:allow
      }),
    );
    expect(res.status).toBe(400);
    expect(user.findUnique).not.toHaveBeenCalled();
    expect(setSessionCookie).not.toHaveBeenCalled();
  });
});
