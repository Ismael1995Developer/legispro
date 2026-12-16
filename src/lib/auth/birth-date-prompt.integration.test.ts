/**
 * Feature-074 (LeadForge) — lembrete opcional da data de nascimento contra
 * PostgreSQL REAL (TEST_DATABASE_URL; sem a variável a suíte é pulada).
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
import {
  answerBirthDatePrompt,
  birthDatePromptDue,
  closeBirthDatePromptKnownByEmail,
  markBirthDatePromptShown,
  reserveBirthDatePrompt,
  setPromptReleaseForTests,
} from "./birth-date-prompt-repository";

const H = 60 * 60 * 1000;
const T0 = new Date("2026-12-16T13:00:00.000Z");
const at = (hours: number) => new Date(T0.getTime() + hours * H);

describe.skipIf(!isLocalDb)(
  "lembrete da data de nascimento (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const tenantId = `bdp-${suffix}`;
    const userIds: number[] = [];

    async function pessoa(createdAt = T0) {
      const u = await prisma.user.create({
        data: {
          name: "Pessoa Exemplo",
          email: `bdp-${randomUUID()}@exemplo.com`,
          passwordHash: "x",
          status: "ACTIVE",
          kind: "HUMAN",
          adultDeclaredAt: createdAt,
          createdAt,
        },
      });
      userIds.push(u.id);
      await prisma.tenantMembership.create({
        data: { tenantId, userId: u.id, role: "member", active: true },
      });
      return { ...u, v: { userId: u.id, support: false } };
    }

    async function exibir(v: { userId: number; support: boolean }, now: Date) {
      const token = await reserveBirthDatePrompt(v, now);
      expect(token).toBeTruthy();
      expect(await markBirthDatePromptShown(v, token!, now)).toBe(true);
      return token!;
    }

    beforeAll(async () => {
      // Liberado em T0 (relógio controlado).
      setPromptReleaseForTests(T0);
      await prisma.tenant.create({
        data: { id: tenantId, slug: tenantId, name: tenantId },
      });
    });

    afterAll(async () => {
      setPromptReleaseForTests(null);
      await prisma.auditLog.deleteMany({
        where: { entityType: "User", entityId: { in: userIds.map(String) } },
      });
      await prisma.birthDatePrompt.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.tenantMembership.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.$disconnect();
    });

    it("48 h, depois 96 h e 144 h; sem 4ª exibição; ler não consome", async () => {
      const p = await pessoa();
      expect(await birthDatePromptDue(p.v, at(1))).toBe(false);
      expect(await birthDatePromptDue(p.v, at(47.99))).toBe(false);
      expect(await birthDatePromptDue(p.v, at(48))).toBe(true);
      expect(await birthDatePromptDue(p.v, at(48))).toBe(true);
      await exibir(p.v, at(48));
      expect(
        await answerBirthDatePrompt(p.v, { acao: "depois" }, at(48)),
      ).toEqual({ outcome: "deferred" });
      expect(await reserveBirthDatePrompt(p.v, at(95))).toBeNull();
      await exibir(p.v, at(96));
      await answerBirthDatePrompt(p.v, { acao: "depois" }, at(96));
      await exibir(p.v, at(144));
      expect(
        await answerBirthDatePrompt(p.v, { acao: "depois" }, at(144)),
      ).toEqual({ outcome: "closed" });
      expect(await reserveBirthDatePrompt(p.v, at(500))).toBeNull();
      const row = await prisma.birthDatePrompt.findUniqueOrThrow({
        where: { userId: p.id },
      });
      expect(row).toMatchObject({ shownCount: 3, closedReason: "max" });
    });

    it("duas abas ao mesmo tempo: só uma reserva; exibição conta uma vez", async () => {
      const p = await pessoa();
      await birthDatePromptDue(p.v, at(1));
      const tokens = await Promise.all([
        reserveBirthDatePrompt(p.v, at(48)),
        reserveBirthDatePrompt(p.v, at(48)),
      ]);
      expect(tokens.filter(Boolean)).toHaveLength(1);
      const token = tokens.find(Boolean)!;
      expect(await markBirthDatePromptShown(p.v, token, at(48))).toBe(true);
      expect(await markBirthDatePromptShown(p.v, token, at(48))).toBe(false);
      const row = await prisma.birthDatePrompt.findUniqueOrThrow({
        where: { userId: p.id },
      });
      expect(row.shownCount).toBe(1);
    });

    it("recarregar antes de aparecer não gasta tentativa (reserva vence em 2 min)", async () => {
      const p = await pessoa();
      await birthDatePromptDue(p.v, at(1));
      expect(await reserveBirthDatePrompt(p.v, at(48))).toBeTruthy();
      expect(await reserveBirthDatePrompt(p.v, at(48.01))).toBeNull();
      expect(await reserveBirthDatePrompt(p.v, at(48.04))).toBeTruthy();
      const row = await prisma.birthDatePrompt.findUniqueOrThrow({
        where: { userId: p.id },
      });
      expect(row.shownCount).toBe(0);
    });

    it("'Prefiro não informar' encerra para sempre", async () => {
      const p = await pessoa();
      await birthDatePromptDue(p.v, at(1));
      await exibir(p.v, at(48));
      expect(
        await answerBirthDatePrompt(p.v, { acao: "recusar" }, at(48)),
      ).toEqual({ outcome: "declined" });
      expect(await birthDatePromptDue(p.v, at(1000))).toBe(false);
    });

    it("salvar: valida no servidor; inválida/futura/29-02 não mudam nada; válida encerra", async () => {
      const p = await pessoa();
      await birthDatePromptDue(p.v, at(1));
      await exibir(p.v, at(48));
      for (const data of ["1990-02-29", "2030-01-01", "abc"]) {
        expect(
          (await answerBirthDatePrompt(p.v, { acao: "salvar", data }, at(48)))
            .outcome,
        ).toBe("invalid");
      }
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: p.id } }))
          .birthDate,
      ).toBeNull();
      expect(
        await answerBirthDatePrompt(
          p.v,
          { acao: "salvar", data: "1992-02-29" },
          at(48),
        ),
      ).toEqual({ outcome: "saved" });
      const u = await prisma.user.findUniqueOrThrow({ where: { id: p.id } });
      expect(u.birthDate?.toISOString().slice(0, 10)).toBe("1992-02-29");
      const row = await prisma.birthDatePrompt.findUniqueOrThrow({
        where: { userId: p.id },
      });
      expect(row.closedReason).toBe("saved");
    });

    it("menor de 18 pelo lembrete: suspenso, auditoria sem a data", async () => {
      const p = await pessoa();
      await birthDatePromptDue(p.v, at(1));
      await exibir(p.v, at(48));
      const r = await answerBirthDatePrompt(
        p.v,
        { acao: "salvar", data: "2015-06-01" },
        at(48),
      );
      expect(r.outcome).toBe("blocked");
      const u = await prisma.user.findUniqueOrThrow({ where: { id: p.id } });
      expect(u.status).toBe("SUSPENDED");
      const trilha = await prisma.auditLog.findMany({
        where: { entityType: "User", entityId: String(p.id) },
      });
      expect(trilha.map((t) => t.action)).toEqual(["USER_BLOCKED_UNDERAGE"]);
      expect(JSON.stringify(trilha[0]!.changes)).not.toContain("2015");
    });

    it("conta antiga: 48 h depois da liberação; data já existente fecha com known", async () => {
      const antiga = await pessoa(new Date("2025-01-01T00:00:00.000Z"));
      expect(await birthDatePromptDue(antiga.v, at(0))).toBe(false);
      expect(await birthDatePromptDue(antiga.v, at(48))).toBe(true);

      const comData = await pessoa();
      await prisma.user.update({
        where: { id: comData.id },
        data: { birthDate: new Date("1990-05-07T00:00:00Z") },
      });
      expect(await birthDatePromptDue(comData.v, at(100))).toBe(false);
      expect(
        (
          await prisma.birthDatePrompt.findUniqueOrThrow({
            where: { userId: comData.id },
          })
        ).closedReason,
      ).toBe("known");
    });

    it("a LeadForge conhece a data (ponte): encerra sem copiar a data", async () => {
      const p = await pessoa();
      await closeBirthDatePromptKnownByEmail(p.email.toUpperCase(), at(1));
      expect(await birthDatePromptDue(p.v, at(100))).toBe(false);
      const u = await prisma.user.findUniqueOrThrow({ where: { id: p.id } });
      expect(u.birthDate).toBeNull();
    });

    it("modo suporte: não mostra nem grava", async () => {
      const p = await pessoa();
      const v = { userId: p.id, support: true };
      expect(await birthDatePromptDue(v, at(100))).toBe(false);
      expect(await reserveBirthDatePrompt(v, at(100))).toBeNull();
      expect(
        await prisma.birthDatePrompt.count({ where: { userId: p.id } }),
      ).toBe(0);
    });
  },
);
