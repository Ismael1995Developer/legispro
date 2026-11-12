/**
 * Feature-025.3 — workflow e casos por escritório contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 * Foco: abrir caso, isolamento entre escritórios e a chave de idempotência por
 * escritório. A DEFINIÇÃO é global (catálogo da plataforma); o caso é do escritório.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.TEST_DATABASE_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import { publishTrabalhistaBundle } from "@/lib/workflow/publication/trabalhista";
import { ingestJudicialEvent } from "@/lib/workflow/runtime/judicial-events";
import { AttendanceCrossTenantError } from "@/lib/atendimentos/repository";
import { DEFINITION_KEYS } from "@/lib/workflow/templates/trabalhista";
import { createLegalAction } from "@/lib/acoes/repository";
import { createLegalActionSchema } from "@/lib/acoes/validation";
import { completeWorkflowTask } from "./complete-task";
import { dispatchCaseSignal } from "./case-signals";
import { openLegalCase } from "./open-case";

describe.skipIf(!isLocalDb)(
  "Casos (workflow) por escritório (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `caso-a-${suffix}`;
    const B = `caso-b-${suffix}`;
    const SHARED_KEY = `req-${suffix}`;
    let userA = 0;
    let userB = 0;
    let attendanceA = 0;
    let attendanceB = 0;
    let clientA = 0;
    let processA = 0;

    async function makeUser(tenantId: string, tag: string) {
      return (
        await prisma.user.create({
          data: {
            name: `Titular ${tag}`,
            email: `titular-${tag}-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: "LAWYER",
            status: "ACTIVE",
            active: true,
            tenantMemberships: {
              create: { tenantId, role: "member", active: true },
            },
          },
        })
      ).id;
    }

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: { id, slug: id, name: `Escritório ${id}` },
        });
      }
      userA = await makeUser(A, "a");
      userB = await makeUser(B, "b");
      clientA = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente A", tenantId: A },
        })
      ).id;
      const clientB = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente B", tenantId: B },
        })
      ).id;
      attendanceA = (
        await prisma.attendance.create({
          data: { clientId: clientA, area: "trabalhista", tenantId: A },
        })
      ).id;
      attendanceB = (
        await prisma.attendance.create({
          data: { clientId: clientB, area: "trabalhista", tenantId: B },
        })
      ).id;
      processA = (
        await prisma.process.create({
          data: {
            clientId: clientA,
            tenantId: A,
            area: "trabalhista",
            processNumber: "00000000020265040001",
          } as never,
        })
      ).id;
      // Catálogo global da plataforma (idempotente; PUBLISHED é imutável).
      await publishTrabalhistaBundle(prisma);
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        const instances = await prisma.workflowInstance.findMany({
          where: { tenantId: id },
          select: { id: true },
        });
        const ids = instances.map((i) => i.id);
        await prisma.legalActionStageHistory.deleteMany({
          where: { action: { tenantId: id } },
        });
        await prisma.legalActionChecklistItem.deleteMany({
          where: { action: { tenantId: id } },
        });
        await prisma.entityReminder.deleteMany({ where: { tenantId: id } });
        await prisma.legalAction.deleteMany({ where: { tenantId: id } });
        await prisma.caseAssignment.deleteMany({ where: { tenantId: id } });
        await prisma.workflowEffect.deleteMany({
          where: { instanceId: { in: ids } },
        });
        await prisma.workflowTransition.deleteMany({
          where: { instanceId: { in: ids } },
        });
        await prisma.judicialEvent.deleteMany({ where: { tenantId: id } });
        await prisma.workflowInstance.deleteMany({
          where: { tenantId: id, parentInstanceId: { not: null } },
        });
        await prisma.workflowInstance.deleteMany({ where: { tenantId: id } });
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.legalActionStage.deleteMany({ where: { tenantId: id } });
        await prisma.legalActionPipeline.deleteMany({
          where: { tenantId: id },
        });
        await prisma.attendance.deleteMany({ where: { tenantId: id } });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.user.deleteMany({ where: { id: { in: [userA, userB] } } });
      await prisma.$disconnect();
    });

    const open = (tenantId: string, attendanceId: number, userId: number) =>
      openLegalCase(prisma, {
        tenantId,
        attendanceId,
        definitionKey: DEFINITION_KEYS.TRABALHISTA,
        requestKey: SHARED_KEY,
        assignments: { titular: { userId } },
        actorId: userId,
      });

    it("abre o caso no escritório, com tarefas que nascem NO escritório", async () => {
      const result = await open(A, attendanceA, userA);
      expect(result.status).toBe("OPENED");
      expect(result.instance.tenantId).toBe(A);
      expect(result.assignments.every((row) => row.tenantId === A)).toBe(true);
      // Tarefa de caso criada pelo mesmo caminho do efeito CREATE_TASK.
      const created = await createLegalAction(
        createLegalActionSchema.parse({
          title: "Tarefa do caso",
          actionType: "Caso Trabalhista",
          clientId: clientA,
        }),
        A,
        userA,
        prisma,
        { workflowInstanceId: result.instance.id, stageKey: "NOVA" },
      );
      const tasks = await prisma.legalAction.findMany({
        where: { id: created.id },
        include: { stage: { include: { pipeline: true } } },
      });
      expect(tasks).toHaveLength(1);
      for (const task of tasks) {
        expect(task.tenantId).toBe(A);
        expect(task.stage.tenantId).toBe(A);
        expect(task.stage.pipeline.tenantId).toBe(A);
      }
    });

    it("repetir a mesma requestKey no MESMO escritório é idempotente (ALREADY_OPENED)", async () => {
      const again = await open(A, attendanceA, userA);
      expect(again.status).toBe("ALREADY_OPENED");
      expect(
        await prisma.workflowInstance.count({ where: { tenantId: A } }),
      ).toBe(1);
    });

    it("a mesma requestKey em OUTRO escritório abre OUTRO caso (chave é por escritório)", async () => {
      const result = await open(B, attendanceB, userB);
      expect(result.status).toBe("OPENED");
      expect(result.instance.tenantId).toBe(B);
      expect(
        await prisma.workflowInstance.count({ where: { tenantId: A } }),
      ).toBe(1);
    });

    it("um escritório não abre caso a partir do atendimento ou da pessoa de outro", async () => {
      await expect(
        openLegalCase(prisma, {
          tenantId: B,
          attendanceId: attendanceA,
          definitionKey: DEFINITION_KEYS.TRABALHISTA,
          requestKey: `outra-${suffix}`,
          assignments: { titular: { userId: userB } },
          actorId: userB,
        }),
      ).rejects.toBeInstanceOf(AttendanceCrossTenantError);
      await expect(
        openLegalCase(prisma, {
          tenantId: B,
          attendanceId: attendanceB,
          definitionKey: DEFINITION_KEYS.TRABALHISTA,
          requestKey: `outra2-${suffix}`,
          assignments: { titular: { userId: userA } }, // pessoa do escritório A
          actorId: userB,
        }),
      ).rejects.toMatchObject({ code: "CASE_ASSIGNMENT_INVALID" });
    });

    it("um escritório não envia sinal nem conclui tarefa do caso de outro", async () => {
      const caseA = await prisma.workflowInstance.findFirstOrThrow({
        where: { tenantId: A },
      });
      await expect(
        dispatchCaseSignal(prisma, {
          tenantId: B,
          instanceId: caseA.id,
          signal: {
            type: "DECISION_ANSWERED",
            signalKey: `decision:x:${suffix}`,
            nodeKey: "x",
            optionKey: "y",
            actorId: userB,
          } as never,
        }),
      ).rejects.toMatchObject({ code: "INSTANCE_NOT_FOUND" });

      const task = await prisma.legalAction.findFirstOrThrow({
        where: { tenantId: A, workflowInstanceId: caseA.id },
      });
      await expect(
        completeWorkflowTask(prisma, {
          tenantId: B,
          actionId: task.id,
          actorId: userB,
        }),
      ).rejects.toMatchObject({ code: "WORKFLOW_TASK_NOT_FOUND" });
      // Nada mudou para o dono.
      const still = await prisma.legalAction.findUniqueOrThrow({
        where: { id: task.id },
        include: { stage: true },
      });
      expect(still.stage.key).not.toBe("CONCLUIDA");
    });

    it("o evento judicial pertence ao escritório do PROCESSO", async () => {
      const result = await ingestJudicialEvent(prisma, {
        processId: processA,
        type: "INTIMACAO_RECEBIDA",
        source: "MANUAL",
        dedupeKey: `manual:${suffix}`,
        occurredAt: new Date("2026-11-05T12:00:00Z"),
        actorId: userA,
      });
      const row = await prisma.judicialEvent.findFirstOrThrow({
        where: { processId: processA },
      });
      expect(row.tenantId).toBe(A);
      expect(result).toBeDefined();
    });
  },
);
