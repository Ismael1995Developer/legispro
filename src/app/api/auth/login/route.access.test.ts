import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { hashPassword } from "@/lib/auth";

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), update: vi.fn() },
  tenantMembership: { findMany: vi.fn() },
}));
const session = vi.hoisted(() => ({ setSessionCookie: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }),
}));
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    setSessionCookie: session.setSessionCookie.mockResolvedValue(undefined),
  };
});

const { POST } = await import("./route");

const request = (password: string, ip: string) =>
  new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ email: "titular@escritorio.test", password }),
  });

beforeEach(async () => {
  vi.clearAllMocks();
  process.env.JWT_SECRET = "segredo-de-teste-32-bytes-ou-mais";
  delete process.env.TURNSTILE_SECRET_KEY;
  process.env.LEADFORGE_PLANO_URL = "https://lf.test/conta/plano";
  db.user.update.mockResolvedValue({});
  db.user.findUnique.mockResolvedValue({
    id: 7,
    email: "titular@escritorio.test",
    passwordHash: await hashPassword("senha-correta-123"),
    role: "ADMIN",
    status: "ACTIVE",
  });
});

describe("login × acesso do escritório (048.6)", () => {
  it("reembolso: 403 com a mensagem de conta suspensa, sem sessão e sem gravar login", async () => {
    db.tenantMembership.findMany.mockResolvedValue([
      { tenant: { accessBlock: "refund" } },
    ]);
    const res = await POST(request("senha-correta-123", "10.0.0.1"));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("ACCOUNT_SUSPENDED_REFUND");
    expect(body.error).toMatch(/Conta suspensa/);
    expect(body.error).toMatch(/dados estão preservados/);
    expect(body.planoUrl).toBe("https://lf.test/conta/plano");
    expect(session.setSessionCookie).not.toHaveBeenCalled();
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("contratação pendente: pede para concluir a contratação", async () => {
    db.tenantMembership.findMany.mockResolvedValue([
      { tenant: { accessBlock: "awaiting_payment" } },
    ]);
    const res = await POST(request("senha-correta-123", "10.0.0.2"));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("AWAITING_PAYMENT");
    expect(body.error).toMatch(/Conclua a contratação/);
  });

  it("senha errada continua sendo 401 genérico: o bloqueio não vira oráculo", async () => {
    db.tenantMembership.findMany.mockResolvedValue([
      { tenant: { accessBlock: "refund" } },
    ]);
    const res = await POST(request("senha-errada", "10.0.0.3"));
    expect(res.status).toBe(401);
    expect(JSON.stringify(await res.json())).not.toMatch(/suspensa|Conclua/);
  });

  it("escritório liberado (ou pessoa com outro escritório liberado) entra normalmente", async () => {
    db.tenantMembership.findMany.mockResolvedValue([
      { tenant: { accessBlock: null } },
    ]);
    expect((await POST(request("senha-correta-123", "10.0.0.4"))).status).toBe(
      200,
    );
    db.tenantMembership.findMany.mockResolvedValue([
      { tenant: { accessBlock: "refund" } },
      { tenant: { accessBlock: null } },
    ]);
    expect((await POST(request("senha-correta-123", "10.0.0.5"))).status).toBe(
      200,
    );
    expect(session.setSessionCookie).toHaveBeenCalledTimes(2);
  });
});
