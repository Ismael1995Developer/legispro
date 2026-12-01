/**
 * BUG-002 (docs/reliability/BUGS.md) — limites do plano garantidos de forma
 * transacional, com concorrência real contra o banco de teste:
 *   - usuários: N criações simultâneas no limite L terminam com L membros;
 *     usuário INATIVO libera a vaga; reativar no limite é recusado;
 *   - processos: N criações simultâneas no limite; desarquivar no limite é
 *     recusado; o pré-processo do contrato também respeita a cota.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { createTestStage } from "@/lib/test-support/stages";
import { createUser, updateUser } from "@/lib/users/repository";
import {
  createProcess,
  updateProcess,
} from "@/lib/processos/process-repository";
import { signContract } from "@/lib/contracts/repository";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "BUG-002 — cotas do plano sob concorrência (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const suffix = `bug002-${Date.now()}`;
    const T_USERS = `test-users-${suffix}`;
    const T_PROC = `test-proc-${suffix}`;
    let admin: { id: number };
    let client: { id: number };

    const limits = (l: Record<string, number>) => ({
      modules: ["essencial"],
      limits: l,
    });

    beforeAll(async () => {
      await prisma.tenant.create({
        data: {
          id: T_USERS,
          slug: T_USERS,
          name: T_USERS,
          entitlements: limits({ users: 3 }),
        },
      });
      await prisma.tenant.create({
        data: {
          id: T_PROC,
          slug: T_PROC,
          name: T_PROC,
          entitlements: limits({ activeProcesses: 2 }),
        },
      });
      await createTestStage(prisma, {
        tenantId: T_PROC,
        key: "PROTOCOLAR_INICIAL",
        name: "Protocolar inicial",
      });
      admin = await prisma.user.create({
        data: {
          name: "Admin",
          email: `admin-${suffix}@example.test`,
          passwordHash: "x",
          role: "ADMIN",
        },
        select: { id: true },
      });
      await prisma.tenantMembership.create({
        data: {
          tenantId: T_USERS,
          userId: admin.id,
          role: "owner",
          active: true,
        },
      });
      client = await prisma.client.create({
        data: { type: "PF", name: "Cliente", tenantId: T_PROC },
      });
    });

    afterAll(async () => {
      const tenantId = { in: [T_USERS, T_PROC] };
      await prisma.entityReminder.deleteMany({ where: { tenantId } });
      await prisma.legalActionStageHistory.deleteMany({
        where: { action: { tenantId } },
      });
      await prisma.agendaEvent.deleteMany({ where: { tenantId } });
      await prisma.legalAction.deleteMany({ where: { tenantId } });
      await prisma.process.deleteMany({ where: { tenantId } });
      await prisma.contract.deleteMany({ where: { tenantId } });
      await prisma.client.deleteMany({ where: { tenantId } });
      await prisma.legalActionStage.deleteMany({ where: { tenantId } });
      await prisma.legalActionPipeline.deleteMany({ where: { tenantId } });
      const users = await prisma.user.findMany({
        where: { email: { endsWith: `${suffix}@example.test` } },
        select: { id: true },
      });
      const ids = users.map((u) => u.id);
      await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
      await prisma.userPermissionOverride
        .deleteMany({ where: { userId: { in: ids } } })
        .catch(() => {});
      await prisma.tenantMembership.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
      // A5.1A: cadastros garantem o departamento principal do escritório
      // (com auditoria da criação).
      await prisma.auditLog.deleteMany({ where: { tenantId: tenantId } });
      await prisma.department.deleteMany({ where: { tenantId: tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.$disconnect();
    });

    const newUser = (tag: string) =>
      createUser(
        {
          name: `Usuário ${tag}`,
          email: `${tag}-${suffix}@example.test`,
          status: "ACTIVE",
          password: "senha-forte-123",
          additionalDepartmentIds: [],
          permissions: [],
        } as never,
        admin.id,
        T_USERS,
        "ADMIN",
      );
    const seatsUsed = () =>
      prisma.tenantMembership.count({
        where: { tenantId: T_USERS, active: true },
      });

    it("usuários: 6 criações simultâneas com 2 vagas livres → só 2 entram", async () => {
      expect(await seatsUsed()).toBe(1); // o admin; limite 3
      const results = await Promise.allSettled(
        Array.from({ length: 6 }, (_, i) => newUser(`c${i}`)),
      );
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
      expect(await seatsUsed()).toBe(3);
      for (const r of results) {
        if (r.status === "rejected")
          expect(r.reason).toMatchObject({ status: 403 });
      }
    });

    it("usuário INATIVO libera a vaga; reativá-lo no limite é recusado", async () => {
      const member = await prisma.tenantMembership.findFirst({
        where: { tenantId: T_USERS, userId: { not: admin.id } },
        select: { userId: true },
      });
      const target = await prisma.user.findUniqueOrThrow({
        where: { id: member!.userId },
      });
      await updateUser(
        target.id,
        {
          name: target.name,
          email: target.email,
          status: "INACTIVE",
          additionalDepartmentIds: [],
          permissions: [],
        } as never,
        admin.id,
        "ADMIN",
        T_USERS,
      );

      // A vaga do inativo é reaproveitada por um usuário novo.
      await expect(newUser("depois-inativo")).resolves.toBeDefined();

      // Agora o escritório está cheio de novo: reativar o inativo estoura.
      await expect(
        updateUser(
          target.id,
          {
            name: target.name,
            email: target.email,
            status: "ACTIVE",
            additionalDepartmentIds: [],
            permissions: [],
          } as never,
          admin.id,
          "ADMIN",
          T_USERS,
        ),
      ).rejects.toMatchObject({ status: 403 });
      const after = await prisma.user.findUniqueOrThrow({
        where: { id: target.id },
      });
      expect(after.status).toBe("INACTIVE");
    });

    const activeProcesses = () =>
      prisma.process.count({
        where: {
          tenantId: T_PROC,
          status: { notIn: ["arquivado", "finalizado"] },
        },
      });

    it("processos: 5 criações simultâneas com limite 2 → só 2 ativos", async () => {
      const results = await Promise.allSettled(
        Array.from({ length: 5 }, () =>
          createProcess(
            {
              clientId: client.id,
              area: "civil",
              status: "pre_protocolo",
            } as never,
            T_PROC,
            admin.id,
          ),
        ),
      );
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
      expect(await activeProcesses()).toBe(2);
    });

    it("desarquivar no limite é recusado; o arquivado continua arquivado", async () => {
      const archived = await prisma.process.create({
        data: {
          clientId: client.id,
          area: "civil",
          status: "arquivado",
          tenantId: T_PROC,
        },
      });
      await expect(
        updateProcess(archived.id, T_PROC, {
          status: "pre_protocolo",
        } as never),
      ).rejects.toMatchObject({ status: 403 });
      expect(
        (await prisma.process.findUniqueOrThrow({ where: { id: archived.id } }))
          .status,
      ).toBe("arquivado");
    });

    it("assinar contrato no limite não cria contrato nem pré-processo", async () => {
      const before = await prisma.contract.count({
        where: { tenantId: T_PROC },
      });
      await expect(
        signContract(
          {
            clientId: client.id,
            area: "civil",
            priority: "normal",
            signedAt: "2026-11-20",
            reminderDays: 7,
          } as never,
          T_PROC,
          admin.id,
        ),
      ).rejects.toMatchObject({ status: 403 });
      expect(await prisma.contract.count({ where: { tenantId: T_PROC } })).toBe(
        before,
      );
      expect(await activeProcesses()).toBe(2);
    });
  },
);
