/**
 * Link de uso único "Definir minha senha" (boas-vindas do titular), contra
 * PostgreSQL REAL (TEST_DATABASE_URL; sem a variável a suíte é pulada).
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
  LINK_HASH_PREFIX,
  RESET_MAX_ATTEMPTS,
  SET_PASSWORD_LINK_TTL_MS,
  confirmPasswordReset,
  confirmSetPasswordLink,
  issueSetPasswordLink,
  requestPasswordReset,
} from "./password-reset";

describe.skipIf(!isLocalDb)(
  "link de uso único para definir a senha (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const email = `link-${suffix}@exemplo.com`;
    const otherEmail = `link-outro-${suffix}@exemplo.com`;
    let userId = 0;
    let otherId = 0;
    const NEW = "SenhaDefinida#2026";

    beforeAll(async () => {
      const hash = await bcrypt.hash(randomUUID(), 4);
      const base = {
        passwordHash: hash,
        role: "AUTHOR" as const,
        status: "ACTIVE" as const,
        active: true,
        mustChangePassword: true,
      };
      userId = (
        await prisma.user.create({ data: { ...base, name: "Titular", email } })
      ).id;
      otherId = (
        await prisma.user.create({
          data: { ...base, name: "Outro", email: otherEmail },
        })
      ).id;
    });

    afterAll(async () => {
      await prisma.auditLog.deleteMany({
        where: { actorId: { in: [userId, otherId] } },
      });
      await prisma.user.deleteMany({
        where: { email: { in: [email, otherEmail] } },
      });
      await prisma.$disconnect();
    });

    async function issue(id = userId, now = new Date()) {
      await prisma.passwordResetCode.deleteMany({ where: { userId: id } });
      return issueSetPasswordLink(prisma, id, now);
    }

    it("grava só o HMAC marcado como link, nunca o token", async () => {
      const token = await issue();
      expect(token).toMatch(/^\d+\.[A-Za-z0-9_-]{43}$/);
      const rows = await prisma.passwordResetCode.findMany({
        where: { userId, usedAt: null },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.codeHash.startsWith(LINK_HASH_PREFIX)).toBe(true);
      expect(rows[0]!.codeHash).not.toContain(token.split(".")[1]);
      expect(
        rows[0]!.expiresAt.getTime() - rows[0]!.createdAt.getTime(),
      ).toBeGreaterThan(SET_PASSWORD_LINK_TTL_MS - 60_000);
    });

    it("define a senha, limpa a troca obrigatória, encerra sessões e é de uso único", async () => {
      const token = await issue();
      expect(
        await confirmSetPasswordLink(prisma, { token, newPassword: NEW }),
      ).toEqual({ ok: true });
      const user = await prisma.user.findUnique({ where: { id: userId } });
      expect(await bcrypt.compare(NEW, user!.passwordHash ?? "")).toBe(true);
      expect(user!.mustChangePassword).toBe(false);
      expect(user!.sessionsInvalidatedAt).not.toBeNull();
      expect(
        await prisma.auditLog.count({
          where: { actorId: userId, action: "PASSWORD_SET_LINK" },
        }),
      ).toBe(1);
      expect(
        await confirmSetPasswordLink(prisma, {
          token,
          newPassword: "OutraSenha#2026",
        }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
    });

    it("token adulterado, de outro usuário, malformado ou vencido é recusado", async () => {
      const token = await issue();
      const [id, secret] = token.split(".") as [string, string];
      const flipped = secret.slice(0, -1) + (secret.endsWith("A") ? "B" : "A");
      const otherToken = await issue(otherId);
      const otherSecret = otherToken.split(".")[1]!;
      for (const bad of [
        `${id}.${flipped}`,
        `${id}.${otherSecret}`,
        `${otherId}.${secret}`,
        secret,
        `${id}.`,
        `0.${secret}`,
        "",
      ]) {
        expect(
          await confirmSetPasswordLink(prisma, {
            token: bad,
            newPassword: NEW,
          }),
        ).toEqual({ ok: false, reason: "INVALID_CODE" });
      }
      const past = new Date(Date.now() - SET_PASSWORD_LINK_TTL_MS - 60_000);
      const expired = await issue(userId, past);
      expect(
        await confirmSetPasswordLink(prisma, {
          token: expired,
          newPassword: NEW,
        }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
    });

    it("tentativas erradas esgotam o link", async () => {
      const token = await issue();
      const [id, secret] = token.split(".") as [string, string];
      const wrong = `${id}.${secret.slice(0, -1)}${secret.endsWith("x") ? "y" : "x"}`;
      for (let i = 0; i < RESET_MAX_ATTEMPTS; i++) {
        await confirmSetPasswordLink(prisma, {
          token: wrong,
          newPassword: NEW,
        });
      }
      expect(
        await confirmSetPasswordLink(prisma, { token, newPassword: NEW }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
    });

    it("senha fraca é recusada sem consumir o link", async () => {
      const token = await issue();
      expect(
        await confirmSetPasswordLink(prisma, { token, newPassword: "curta" }),
      ).toEqual({ ok: false, reason: "WEAK_PASSWORD" });
      expect(
        await confirmSetPasswordLink(prisma, { token, newPassword: NEW }),
      ).toEqual({ ok: true });
    });

    it("código de 6 dígitos não consome nem gasta o link", async () => {
      const token = await issue();
      for (let i = 0; i < RESET_MAX_ATTEMPTS + 1; i++) {
        expect(
          await confirmPasswordReset(prisma, {
            email,
            code: "123456",
            newPassword: NEW,
          }),
        ).toEqual({ ok: false, reason: "INVALID_CODE" });
      }
      expect(
        await confirmSetPasswordLink(prisma, { token, newPassword: NEW }),
      ).toEqual({ ok: true });
    });

    it("pedir o código de recuperação invalida o link; o link não vale como código", async () => {
      const token = await issue();
      const r = await requestPasswordReset(prisma, email);
      expect(r.delivered).toBe(true);
      expect(
        await confirmSetPasswordLink(prisma, { token, newPassword: NEW }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
      if (!r.delivered) return;
      expect(
        await confirmPasswordReset(prisma, {
          email,
          code: r.code,
          newPassword: NEW,
        }),
      ).toEqual({ ok: true });
    });

    it("conta inativa não usa o link", async () => {
      const token = await issue(otherId);
      await prisma.user.update({
        where: { id: otherId },
        data: { status: "INACTIVE", active: false },
      });
      expect(
        await confirmSetPasswordLink(prisma, { token, newPassword: NEW }),
      ).toEqual({ ok: false, reason: "INVALID_CODE" });
    });
  },
);
