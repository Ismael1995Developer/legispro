/**
 * BUG-015 (docs/reliability/BUGS.md) — ação e espelho na agenda são UMA
 * operação: se o espelho falha, a ação não fica gravada pela metade (antes
 * o espelho rodava depois do commit: ação salva, evento ausente, resposta
 * 500). Banco de teste real.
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
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { createTestStage } from "@/lib/test-support/stages";

const sync = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/agenda/action-sync", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/agenda/action-sync")>();
  return {
    ...actual,
    mirrorLegalActionOnAgenda: async (
      ...args: Parameters<typeof actual.mirrorLegalActionOnAgenda>
    ) => {
      if (sync.fail) throw new Error("falha simulada no espelho");
      return actual.mirrorLegalActionOnAgenda(...args);
    },
  };
});

const { createLegalAction, updateLegalAction } = await import("./repository");

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "BUG-015 — ação e agenda consistentes (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const TENANT = `test-bug015-${Date.now()}`;
    let clientId: number;
    let stageId: number;
    let actorId: number;

    beforeAll(async () => {
      await prisma.tenant.create({
        data: { id: TENANT, slug: TENANT, name: TENANT },
      });
      stageId = (
        await createTestStage(prisma, {
          tenantId: TENANT,
          key: "NOVA",
          name: "Nova",
        })
      ).id;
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

    beforeEach(() => {
      sync.fail = false;
    });

    afterAll(async () => {
      const t = { tenantId: TENANT };
      await prisma.agendaEvent.deleteMany({ where: t });
      await prisma.legalActionStageHistory.deleteMany({ where: { action: t } });
      await prisma.auditLog.deleteMany({ where: { actorId } });
      await prisma.legalAction.deleteMany({ where: t });
      await prisma.client.deleteMany({ where: t });
      await prisma.legalActionStage.deleteMany({ where: t });
      await prisma.legalActionPipeline.deleteMany({ where: t });
      await prisma.user.deleteMany({ where: { id: actorId } });
      await prisma.tenant.deleteMany({ where: { id: TENANT } });
      await prisma.$disconnect();
    });

    const input = (title: string) =>
      ({
        title,
        actionType: "Prazo",
        clientId,
        stageId,
        priority: "normal",
        dueDate: "2026-12-15",
        checklist: [],
        documentIds: [],
      }) as never;

    it("criar: com o espelho funcionando, ação E evento existem", async () => {
      const action = await createLegalAction(input("ok"), TENANT, actorId);
      expect(
        await prisma.agendaEvent.count({ where: { legalActionId: action.id } }),
      ).toBe(1);
    });

    it("criar: se o espelho falha, a ação NÃO fica gravada sem evento", async () => {
      const before = await prisma.legalAction.count({
        where: { tenantId: TENANT },
      });
      sync.fail = true;
      await expect(
        createLegalAction(input("quebra"), TENANT, actorId),
      ).rejects.toThrow("falha simulada no espelho");
      expect(
        await prisma.legalAction.count({ where: { tenantId: TENANT } }),
      ).toBe(before);
    });

    it("editar: se o espelho falha, a edição da ação é desfeita", async () => {
      const action = await createLegalAction(
        input("original"),
        TENANT,
        actorId,
      );
      sync.fail = true;
      await expect(
        updateLegalAction(
          action.id,
          { title: "editado" } as never,
          TENANT,
          actorId,
        ),
      ).rejects.toThrow("falha simulada no espelho");
      const after = await prisma.legalAction.findUniqueOrThrow({
        where: { id: action.id },
      });
      expect(after.title).toBe("original");
    });
  },
);
