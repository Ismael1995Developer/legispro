/**
 * Feature-026.1 — recuperação de senha por código, contra PostgreSQL REAL
 * (TEST_DATABASE_URL; sem a variável a suíte é pulada).
 */
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  hashPassword: (password: string) => bcrypt.hash(password, 4),
}));
vi.mock("@/lib/jwt-secret", () => ({
  getJwtSecret: () => "segredo-de-teste-da-sessao",
}));

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import {
  RESET_CODE_TTL_MS,
  RESET_MAX_ATTEMPTS,
  RESET_MAX_REQUESTS_PER_HOUR,
  confirmPasswordReset,
  hashResetCode,
  requestPasswordReset,
} from "./password-reset";

describe.skipIf(!isLocalDb)(
  "recuperação de senha por código (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const email = `reset-${suffix}@exemplo.com`;
    const inactiveEmail = `reset-off-${suffix}@exemplo.com`;
    let userId = 0;

    beforeAll(async () => {
      const hash = await bcrypt.hash("SenhaAntiga#1", 4);
      const user = await prisma.user.create({
        data: {
          name: "Usuária Teste",
          email,
          passwordHash: hash,
          role: "AUTHOR",
          status: "ACTIVE",
          active: true,
          mustChangePassword: true,
        },
      });
      userId = user.id;
      await prisma.user.create({
        data: {
          name: "Inativa",
          email: inactiveEmail,
          passwordHash: hash,
          role: "AUTHOR",
          status: "INACTIVE",
          active: false,
        },
      });
    });

    afterAll(async () => {
      await prisma.auditLog.deleteMany({ where: { actorId: userId } });
      await prisma.user.deleteMany({
        where: { email: { in: [email, inactiveEmail] } },
      });
      await prisma.$disconnect();
    });

    /** Emite um código. Por padrão zera os pedidos anteriores, para o limite de
     * 3 por hora (testado à parte) não interferir nos demais cenários. */
    async function issue(now = new Date(), reset = true) {
      if (reset)
        await prisma.passwordResetCode.deleteMany({ where: { userId } });
      const r = await requestPasswordReset(prisma, email, now);
      if (!r.delivered) throw new Error("código não emitido");
      return r.code;
    }

    it("conta inexistente ou inativa não recebe código e o resultado não distingue", async () => {
      expect(await requestPasswordReset(prisma, "ninguem@exemplo.com")).toEqual(
        {
          delivered: false,
        },
      );
      expect(await requestPasswordReset(prisma, inactiveEmail)).toEqual({
        delivered: false,
      });
    });

    it("grava só o HMAC do código, nunca o código", async () => {
      const code = await issue();
      const rows = await prisma.passwordResetCode.findMany({
        where: { userId, usedAt: null },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.codeHash).toBe(hashResetCode(code, userId));
      expect(rows[0]!.codeHash).not.toContain(code);
    });

    it("código errado conta tentativa e esgota após o limite; o certo deixa de valer", async () => {
      const code = await issue();
      const wrong = code === "000000" ? "111111" : "000000";
      for (let i = 0; i < RESET_MAX_ATTEMPTS; i++) {
        expect(
          await confirmPasswordReset(prisma, {
            email,
            code: wrong,
            newPassword: "NovaSenha#2026",
          }),
        ).toEqual({ ok: false, reason: "INVALID_CODE" });
      }
      expect(
        await confirmPasswordReset(prisma, {
          email,
          code,
          newPassword: "NovaSenha#2026",
        }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
    });

    it("código vencido é recusado", async () => {
      const past = new Date(Date.now() - RESET_CODE_TTL_MS - 60_000);
      const code = await issue(past);
      expect(
        await confirmPasswordReset(prisma, {
          email,
          code,
          newPassword: "NovaSenha#2026",
        }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
    });

    it("senha fraca é recusada sem consumir o código", async () => {
      const code = await issue();
      expect(
        await confirmPasswordReset(prisma, {
          email,
          code,
          newPassword: "curta",
        }),
      ).toEqual({ ok: false, reason: "WEAK_PASSWORD" });
      const row = await prisma.passwordResetCode.findFirst({
        where: { userId, usedAt: null },
      });
      expect(row).not.toBeNull();
    });

    it("código certo troca a senha, encerra sessões, limpa a troca obrigatória e é de uso único", async () => {
      const code = await issue();
      const before = new Date();
      expect(
        await confirmPasswordReset(prisma, {
          email: email.toUpperCase(),
          code,
          newPassword: "NovaSenha#2026",
        }),
      ).toEqual({ ok: true });

      const user = await prisma.user.findUnique({ where: { id: userId } });
      expect(
        await bcrypt.compare("NovaSenha#2026", user!.passwordHash ?? ""),
      ).toBe(true);
      expect(user!.mustChangePassword).toBe(false);
      expect(user!.sessionsInvalidatedAt!.getTime()).toBeGreaterThanOrEqual(
        before.getTime() - 5_000,
      );
      expect(
        await prisma.auditLog.count({
          where: { actorId: userId, action: "PASSWORD_RESET_CODE" },
        }),
      ).toBe(1);

      expect(
        await confirmPasswordReset(prisma, {
          email,
          code,
          newPassword: "OutraSenha#2026",
        }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
    });

    it("pedido novo invalida o anterior e há limite de pedidos por hora", async () => {
      await prisma.passwordResetCode.deleteMany({ where: { userId } });
      const first = await issue();
      const second = await issue(new Date(), false);
      expect(
        await confirmPasswordReset(prisma, {
          email,
          code: first,
          newPassword: "NovaSenha#2026",
        }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
      // Já são 2 pedidos na hora; o 3º passa e o 4º é barrado.
      await issue(new Date(), false);
      expect(await requestPasswordReset(prisma, email)).toEqual({
        delivered: false,
      });
      expect(RESET_MAX_REQUESTS_PER_HOUR).toBe(3);
      void second;
    });
  },
);
