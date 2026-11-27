/**
 * SEC-007 (docs/reliability/SECURITY.md) — logout revoga o token no
 * servidor. Banco de teste real; cookies simulados (next/headers).
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import jwt from "jsonwebtoken";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      jar.has(name) ? { value: jar.get(name) } : undefined,
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  })),
}));

const SECRET = "segredo-de-teste-sec-007-32-bytes-ou-mais";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "SEC-007 — logout revoga o token (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    let userId: number;
    const email = `sec007-${Date.now()}@example.test`;
    let auth: typeof import("@/lib/auth");
    let POST: typeof import("./route").POST;

    beforeAll(async () => {
      process.env.JWT_SECRET = SECRET;
      auth = await import("@/lib/auth");
      POST = (await import("./route")).POST;
      userId = (
        await prisma.user.create({
          data: { name: "SEC-007", email, passwordHash: "x", status: "ACTIVE" },
          select: { id: true },
        })
      ).id;
    });

    beforeEach(async () => {
      jar.clear();
      await prisma.user.update({
        where: { id: userId },
        data: { sessionsInvalidatedAt: null },
      });
    });

    afterAll(async () => {
      await prisma.sessionRevocation.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
      await prisma.$disconnect();
    });

    const tokenFor = () => auth.signToken({ userId, email, role: "AUTHOR" });
    async function currentUserWith(token: string) {
      jar.set("blog_session", token);
      return auth.getCurrentUser();
    }

    it("depois do logout, uma CÓPIA do token não entra mais", async () => {
      const token = tokenFor();
      expect(await currentUserWith(token)).toMatchObject({ id: userId });

      jar.set("blog_session", token);
      expect((await POST()).status).toBe(200);
      expect(jar.has("blog_session")).toBe(false);

      // Quem guardou o token (outro navegador, cópia) é recusado.
      expect(await currentUserWith(token)).toBeNull();
    });

    it("revoga só ESTA sessão: o outro dispositivo continua logado", async () => {
      const deviceA = tokenFor();
      const deviceB = tokenFor();

      jar.set("blog_session", deviceA);
      await POST();

      expect(await currentUserWith(deviceA)).toBeNull();
      expect(await currentUserWith(deviceB)).toMatchObject({ id: userId });
    });

    it("token legado (sem jti): logout derruba todas as sessões do usuário", async () => {
      const legacy = jwt.sign({ userId, email, role: "AUTHOR" }, SECRET, {
        expiresIn: 600,
      });
      const other = tokenFor();
      // Emitido no segundo anterior: a revogação geral é mais nova que ele.
      await new Promise((r) => setTimeout(r, 1100));

      jar.set("blog_session", legacy);
      await POST();

      expect(await currentUserWith(legacy)).toBeNull();
      expect(await currentUserWith(other)).toBeNull();
    });

    it("revogações vencidas são apagadas no próximo logout", async () => {
      await prisma.sessionRevocation.create({
        data: {
          jti: `vencida-${Date.now()}`,
          userId,
          expiresAt: new Date(Date.now() - 60_000),
        },
      });
      jar.set("blog_session", tokenFor());
      await POST();
      expect(
        await prisma.sessionRevocation.count({
          where: { userId, expiresAt: { lt: new Date() } },
        }),
      ).toBe(0);
    });
  },
);
