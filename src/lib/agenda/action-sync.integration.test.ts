/**
 * BUG-003 / BUG-004 (docs/reliability/BUGS.md) — espelho ação→agenda, contra
 * o banco de teste:
 *   - BUG-003: espelhar a mesma ação ao mesmo tempo cria UM evento e nenhuma
 *     chamada falha (antes: busca-e-cria → P2002 → 500);
 *   - BUG-004: se a transação do chamador desfaz, os lembretes do evento NÃO
 *     ficam cancelados (antes: `cancelReminders` gravava fora da transação).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { createTestStage } from "@/lib/test-support/stages";
import { mirrorLegalActionOnAgenda } from "./action-sync";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "BUG-003/004 — espelho ação→agenda (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const suffix = `bug003-${Date.now()}`;
    const TENANT = `test-${suffix}`;
    let stageId: number;
    let clientId: number;

    beforeAll(async () => {
      await prisma.tenant.create({
        data: { id: TENANT, slug: TENANT, name: TENANT },
      });
      const stage = await createTestStage(prisma, {
        tenantId: TENANT,
        key: "NOVA",
        name: "Nova",
      });
      stageId = stage.id;
      clientId = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente", tenantId: TENANT },
        })
      ).id;
    });

    afterAll(async () => {
      await prisma.reminder.deleteMany({
        where: { agendaEvent: { tenantId: TENANT } },
      });
      await prisma.agendaEvent.deleteMany({ where: { tenantId: TENANT } });
      await prisma.legalAction.deleteMany({ where: { tenantId: TENANT } });
      await prisma.client.deleteMany({ where: { tenantId: TENANT } });
      await prisma.legalActionStage.deleteMany({ where: { tenantId: TENANT } });
      await prisma.legalActionPipeline.deleteMany({
        where: { tenantId: TENANT },
      });
      await prisma.tenant.deleteMany({ where: { id: TENANT } });
      await prisma.$disconnect();
    });

    const newAction = () =>
      prisma.legalAction.create({
        data: {
          title: "Ação com prazo",
          actionType: "Prazo",
          tenantId: TENANT,
          clientId,
          stageId,
          dueDate: new Date(Date.now() + 5 * 86_400_000),
        },
        select: { id: true },
      });

    it("BUG-003: 6 espelhamentos simultâneos da mesma ação → 1 evento, nenhum erro", async () => {
      const action = await newAction();
      const results = await Promise.allSettled(
        Array.from({ length: 6 }, () =>
          mirrorLegalActionOnAgenda(action.id, TENANT),
        ),
      );

      expect(results.filter((r) => r.status === "rejected")).toEqual([]);
      expect(
        await prisma.agendaEvent.count({ where: { legalActionId: action.id } }),
      ).toBe(1);
    });

    it("BUG-004: rollback do chamador não deixa lembrete cancelado", async () => {
      const action = await newAction();
      await mirrorLegalActionOnAgenda(action.id, TENANT);
      const event = await prisma.agendaEvent.findUniqueOrThrow({
        where: { legalActionId: action.id },
      });
      const reminder = await prisma.reminder.create({
        data: {
          agendaEventId: event.id,
          offsetMinutes: 60,
          scheduledFor: new Date(Date.now() + 86_400_000),
          status: "PENDING",
        },
      });

      // Prazo removido: o espelho cancela o evento e os lembretes... mas a
      // transação do chamador falha depois e tudo tem de voltar.
      await prisma.legalAction.update({
        where: { id: action.id },
        data: { dueDate: null },
      });
      await expect(
        prisma.$transaction(async (tx) => {
          await mirrorLegalActionOnAgenda(action.id, TENANT, tx);
          throw new Error("falha depois do espelho");
        }),
      ).rejects.toThrow("falha depois do espelho");

      const after = await prisma.agendaEvent.findUniqueOrThrow({
        where: { id: event.id },
      });
      const rem = await prisma.reminder.findUniqueOrThrow({
        where: { id: reminder.id },
      });
      expect(after.status).not.toBe("CANCELADO");
      expect(rem.status).toBe("PENDING");
    });
  },
);
