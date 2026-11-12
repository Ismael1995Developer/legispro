/**
 * Feature-025.1 — fluxos (pipelines) por escritório contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 * Foco: isolamento entre escritórios e a semeadura idempotente.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import {
  AREA_PIPELINE_SEEDS,
  GENERAL_STAGE_SEEDS,
  ensureTenantPipelines,
} from "./pipeline-seed";
import {
  createLegalActionPipeline,
  listActivePipelines,
  reorderLegalActionPipelines,
  updateLegalActionPipeline,
} from "./pipeline-repository";
import {
  changeLegalActionPipeline,
  createLegalAction,
  deleteLegalAction,
  getLegalAction,
  listLegalActions,
  moveLegalAction,
  updateLegalAction,
} from "./repository";
import {
  deleteLegalActionStage,
  listLegalActionStages,
  updateLegalActionStage,
} from "./stage-repository";
import { planPipelineDistribution } from "./pipeline-distribution";
import { getGeneralPipelineId } from "./pipelines";
import {
  createLegalActionSchema,
  legalActionFiltersSchema,
} from "./validation";

describe.skipIf(!isLocalDb)(
  "Pipelines por escritório (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const A = `pipe-a-${suffix}`;
    const B = `pipe-b-${suffix}`;
    let clientA = 0;
    let clientB = 0;
    let processTrab = 0;
    let adminId = 0;

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: { id, slug: id, name: `Escritório ${id}` },
        });
      }
      clientA = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente A", tenantId: A },
        })
      ).id;
      clientB = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente B", tenantId: B },
        })
      ).id;
      processTrab = (
        await prisma.process.create({
          data: {
            clientId: clientA,
            tenantId: A,
            area: "trabalhista",
            processNumber: "00000000020268210001",
          } as never,
        })
      ).id;
      adminId = (
        await prisma.user.create({
          data: {
            name: "Admin Pipe",
            email: `admin-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: "ADMIN",
            status: "ACTIVE",
            active: true,
          },
        })
      ).id;
      await ensureTenantPipelines(prisma, A);
      await ensureTenantPipelines(prisma, B);
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.legalActionStageHistory.deleteMany({
          where: { action: { tenantId: id } },
        });
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.legalActionChecklistItem.deleteMany({
          where: { action: { tenantId: id } },
        });
        await prisma.legalAction.deleteMany({ where: { tenantId: id } });
        await prisma.legalActionStage.deleteMany({ where: { tenantId: id } });
        await prisma.legalActionPipeline.deleteMany({
          where: { tenantId: id },
        });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.user.deleteMany({ where: { id: adminId } });
      await prisma.$disconnect();
    });

    it("semeia GERAL + etapas padrão + fluxos de área, só no escritório pedido", async () => {
      const mine = await listActivePipelines(A, prisma);
      expect(mine.map((p) => p.key)).toEqual(
        expect.arrayContaining([
          "GERAL",
          ...AREA_PIPELINE_SEEDS.map((p) => p.key),
        ]),
      );
      const stages = await prisma.legalActionStage.findMany({
        where: { tenantId: A, pipeline: { key: "GERAL" } },
      });
      expect(stages).toHaveLength(GENERAL_STAGE_SEEDS.length);
      // Nada de A aponta para fluxo de B (nem o contrário).
      const crossed = await prisma.legalActionStage.count({
        where: { tenantId: A, pipeline: { tenantId: { not: A } } },
      });
      expect(crossed).toBe(0);
    });

    it("é idempotente e não recria o que o administrador arquivou", async () => {
      const before = await prisma.legalActionPipeline.count({
        where: { tenantId: A },
      });
      await ensureTenantPipelines(prisma, A);
      expect(
        await prisma.legalActionPipeline.count({ where: { tenantId: A } }),
      ).toBe(before);
      expect(await getGeneralPipelineId(prisma, A)).toBeGreaterThan(0);
    });

    it("ação nova cai no fluxo padrão da área do processo, do PRÓPRIO escritório", async () => {
      const input = createLegalActionSchema.parse({
        title: "Reclamação trabalhista",
        actionType: "Reclamação Trabalhista",
        clientId: clientA,
        processId: processTrab,
      });
      const action = await createLegalAction(input, A, adminId, prisma);
      expect(action.pipeline?.key).toBe("TRABALHISTA_JUDICIAL");
      const row = await prisma.legalActionPipeline.findUnique({
        where: { id: action.pipeline!.id },
      });
      expect(row?.tenantId).toBe(A);
    });

    it("escritório B não enxerga, altera nem reordena os fluxos de A", async () => {
      const aPipe = await prisma.legalActionPipeline.findFirstOrThrow({
        where: { tenantId: A, key: "CRIMINAL" },
      });
      const listB = await listActivePipelines(B, prisma);
      expect(listB.some((p) => p.id === aPipe.id)).toBe(false);

      await expect(
        updateLegalActionPipeline(aPipe.id, { name: "Hackeado" }, B, adminId),
      ).rejects.toMatchObject({ status: 404 });
      expect(
        (
          await prisma.legalActionPipeline.findUnique({
            where: { id: aPipe.id },
          })
        )?.name,
      ).toBe("Criminal");

      // Ordem com id de outro escritório é recusada (lista não bate).
      const mineB = await listActivePipelines(B, prisma);
      await expect(
        reorderLegalActionPipelines(
          [aPipe.id, ...mineB.slice(1).map((p) => p.id)],
          B,
          adminId,
        ),
      ).rejects.toMatchObject({ status: 409 });
    });

    it("criar fluxo no escritório A não colide com o mesmo nome no B", async () => {
      const a = await createLegalActionPipeline(
        { name: "Fluxo Especial", kind: "JUDICIAL", isDefaultForArea: false },
        A,
        adminId,
      );
      const b = await createLegalActionPipeline(
        { name: "Fluxo Especial", kind: "JUDICIAL", isDefaultForArea: false },
        B,
        adminId,
      );
      expect(a.key).toBe(b.key); // mesma key, escritórios diferentes
      expect(a.id).not.toBe(b.id);
    });

    it("trocar a ação para fluxo de OUTRO escritório é recusado", async () => {
      const input = createLegalActionSchema.parse({
        title: "Ação de B",
        actionType: "Cobrança",
        clientId: clientB,
      });
      const actionB = await createLegalAction(input, B, adminId, prisma);
      const pipeA = await prisma.legalActionPipeline.findFirstOrThrow({
        where: { tenantId: A, key: "CIVEL_JUDICIAL" },
      });
      await expect(
        changeLegalActionPipeline(
          actionB.id,
          { pipelineId: pipeA.id },
          B,
          adminId,
        ),
      ).rejects.toMatchObject({ status: 404 });
      // E A não lê a ação de B.
      expect(await getLegalAction(actionB.id, A, prisma)).toBeNull();
    });

    it("listar, ler, mover, editar e excluir: um escritório nunca alcança a ação do outro", async () => {
      const input = createLegalActionSchema.parse({
        title: "Ação exclusiva de A",
        actionType: "Cobrança",
        clientId: clientA,
      });
      const mine = await createLegalAction(input, A, adminId, prisma);
      const filters = legalActionFiltersSchema.parse({});

      const listA = await listLegalActions(A, filters);
      const listB = await listLegalActions(B, filters);
      expect(listA.actions.some((a) => a.id === mine.id)).toBe(true);
      expect(listB.actions.some((a) => a.id === mine.id)).toBe(false);
      // Etapas e fluxos listados para B são só de B.
      const stagesB = await listLegalActionStages(B);
      const idsA = new Set(
        (
          await prisma.legalActionStage.findMany({
            where: { tenantId: A },
            select: { id: true },
          })
        ).map((s) => s.id),
      );
      expect(stagesB.some((s) => idsA.has(s.id))).toBe(false);

      const stageOfB = stagesB.find((s) => s.key === "ANALISE")!;
      await expect(
        moveLegalAction(mine.id, stageOfB.id, B, adminId),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        updateLegalAction(mine.id, { title: "Invadida" }, B, adminId),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        deleteLegalAction(mine.id, B, adminId),
      ).rejects.toMatchObject({
        status: 404,
      });
      // Etapa de A: B não edita nem exclui.
      const stageOfA = await prisma.legalActionStage.findFirstOrThrow({
        where: { tenantId: A, key: "ANALISE" },
      });
      await expect(
        updateLegalActionStage(stageOfA.id, { name: "Invadida" }, B, adminId),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        deleteLegalActionStage(stageOfA.id, undefined, B, adminId),
      ).rejects.toMatchObject({ status: 404 });

      // Nada mudou para o dono.
      const still = await getLegalAction(mine.id, A, prisma);
      expect(still?.title).toBe("Ação exclusiva de A");
    });

    it("a prévia de distribuição só considera ações do próprio escritório", async () => {
      const planA = await planPipelineDistribution(A);
      const planB = await planPipelineDistribution(B);
      const idsA = new Set(planA.items.map((i) => i.actionId));
      const idsB = new Set(planB.items.map((i) => i.actionId));
      for (const id of idsA) expect(idsB.has(id)).toBe(false);
    });
  },
);
