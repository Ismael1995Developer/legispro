/**
 * PR 1A — RBAC por escritório: backfill idempotente e escrita dupla, contra
 * PostgreSQL REAL (TEST_DATABASE_URL, banco descartável; sem a variável a
 * suíte é pulada). Dois escritórios, a mesma pessoa nos dois com cargos
 * diferentes, departamento e cargo de outro escritório, corrida com a
 * aplicação, remoção de vínculo.
 *
 * Nesta etapa nada lê os campos do vínculo para autorizar — os testes de
 * autorização efetiva por escritório vêm no PR 1B.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import {
  createUser,
  removeUserFromTenant,
  updateUser,
} from "@/lib/users/repository";
import {
  applyMembershipRbacBackfill,
  checkMembershipRbacIntegrity,
  planMembershipRbacBackfill,
} from "./membership-backfill";
import { membershipRbacData, RBAC_REASONS } from "./membership-rbac";

describe.skipIf(!isLocalDb)(
  "PR 1A — RBAC por vínculo: backfill e escrita dupla (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const A = `rbac-a-${suffix}`;
    const B = `rbac-b-${suffix}`;
    const C = `rbac-c-${suffix}`;
    const TENANTS = [A, B, C];
    const email = (who: string) => `${who}-${suffix}@rbac-teste.local`;
    const EMAILS = [
      "admin-a",
      "admin-b",
      "gestor",
      "simples",
      "depto-fora",
      "compartilhado",
      "cargo-fora",
      "corrida",
      "outro-c",
      "novo",
    ].map(email);

    const ids = {} as Record<
      | "adminA"
      | "adminB"
      | "gestor"
      | "simples"
      | "deptoFora"
      | "compartilhado"
      | "cargoFora",
      number
    >;
    let roleAAdv: number;
    let roleAAdmin: number;
    let roleB: number;
    let deptA: number;
    let deptB: number;
    let permClientsView: number;
    let permProcessesView: number;

    async function membership(tenantId: string, userId: number) {
      return prisma.tenantMembership.findUniqueOrThrow({
        where: { tenantId_userId: { tenantId, userId } },
      });
    }

    async function makeUser(
      who: string,
      data: {
        role?: string;
        roleId?: number | null;
        primaryDepartmentId?: number | null;
        managerId?: number | null;
      },
      tenants: { id: string; role?: string }[],
    ): Promise<number> {
      const user = await prisma.user.create({
        data: {
          name: who,
          email: email(who),
          passwordHash: "!sem-login",
          status: "ACTIVE",
          role: data.role ?? "AUTHOR",
          roleId: data.roleId ?? null,
          primaryDepartmentId: data.primaryDepartmentId ?? null,
          managerId: data.managerId ?? null,
        },
      });
      // Vínculos "de antes do PR 1A": sem campos de RBAC → PENDING.
      for (const t of tenants) {
        await prisma.tenantMembership.create({
          data: { tenantId: t.id, userId: user.id, role: t.role ?? "member" },
        });
      }
      return user.id;
    }

    beforeAll(async () => {
      await prisma.tenant.createMany({
        data: TENANTS.map((id) => ({ id, slug: id, name: `RBAC ${id}` })),
      });
      roleAAdv = (
        await prisma.role.create({ data: { tenantId: A, name: "Advogado" } })
      ).id;
      roleAAdmin = (
        await prisma.role.create({
          data: { tenantId: A, name: "Administrador" },
        })
      ).id;
      roleB = (
        await prisma.role.create({ data: { tenantId: B, name: "Secretaria" } })
      ).id;
      deptA = (
        await prisma.department.create({
          data: { tenantId: A, name: `Cível ${suffix}`, code: `CIV${suffix}` },
        })
      ).id;
      deptB = (
        await prisma.department.create({
          data: {
            tenantId: B,
            name: `Família ${suffix}`,
            code: `FAM${suffix}`,
          },
        })
      ).id;
      permClientsView = (
        await prisma.permission.upsert({
          where: { resource_action: { resource: "clients", action: "VIEW" } },
          create: { resource: "clients", action: "VIEW" },
          update: {},
        })
      ).id;
      permProcessesView = (
        await prisma.permission.upsert({
          where: {
            resource_action: { resource: "processes", action: "VIEW" },
          },
          create: { resource: "processes", action: "VIEW" },
          update: {},
        })
      ).id;

      ids.adminA = await makeUser("admin-a", { role: "ADMIN" }, [
        { id: A, role: "owner" },
      ]);
      ids.adminB = await makeUser("admin-b", { role: "ADMIN" }, [
        { id: B, role: "owner" },
      ]);
      ids.gestor = await makeUser("gestor", {}, [{ id: A }]);
      ids.simples = await makeUser(
        "simples",
        {
          role: "LAWYER",
          roleId: roleAAdv,
          primaryDepartmentId: deptA,
          managerId: ids.gestor,
        },
        [{ id: A }],
      );
      ids.deptoFora = await makeUser(
        "depto-fora",
        { role: "LAWYER", roleId: roleAAdv, primaryDepartmentId: deptB },
        [{ id: A }],
      );
      ids.compartilhado = await makeUser(
        "compartilhado",
        { role: "ADMIN", roleId: roleAAdmin },
        [{ id: A }, { id: B }],
      );
      ids.cargoFora = await makeUser("cargo-fora", { roleId: roleB }, [
        { id: A },
      ]);

      // Overrides de antes do PR 1A (sem vínculo).
      await prisma.userPermissionOverride.createMany({
        data: [
          {
            userId: ids.simples,
            permissionId: permClientsView,
            effect: "ALLOW",
            scope: "SELF",
          },
          {
            userId: ids.compartilhado,
            permissionId: permProcessesView,
            effect: "DENY",
          },
        ],
      });
    });

    afterAll(async () => {
      const users = await prisma.user.findMany({
        where: { email: { in: EMAILS } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);
      await prisma.userPermissionOverride.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userPermissionOverrideArchive.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userDepartment.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.tenantMembership.deleteMany({
        where: { tenantId: { in: TENANTS } },
      });
      await prisma.auditLog.deleteMany({
        where: { actorId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.department.deleteMany({
        where: { tenantId: { in: TENANTS } },
      });
      await prisma.role.deleteMany({ where: { tenantId: { in: TENANTS } } });
      await prisma.tenant.deleteMany({ where: { id: { in: TENANTS } } });
      await prisma.$disconnect();
    });

    it("vínculos existentes começam PENDING, com papel AUTHOR e sem cargo", async () => {
      const m = await membership(A, ids.simples);
      expect(m).toMatchObject({
        rbacStatus: "PENDING",
        legacyRole: "AUTHOR",
        roleId: null,
        primaryDepartmentId: null,
        managerUserId: null,
      });
    });

    it("o plano copia só o que é do escritório e restringe o ambíguo", async () => {
      const plans = await planMembershipRbacBackfill(prisma, {
        tenantIds: [A, B],
      });
      const of = (tenantId: string, userId: number) =>
        plans.find((p) => p.tenantId === tenantId && p.userId === userId);

      expect(of(A, ids.simples)).toMatchObject({
        status: "ACTIVE",
        reason: null,
        roleId: roleAAdv,
        legacyRole: "LAWYER",
        primaryDepartmentId: deptA,
        managerUserId: ids.gestor,
      });
      expect(of(A, ids.deptoFora)).toMatchObject({
        status: "ACTIVE",
        primaryDepartmentId: null,
        reason: RBAC_REASONS.DEPARTMENT_DROPPED,
      });
      // Mesma pessoa, dois escritórios: só o do cargo recebe; o outro fica
      // restrito até revisão.
      expect(of(A, ids.compartilhado)).toMatchObject({
        status: "ACTIVE",
        roleId: roleAAdmin,
        legacyRole: "ADMIN",
      });
      expect(of(B, ids.compartilhado)).toMatchObject({
        status: "REVIEW",
        reason: RBAC_REASONS.ROLE_OTHER_TENANT,
        roleId: null,
        legacyRole: "AUTHOR",
      });
      expect(of(A, ids.cargoFora)).toMatchObject({
        status: "REVIEW",
        reason: RBAC_REASONS.ROLE_OTHER_TENANT,
      });
      expect(of(A, ids.adminA)).toMatchObject({
        status: "ACTIVE",
        legacyRole: "ADMIN",
      });

      // Planejar não grava nada.
      expect((await membership(A, ids.simples)).rbacStatus).toBe("PENDING");
    });

    it("aplicar grava os vínculos e leva cada override a UM vínculo só", async () => {
      const plans = await planMembershipRbacBackfill(prisma, {
        tenantIds: [A, B],
      });
      const applied = await applyMembershipRbacBackfill(prisma, plans);
      expect(applied).toMatchObject({
        updated: plans.length,
        skipped: 0,
        overridesAssigned: 2,
      });

      const simples = await membership(A, ids.simples);
      expect(simples).toMatchObject({
        rbacStatus: "ACTIVE",
        roleId: roleAAdv,
        legacyRole: "LAWYER",
        primaryDepartmentId: deptA,
        managerUserId: ids.gestor,
      });
      expect(simples.rbacSyncedAt).toBeInstanceOf(Date);

      const sharedA = await membership(A, ids.compartilhado);
      const sharedB = await membership(B, ids.compartilhado);
      expect(sharedA).toMatchObject({
        rbacStatus: "ACTIVE",
        legacyRole: "ADMIN",
      });
      expect(sharedB).toMatchObject({
        rbacStatus: "REVIEW",
        legacyRole: "AUTHOR",
        roleId: null,
        rbacReviewReason: RBAC_REASONS.ROLE_OTHER_TENANT,
      });

      const overrides = await prisma.userPermissionOverride.findMany({
        where: { userId: { in: [ids.simples, ids.compartilhado] } },
        select: { userId: true, membershipId: true },
      });
      expect(overrides).toEqual(
        expect.arrayContaining([
          { userId: ids.simples, membershipId: simples.id },
          { userId: ids.compartilhado, membershipId: sharedA.id },
        ]),
      );

      const integrity = await checkMembershipRbacIntegrity(prisma, {
        tenantIds: [A, B],
      });
      expect(integrity).toMatchObject({
        pending: 0,
        review: 2,
        roleFromOtherTenant: 0,
        departmentFromOtherTenant: 0,
        managerWithoutMembership: 0,
        overrideOutsideMembership: 0,
        orphanOverrides: 0,
        ok: true,
      });
    });

    it("repetir é idempotente: nada a planejar, nada muda", async () => {
      const before = await membership(A, ids.simples);
      expect(
        await planMembershipRbacBackfill(prisma, { tenantIds: [A, B] }),
      ).toEqual([]);
      expect(await applyMembershipRbacBackfill(prisma, [])).toEqual({
        updated: 0,
        skipped: 0,
        overridesAssigned: 0,
      });
      expect(await membership(A, ids.simples)).toEqual(before);
    });

    it("corrida: o que a aplicação gravou depois do plano não é sobrescrito", async () => {
      const racer = await makeUser("corrida", { role: "AUTHOR" }, [{ id: A }]);
      const plans = await planMembershipRbacBackfill(prisma, {
        tenantIds: [A],
      });
      expect(plans.map((p) => p.userId)).toEqual([racer]);

      // A aplicação edita a pessoa entre o plano e a gravação.
      await prisma.tenantMembership.update({
        where: { tenantId_userId: { tenantId: A, userId: racer } },
        data: membershipRbacData({
          roleId: roleAAdv,
          legacyRole: "LAWYER",
          primaryDepartmentId: deptA,
          managerUserId: null,
        }),
      });

      const applied = await applyMembershipRbacBackfill(prisma, plans);
      expect(applied).toMatchObject({ updated: 0, skipped: 1 });
      expect(await membership(A, racer)).toMatchObject({
        rbacStatus: "ACTIVE",
        legacyRole: "LAWYER",
        roleId: roleAAdv,
      });
    });

    it("a conferência acusa vínculo com cargo de outro escritório", async () => {
      const other = await makeUser("outro-c", {}, [{ id: C }]);
      await prisma.tenantMembership.update({
        where: { tenantId_userId: { tenantId: C, userId: other } },
        data: { rbacStatus: "ACTIVE", roleId: roleB },
      });
      const integrity = await checkMembershipRbacIntegrity(prisma, {
        tenantIds: [C],
      });
      expect(integrity.roleFromOtherTenant).toBe(1);
      expect(integrity.ok).toBe(false);
    });

    it("createUser grava o vínculo com o RBAC do escritório e os overrides nele", async () => {
      const { userId } = await createUser(
        {
          name: "Pessoa Nova",
          email: email("novo"),
          jobRoleId: roleAAdv,
          primaryDepartmentId: deptA,
          additionalDepartmentIds: [],
          managerId: ids.gestor,
          status: "ACTIVE",
          password: "senha-de-teste-123",
          permissions: [
            {
              resource: "clients",
              action: "VIEW",
              granted: true,
              scope: "SELF",
            },
          ],
        },
        ids.adminA,
        A,
        "ADMIN",
      );
      const m = await membership(A, userId);
      expect(m).toMatchObject({
        rbacStatus: "ACTIVE",
        rbacReviewReason: null,
        roleId: roleAAdv,
        legacyRole: "LAWYER",
        primaryDepartmentId: deptA,
        managerUserId: ids.gestor,
      });
      const overrides = await prisma.userPermissionOverride.findMany({
        where: { userId },
        select: { membershipId: true },
      });
      expect(overrides.length).toBeGreaterThan(0);
      expect(overrides.every((o) => o.membershipId === m.id)).toBe(true);
    });

    it("conta compartilhada: mudar o cargo em B valeria em A → 409, nada muda", async () => {
      // Hotfix: no PR 1A o cargo do `User` global vale em todos os
      // escritórios. Antes, esta edição em B trocava o cargo que A usa.
      const [beforeA, beforeB, beforeUser] = await Promise.all([
        membership(A, ids.compartilhado),
        membership(B, ids.compartilhado),
        prisma.user.findUniqueOrThrow({ where: { id: ids.compartilhado } }),
      ]);
      await expect(
        updateUser(
          ids.compartilhado,
          {
            name: "compartilhado",
            email: email("compartilhado"),
            jobRoleId: roleB,
            primaryDepartmentId: deptB,
            additionalDepartmentIds: [],
            status: "ACTIVE",
            permissions: [],
          },
          ids.adminB,
          "ADMIN",
          B,
        ),
      ).rejects.toMatchObject({ status: 409 });
      expect(await membership(A, ids.compartilhado)).toEqual(beforeA);
      expect(await membership(B, ids.compartilhado)).toEqual(beforeB);
      expect(
        await prisma.user.findUniqueOrThrow({
          where: { id: ids.compartilhado },
        }),
      ).toMatchObject({
        roleId: beforeUser.roleId,
        role: beforeUser.role,
        primaryDepartmentId: beforeUser.primaryDepartmentId,
      });
    });

    it("remover o vínculo do gestor tira o gestor de quem ele chefiava NESTE escritório e arquiva o ALLOW dele", async () => {
      const gestorA = await membership(A, ids.gestor);
      await prisma.userPermissionOverride.create({
        data: {
          userId: ids.gestor,
          permissionId: permClientsView,
          effect: "ALLOW",
          membershipId: gestorA.id,
        },
      });

      await removeUserFromTenant(ids.gestor, ids.adminA, A, "ADMIN");

      expect(
        await prisma.tenantMembership.findUnique({
          where: { tenantId_userId: { tenantId: A, userId: ids.gestor } },
        }),
      ).toBeNull();
      expect((await membership(A, ids.simples)).managerUserId).toBeNull();
      expect(
        await prisma.tenantMembership.count({
          where: { tenantId: A, managerUserId: ids.gestor },
        }),
      ).toBe(0);
      expect(
        await prisma.userPermissionOverride.count({
          where: { membershipId: gestorA.id },
        }),
      ).toBe(0);
      // Hotfix: o ALLOW não é apagado — vai para o histórico e nunca mais
      // concede.
      expect(
        await prisma.userPermissionOverrideArchive.count({
          where: { membershipId: gestorA.id, tenantId: A },
        }),
      ).toBe(1);
      expect(
        await prisma.userPermissionOverride.count({
          where: { userId: ids.gestor, permissionId: permClientsView },
        }),
      ).toBe(0);
    });
  },
);
