/**
 * BUG-014 (docs/reliability/BUGS.md) — a ação "Protocolar inicial" criada ao
 * assinar o contrato também aparece na agenda (regra do espelho ação→agenda),
 * na mesma transação e sem duplicar em reenvio. Banco de teste real.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { createTestStage } from "@/lib/test-support/stages";
import { signContract } from "./repository";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "BUG-014 — contrato espelha o prazo da ação na agenda (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const TENANT = `test-bug014-${Date.now()}`;
    let clientId: number;
    let actorId: number;

    beforeAll(async () => {
      await prisma.tenant.create({
        data: { id: TENANT, slug: TENANT, name: TENANT },
      });
      await createTestStage(prisma, {
        tenantId: TENANT,
        key: "PROTOCOLAR_INICIAL",
        name: "Protocolar inicial",
      });
      clientId = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente", tenantId: TENANT },
        })
      ).id;
      actorId = (
        await prisma.user.create({
          data: {
            name: "Ator",
            email: `ator-${TENANT}@example.test`,
            passwordHash: "x",
          },
        })
      ).id;
    });

    afterAll(async () => {
      const t = { tenantId: TENANT };
      await prisma.entityReminder.deleteMany({ where: t });
      await prisma.legalActionStageHistory.deleteMany({ where: { action: t } });
      await prisma.agendaEvent.deleteMany({ where: t });
      await prisma.legalAction.deleteMany({ where: t });
      await prisma.process.deleteMany({ where: t });
      await prisma.contract.deleteMany({ where: t });
      await prisma.auditLog.deleteMany({ where: { actorId } });
      await prisma.client.deleteMany({ where: t });
      await prisma.legalActionStage.deleteMany({ where: t });
      await prisma.legalActionPipeline.deleteMany({ where: t });
      await prisma.user.deleteMany({ where: { id: actorId } });
      await prisma.tenant.deleteMany({ where: { id: TENANT } });
      await prisma.$disconnect();
    });

    it("assinar cria o evento de prazo ligado à ação; reenvio não duplica", async () => {
      const key = randomUUID();
      const input = {
        clientId,
        area: "civil",
        priority: "normal",
        signedAt: "2026-11-20",
        reminderDays: 7,
        requestKey: key,
      } as never;

      await signContract(input, TENANT, actorId);
      await signContract(input, TENANT, actorId);

      const actions = await prisma.legalAction.findMany({
        where: { tenantId: TENANT, contract: { requestKey: key } },
        select: { id: true, dueDate: true },
      });
      expect(actions).toHaveLength(1);
      const events = await prisma.agendaEvent.findMany({
        where: { legalActionId: actions[0].id },
        select: { category: true, start: true, tenantId: true },
      });
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ category: "PRAZO", tenantId: TENANT });
      expect(events[0].start.getTime()).toBe(actions[0].dueDate!.getTime());
    });
  },
);
