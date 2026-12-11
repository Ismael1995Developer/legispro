/**
 * SEC-005 (docs/reliability/SECURITY.md) — o login não revela quem tem
 * conta e não deixa um terceiro bloquear a conta de outra pessoa.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { hashPassword } from "@/lib/auth";

const mail = vi.hoisted(() => ({
  requestPasswordReset: vi.fn(),
  confirmLoginUnlock: vi.fn(),
  sendTemplatedEmail: vi.fn(),
}));
vi.mock("@/lib/auth/password-reset", () => ({
  RESET_CODE_TTL_MS: 15 * 60 * 1000,
  requestPasswordReset: mail.requestPasswordReset,
  confirmLoginUnlock: mail.confirmLoginUnlock,
}));
vi.mock("@/lib/email/send-template", () => ({
  sendTemplatedEmail: mail.sendTemplatedEmail,
}));
vi.mock("@/lib/email/templates/login-unlock-code", () => ({
  LoginUnlockCodeEmail: () => null,
}));

const user = vi.hoisted(() => ({ findUnique: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user } }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }),
}));
vi.mock("@/lib/platform/access-block", async (orig) => ({
  ...(await orig<typeof import("@/lib/platform/access-block")>()),
  accessBlockForUser: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/lib/tenant/context", () => ({
  resolveTenantContext: vi.fn().mockResolvedValue(null),
  setActiveTenantCookie: vi.fn(),
}));
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return { ...actual, setSessionCookie: vi.fn().mockResolvedValue(undefined) };
});

const { POST } = await import("./route");
const { resetLoginLocksForTests } = await import("@/lib/auth/login-lock");
const { resetRateLimitForTests } = await import("@/lib/rate-limit");

const EXISTING = "dona@escritorio.test";
const MISSING = "ninguem@escritorio.test";
let passwordHash: string;

function post(body: Record<string, unknown>, ip: string) {
  return POST(
    new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );
}
async function snapshot(res: Response) {
  return { status: res.status, body: await res.json() };
}

describe("SEC-005 — login sem enumeração e sem bloqueio de terceiros", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
    delete process.env.TURNSTILE_SECRET_KEY;
    resetLoginLocksForTests();
    resetRateLimitForTests();
    passwordHash ??= await hashPassword("senha-certa-123");
    user.update.mockResolvedValue({});
    user.findUnique.mockImplementation(
      async ({ where }: { where: { email: string } }) =>
        where.email === EXISTING
          ? {
              id: 9,
              email: EXISTING,
              name: "Dona",
              passwordHash,
              role: "ADMIN",
              status: "ACTIVE",
            }
          : null,
    );
    mail.requestPasswordReset.mockResolvedValue({
      delivered: true,
      email: EXISTING,
      name: "Dona",
      code: "123456",
    });
    mail.sendTemplatedEmail.mockResolvedValue({ sent: true, messageId: "1" });
  });

  it("conta existente e inexistente: respostas IDÊNTICAS a cada tentativa errada", async () => {
    for (let attempt = 1; attempt <= 4; attempt++) {
      const a = await snapshot(
        await post({ email: EXISTING, password: "x" }, "203.0.113.5"),
      );
      const b = await snapshot(
        await post({ email: MISSING, password: "x" }, "203.0.113.5"),
      );
      expect(b).toEqual(a);
      if (attempt >= 3) expect(a.body.locked).toBe(true);
    }
    // Pedir reenvio e mandar código, com senha errada: também idênticos.
    for (const extra of [{ resendCode: true }, { unlockCode: "000000" }]) {
      const a = await snapshot(
        await post({ email: EXISTING, password: "x", ...extra }, "203.0.113.5"),
      );
      const b = await snapshot(
        await post({ email: MISSING, password: "x", ...extra }, "203.0.113.5"),
      );
      expect(b).toEqual(a);
    }
  });

  it("o atacante trava SÓ o próprio IP: a dona entra normalmente de outro IP", async () => {
    for (let i = 0; i < 3; i++) {
      await post({ email: EXISTING, password: "chute" }, "203.0.113.66");
    }
    const victim = await post(
      { email: EXISTING, password: "senha-certa-123" },
      "198.51.100.30",
    );
    expect(victim.status).toBe(200);
    expect(mail.confirmLoginUnlock).not.toHaveBeenCalled();
  });

  it("no IP que errou, nem a senha certa entra sem o código", async () => {
    for (let i = 0; i < 3; i++) {
      await post({ email: EXISTING, password: "chute" }, "203.0.113.66");
    }
    const res = await snapshot(
      await post(
        { email: EXISTING, password: "senha-certa-123" },
        "203.0.113.66",
      ),
    );
    expect(res).toMatchObject({ status: 401, body: { locked: true } });
  });

  it("a resposta da trava não espera o SMTP (tempo não depende de a conta existir)", async () => {
    // SMTP que nunca responde: a resposta precisa sair mesmo assim.
    mail.sendTemplatedEmail.mockImplementation(() => new Promise(() => {}));
    for (let i = 0; i < 2; i++) {
      await post({ email: EXISTING, password: "x" }, "203.0.113.7");
    }
    const res = await post({ email: EXISTING, password: "x" }, "203.0.113.7");
    expect(res.status).toBe(401);
    expect((await res.json()).locked).toBe(true);
  });
});
