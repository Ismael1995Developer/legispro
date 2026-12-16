/**
 * Feature-049 (LeadForge, ECA Digital) — completar a maioridade de conta
 * antiga, contra PostgreSQL REAL (TEST_DATABASE_URL; sem a variável a suíte
 * é pulada): declarar, repetir, data travada, menor suspenso com auditoria.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: { db: { url: process.env.TEST_DATABASE_URL ?? "" } },
    }),
  };
});

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { ADULT_DECLARATION_VERSION } from "./age";
import { completeAdultDeclaration } from "./adult-declaration";

const NOW = new Date("2026-11-23T15:00:00Z");

describe.skipIf(!isLocalDb)(
  "completar maioridade (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const tenantId = `adult-${suffix}`;
    const userIds: number[] = [];

    async function pessoa(kind: "HUMAN" | "AI" = "HUMAN") {
      const u = await prisma.user.create({
        data: {
          name: "Pessoa Legada",
          email: `adult-${randomUUID()}@exemplo.com`,
          passwordHash: "x",
          status: "ACTIVE",
          kind,
        },
      });
      userIds.push(u.id);
      await prisma.tenantMembership.create({
        data: { tenantId, userId: u.id, role: "member", active: true },
      });
      return u;
    }

    beforeAll(async () => {
      await prisma.tenant.create({
        data: { id: tenantId, slug: tenantId, name: tenantId },
      });
    });

    afterAll(async () => {
      await prisma.auditLog.deleteMany({
        where: { entityType: "User", entityId: { in: userIds.map(String) } },
      });
      await prisma.tenantMembership.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.$disconnect();
    });

    it("adulto: grava data, momento e versão; repetir não muda nada", async () => {
      const u = await pessoa();
      expect(
        await completeAdultDeclaration({
          userId: u.id,
          birthDate: "1990-05-07",
          now: NOW,
        }),
      ).toEqual({ outcome: "declared" });
      const gravado = await prisma.user.findUniqueOrThrow({
        where: { id: u.id },
      });
      expect(gravado.birthDate?.toISOString()).toBe("1990-05-07T00:00:00.000Z");
      expect(gravado.adultDeclaredAt?.toISOString()).toBe(NOW.toISOString());
      expect(gravado.adultDeclarationVersion).toBe(ADULT_DECLARATION_VERSION);
      expect(
        (
          await completeAdultDeclaration({
            userId: u.id,
            birthDate: "1991-01-01",
            now: NOW,
          })
        ).outcome,
      ).toBe("already_declared");
    });

    it("Feature-074: sem data, grava só a declaração; nada presume a idade", async () => {
      const u = await pessoa();
      for (const birthDate of [undefined, ""]) {
        const r = await completeAdultDeclaration({
          userId: u.id,
          birthDate,
          now: NOW,
        });
        expect(["declared", "already_declared"]).toContain(r.outcome);
      }
      const gravado = await prisma.user.findUniqueOrThrow({
        where: { id: u.id },
      });
      expect(gravado.birthDate).toBeNull();
      expect(gravado.adultDeclaredAt?.toISOString()).toBe(NOW.toISOString());
      expect(gravado.adultDeclarationVersion).toBe(ADULT_DECLARATION_VERSION);
      expect(gravado.status).toBe("ACTIVE");
    });

    it("menor de 18: suspenso, sessões revogadas, data travada e auditoria sem a data", async () => {
      const u = await pessoa();
      const r = await completeAdultDeclaration({
        userId: u.id,
        birthDate: "2015-01-01",
        now: NOW,
      });
      expect(r.outcome).toBe("blocked");
      const gravado = await prisma.user.findUniqueOrThrow({
        where: { id: u.id },
      });
      expect(gravado.status).toBe("SUSPENDED");
      expect(gravado.active).toBe(false);
      expect(gravado.sessionsInvalidatedAt?.toISOString()).toBe(
        NOW.toISOString(),
      );
      expect(gravado.adultDeclaredAt).toBeNull();
      const trilha = await prisma.auditLog.findMany({
        where: { entityType: "User", entityId: String(u.id) },
      });
      expect(trilha).toHaveLength(1);
      expect(trilha[0].action).toBe("USER_BLOCKED_UNDERAGE");
      expect(trilha[0].tenantId).toBe(tenantId);
      expect(JSON.stringify(trilha[0].changes)).not.toContain("2015");

      // Conta suspensa não declara de novo com outra data.
      expect(
        (
          await completeAdultDeclaration({
            userId: u.id,
            birthDate: "1990-05-07",
            now: NOW,
          })
        ).outcome,
      ).toBe("invalid");
    });

    it("data já registrada não é trocada; data inválida e IA não gravam", async () => {
      const u = await pessoa();
      await prisma.user.update({
        where: { id: u.id },
        data: { birthDate: new Date("1980-03-03T00:00:00Z") },
      });
      expect(
        (
          await completeAdultDeclaration({
            userId: u.id,
            birthDate: "1990-05-07",
            now: NOW,
          })
        ).outcome,
      ).toBe("conflict");
      expect(
        (
          await completeAdultDeclaration({
            userId: u.id,
            birthDate: "1990-02-30",
            now: NOW,
          })
        ).outcome,
      ).toBe("invalid");
      const ia = await pessoa("AI");
      expect(
        (
          await completeAdultDeclaration({
            userId: ia.id,
            birthDate: "1990-05-07",
            now: NOW,
          })
        ).outcome,
      ).toBe("invalid");
    });
  },
);
