/**
 * "Prazo cumprido" no card de Ações: numa única transação a ação avança de
 * etapa, o prazo sai do card e o compromisso da Agenda fica CONCLUÍDO (não
 * cancelado). Conflito, ação sem prazo ou já encerrada não mexem em nada.
 * Banco de teste real.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { createTestStage } from "@/lib/test-support/stages";
import { createLegalAction, LegalActionError } from "./repository";
import { fulfillLegalActionDue } from "./fulfill-due";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "cumprir prazo pelo card (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const TENANT = `test-cumprir-${Date.now()}`;
    const OTHER = `${TENANT}-outro`;
    let clientId: number;
    let actorId: number;
    const stage: Record<string, number> = {};

    beforeAll(async () => {
      for (const id of [TENANT, OTHER]) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
      for (const [key, sortOrder] of [
        ["NOVA", 10],
        ["ANALISE", 20],
        ["CONCLUIDA", 90],
        ["CANCELADA", 100],
      ] as const) {
        stage[key] = (
          await createTestStage(prisma, {
            tenantId: TENANT,
            key,
            name: key,
            sortOrder,
          })
        ).id;
      }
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
      const t = { tenantId: { in: [TENANT, OTHER] } };
      await prisma.agendaEvent.deleteMany({ where: t });
      await prisma.legalActionStageHistory.deleteMany({ where: { action: t } });
      await prisma.auditLog.deleteMany({ where: { actorId } });
      await prisma.legalAction.deleteMany({ where: t });
      await prisma.client.deleteMany({ where: t });
      await prisma.legalActionStage.deleteMany({ where: t });
      await prisma.legalActionPipeline.deleteMany({ where: t });
      await prisma.user.deleteMany({ where: { id: actorId } });
      await prisma.tenant.deleteMany({
        where: { id: { in: [TENANT, OTHER] } },
      });
      await prisma.$disconnect();
    });

    const newAction = (
      title: string,
      stageId = stage.NOVA,
      dueDate: string | null = "2026-12-21",
    ) =>
      createLegalAction(
        {
          title,
          actionType: "Prazo",
          clientId,
          stageId,
          priority: "normal",
          dueDate,
          checklist: [],
          documentIds: [],
        } as never,
        TENANT,
        actorId,
      );

    const snapshot = async (id: number) => ({
      action: await prisma.legalAction.findUniqueOrThrow({
        where: { id },
        select: { stageId: true, dueDate: true },
      }),
      events: await prisma.agendaEvent.findMany({
        where: { legalActionId: id },
        select: { status: true },
      }),
      history: await prisma.legalActionStageHistory.findMany({
        where: { actionId: id },
        orderBy: { id: "asc" },
        select: { fromStageId: true, toStageId: true },
      }),
    });

    it("avança para a próxima etapa, tira o prazo e conclui o compromisso", async () => {
      const created = await newAction("cumprir");
      const before = await prisma.agendaEvent.findMany({
        where: { legalActionId: created.id },
        select: { status: true },
      });
      expect(before).toHaveLength(1);

      const result = await fulfillLegalActionDue(
        created.id,
        TENANT,
        actorId,
        stage.NOVA,
      );

      expect(result.action.stage.id).toBe(stage.ANALISE);
      expect(result.action.dueDate).toBeNull();
      expect(result.previousStageId).toBe(stage.NOVA);
      expect(result.previousDueDate.slice(0, 10)).toBe("2026-12-21");

      const after = await snapshot(created.id);
      expect(after.action).toEqual({ stageId: stage.ANALISE, dueDate: null });
      expect(after.events.map((e) => e.status)).toEqual(["CONCLUIDO"]);
      expect(after.history.at(-1)).toEqual({
        fromStageId: stage.NOVA,
        toStageId: stage.ANALISE,
      });
      expect(
        await prisma.auditLog.count({
          where: {
            tenantId: TENANT,
            action: "DUE_FULFILLED",
            entityId: String(created.id),
          },
        }),
      ).toBe(1);
    });

    it("da última etapa de trabalho vai para Concluída, nunca Cancelada", async () => {
      const created = await newAction("ultima", stage.ANALISE);
      const result = await fulfillLegalActionDue(
        created.id,
        TENANT,
        actorId,
        stage.ANALISE,
      );
      expect(result.action.stage.id).toBe(stage.CONCLUIDA);
    });

    it("outra pessoa moveu antes: 409 e nada muda", async () => {
      const created = await newAction("conflito");
      const before = await snapshot(created.id);
      await expect(
        fulfillLegalActionDue(created.id, TENANT, actorId, stage.ANALISE),
      ).rejects.toMatchObject({ status: 409 });
      expect(await snapshot(created.id)).toEqual(before);
    });

    it("ação sem prazo: 409 e nada muda", async () => {
      const created = await newAction("sem prazo", stage.NOVA, null);
      const before = await snapshot(created.id);
      await expect(
        fulfillLegalActionDue(created.id, TENANT, actorId, stage.NOVA),
      ).rejects.toMatchObject({ status: 409 });
      expect(await snapshot(created.id)).toEqual(before);
    });

    it("ação já concluída não avança e nada muda", async () => {
      const created = await newAction("encerrada", stage.CONCLUIDA);
      const before = await snapshot(created.id);
      await expect(
        fulfillLegalActionDue(created.id, TENANT, actorId, stage.CONCLUIDA),
      ).rejects.toBeInstanceOf(LegalActionError);
      expect(await snapshot(created.id)).toEqual(before);
    });

    it("ação de outro escritório: 404", async () => {
      const created = await newAction("isolamento");
      await expect(
        fulfillLegalActionDue(created.id, OTHER, actorId, stage.NOVA),
      ).rejects.toMatchObject({ status: 404 });
      expect((await snapshot(created.id)).action.stageId).toBe(stage.NOVA);
    });
  },
);
