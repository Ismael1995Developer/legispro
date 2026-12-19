/**
 * Feature-074 — `setOwnPasswordAfterOwnerEntry` contra PostgreSQL REAL
 * (TEST_DATABASE_URL; sem a variável a suíte é pulada): só define a senha
 * enquanto a provisória está pendente, encerra sessões antigas, invalida
 * links de definir senha abertos e audita sem a senha.
 */
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  hashPassword: (password: string) => bcrypt.hash(password, 4),
  verifyPassword: (password: string, hash: string) =>
    bcrypt.compare(password, hash),
}));
vi.mock("@/lib/prisma", async () => {
  const { createTestPrisma } = await import("@/lib/test-support/db");
  return { prisma: createTestPrisma() };
});

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { setOwnPasswordAfterOwnerEntry } from "./repository";

describe.skipIf(!isLocalDb)(
  "titular define a senha após a entrada pela LeadForge (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const ids: number[] = [];
    const NEW = "SenhaDoTitular#2026";

    async function makeUser(mustChangePassword: boolean, tag: string) {
      const user = await prisma.user.create({
        data: {
          name: "Titular",
          email: `owner-setpw-${tag}-${suffix}@exemplo.test`,
          passwordHash: await bcrypt.hash(randomUUID(), 4),
          role: "ADMIN",
          status: "ACTIVE",
          active: true,
          mustChangePassword,
        },
      });
      ids.push(user.id);
      return user.id;
    }

    beforeAll(async () => {
      await prisma.$connect();
    });

    afterAll(async () => {
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: ids.map(String) } },
      });
      await prisma.passwordResetCode.deleteMany({
        where: { userId: { in: ids } },
      });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
      await prisma.$disconnect();
    });

    it("define a senha, limpa a pendência, encerra sessões e fecha links abertos", async () => {
      const id = await makeUser(true, "ok");
      await prisma.passwordResetCode.create({
        data: {
          userId: id,
          codeHash: "link:" + "a".repeat(64),
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      });

      const at = await setOwnPasswordAfterOwnerEntry(id, NEW);

      const user = await prisma.user.findUniqueOrThrow({ where: { id } });
      expect(user.mustChangePassword).toBe(false);
      expect(await bcrypt.compare(NEW, user.passwordHash ?? "")).toBe(true);
      expect(user.sessionsInvalidatedAt?.getTime()).toBe(at.getTime());
      expect(
        await prisma.passwordResetCode.count({
          where: { userId: id, usedAt: null },
        }),
      ).toBe(0);
      const audit = await prisma.auditLog.findMany({
        where: { entityId: String(id), action: "PASSWORD_SET_OWNER_ENTRY" },
      });
      expect(audit).toHaveLength(1);
      expect(JSON.stringify(audit)).not.toContain(NEW);
    });

    it("senha já definida: recusa (409) e não muda nada", async () => {
      const id = await makeUser(false, "definida");
      const before = await prisma.user.findUniqueOrThrow({ where: { id } });
      await expect(
        setOwnPasswordAfterOwnerEntry(id, NEW),
      ).rejects.toMatchObject({ status: 409 });
      const after = await prisma.user.findUniqueOrThrow({ where: { id } });
      expect(after.passwordHash).toBe(before.passwordHash);
    });

    it("segunda chamada depois de definir: recusa", async () => {
      const id = await makeUser(true, "duas");
      await setOwnPasswordAfterOwnerEntry(id, NEW);
      await expect(
        setOwnPasswordAfterOwnerEntry(id, "OutraSenha#2026"),
      ).rejects.toMatchObject({ status: 409 });
    });
  },
);
