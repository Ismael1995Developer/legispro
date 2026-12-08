/**
 * Hotfix do PR 1A — vínculos, overrides e escrita dupla, contra PostgreSQL
 * REAL (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é
 * pulada).
 *
 * Com o PR 1B a autorização é pelo vínculo (cargo + overrides do vínculo
 * no escritório). Cada teste compara permissões EFETIVAS, não
 * só contagem de linhas. Dois escritórios (A e B), a mesma pessoa nos dois
 * com cargos diferentes, bloqueios DENY, edição, remoção de vínculo,
 * reativação e concorrência.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import {
  getUserDetail,
  removeUserFromTenant,
  updateUser,
} from "@/lib/users/repository";
import type { UpdateUserInput } from "@/lib/users/validation";
import { getEffectivePermissions } from "./repository";
import {
  applyMembershipRbacBackfill,
  planMembershipRbacBackfill,
} from "./membership-backfill";

describe.skipIf(!isLocalDb)(
  "Hotfix PR 1A — vínculos e overrides por escritório (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const A = `hf-a-${suffix}`;
    const B = `hf-b-${suffix}`;
    const C = `hf-c-${suffix}`;
    const TENANTS = [A, B, C];
    const email = (who: string) => `${who}-${suffix}@hotfix-teste.local`;
    const ids: Record<string, number> = {};
    const dept: Record<string, number> = {};
    const perm: Record<string, number> = {};
    let roleA: number; // A: processos, clientes e excluir clientes
    let roleB: number; // B: só clientes

    async function permission(resource: string, action: string) {
      const key = `${resource}:${action}`;
      perm[key] ??= (
        await prisma.permission.upsert({
          where: { resource_action: { resource, action } },
          create: { resource, action },
          update: {},
        })
      ).id;
      return perm[key];
    }

    async function makeUser(
      key: string,
      global: {
        role?: string;
        roleId?: number | null;
        primaryDepartmentId?: number | null;
        managerId?: number | null;
      },
    ) {
      ids[key] = (
        await prisma.user.create({
          data: {
            name: key,
            email: email(key),
            passwordHash: "!sem-login",
            status: "ACTIVE",
            active: true,
            role: global.role ?? "LAWYER",
            roleId: global.roleId ?? null,
            primaryDepartmentId: global.primaryDepartmentId ?? null,
            managerId: global.managerId ?? null,
          },
        })
      ).id;
      return ids[key];
    }

    async function link(
      tenantId: string,
      key: string,
      rbac: {
        active?: boolean;
        rbacStatus?: string;
        legacyRole?: string;
        roleId?: number | null;
        primaryDepartmentId?: number | null;
        managerUserId?: number | null;
        role?: string;
      } = {},
    ) {
      return prisma.tenantMembership.create({
        data: {
          tenantId,
          userId: ids[key],
          role: rbac.role ?? "member",
          active: rbac.active ?? true,
          rbacStatus: rbac.rbacStatus ?? "ACTIVE",
          legacyRole: rbac.legacyRole ?? "LAWYER",
          roleId: rbac.roleId ?? null,
          primaryDepartmentId: rbac.primaryDepartmentId ?? null,
          managerUserId: rbac.managerUserId ?? null,
        },
      });
    }

    const membershipOf = (tenantId: string, key: string) =>
      prisma.tenantMembership.findUniqueOrThrow({
        where: { tenantId_userId: { tenantId, userId: ids[key] } },
      });

    /** Permissões efetivas NO escritório (PR 1B: pelo vínculo), serializadas
     * para comparar. Padrão: escritório A. */
    async function effective(key: string, tenantId: string = A) {
      const set = await getEffectivePermissions(ids[key], tenantId);
      return Object.fromEntries(
        [...set.entries()]
          .map(([k, g]) => [k, g.scope] as const)
          .sort(([x], [y]) => x.localeCompare(y)),
      );
    }

    /** Overrides da pessoa por vínculo (id do vínculo ou "sem-vinculo"). */
    async function overridesOf(key: string) {
      const rows = await prisma.userPermissionOverride.findMany({
        where: { userId: ids[key] },
        select: {
          membershipId: true,
          effect: true,
          permission: { select: { resource: true, action: true } },
        },
        orderBy: { id: "asc" },
      });
      return rows.map(
        (r) =>
          `${r.membershipId ?? "sem-vinculo"}:${r.permission.resource}:${r.permission.action}:${r.effect}`,
      );
    }

    /** O que a tela de edição de UM escritório envia sem mexer em nada. */
    async function sameAsScreen(
      key: string,
      tenantId: string,
      over: Partial<UpdateUserInput> = {},
    ): Promise<UpdateUserInput> {
      const detail = await getUserDetail(ids[key], tenantId);
      if (!detail) throw new Error(`${key} não aparece em ${tenantId}`);
      const all = await prisma.permission.findMany({
        where: { id: { in: Object.values(perm) } },
      });
      return {
        name: detail.name,
        email: detail.email,
        jobRoleId: detail.jobRoleId,
        primaryDepartmentId: detail.primaryDepartmentId,
        additionalDepartmentIds: detail.additionalDepartmentIds,
        managerId: detail.managerId,
        status: "ACTIVE",
        permissions: all.map((p) => {
          const grant =
            detail.permissions[`${p.resource}:${p.action.toLowerCase()}`];
          return {
            resource: p.resource,
            action: p.action as never,
            granted: Boolean(grant?.granted),
            scope: (grant?.scope ?? "ALL") as never,
          };
        }),
        ...over,
      } as UpdateUserInput;
    }

    beforeAll(async () => {
      await prisma.tenant.createMany({
        data: TENANTS.map((id) => ({ id, slug: id, name: id })),
      });
      for (const [key, tenantId] of [
        ["a1", A],
        ["a2", A],
        ["b1", B],
      ] as const) {
        dept[key] = (
          await prisma.department.create({
            data: {
              tenantId,
              name: `${key}-${suffix}`,
              code: `${key}_${suffix}`.toUpperCase(),
            },
          })
        ).id;
      }
      const grants = async (list: [string, string][]) =>
        Promise.all(
          list.map(async ([r, a]) => ({
            permissionId: await permission(r, a),
            scope: "ALL",
          })),
        );
      roleA = (
        await prisma.role.create({
          data: {
            tenantId: A,
            name: `Advogado ${suffix}`,
            permissions: {
              create: await grants([
                ["processes", "VIEW"],
                ["clients", "VIEW"],
                ["clients", "DELETE"],
              ]),
            },
          },
        })
      ).id;
      roleB = (
        await prisma.role.create({
          data: {
            tenantId: B,
            name: `Secretaria ${suffix}`,
            permissions: { create: await grants([["clients", "VIEW"]]) },
          },
        })
      ).id;
      await permission("agreements", "VIEW");

      await makeUser("adminA", { role: "ADMIN" });
      await makeUser("adminB", { role: "ADMIN" });
      await makeUser("gestorA", {});
      await makeUser("gestorB", {});
      await link(A, "adminA", { legacyRole: "ADMIN", role: "owner" });
      await link(B, "adminB", { legacyRole: "ADMIN", role: "owner" });
      await link(A, "gestorA");
      await link(B, "gestorB");
    });

    afterAll(async () => {
      const userIds = Object.values(ids);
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
        where: {
          OR: [{ tenantId: { in: TENANTS } }, { actorId: { in: userIds } }],
        },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.department.deleteMany({
        where: { tenantId: { in: TENANTS } },
      });
      await prisma.role.deleteMany({ where: { tenantId: { in: TENANTS } } });
      await prisma.tenant.deleteMany({ where: { id: { in: TENANTS } } });
      await prisma.$disconnect();
    });

    describe("defeito 1 — remover o vínculo de B mexe nas permissões de A", () => {
      it("o bloqueio DENY de A sobrevive a edição + remoção feitas em B", async () => {
        // Pessoa em A (cargo de A, bloqueio de excluir clientes) e em B.
        await makeUser("dual", { roleId: roleA });
        const mA = await link(A, "dual", { roleId: roleA });
        await link(B, "dual", {
          rbacStatus: "REVIEW",
          legacyRole: "AUTHOR",
        });
        await prisma.userPermissionOverride.create({
          data: {
            userId: ids.dual,
            membershipId: mA.id,
            permissionId: await permission("clients", "DELETE"),
            effect: "DENY",
          },
        });
        const before = await effective("dual");
        expect(before["clients:delete"]).toBeUndefined();

        const membershipA = await membershipOf(A, "dual");

        // A tela de B não mostra o cargo de A. Salvar só o nome não toca no
        // vínculo de A.
        const screenB = await sameAsScreen("dual", B);
        expect(screenB.jobRoleId).toBeNull();
        await updateUser(
          ids.dual,
          { ...screenB, name: "dual renomeado" },
          ids.adminB,
          "ADMIN",
          B,
        );
        expect(await effective("dual")).toEqual(before);
        expect(await membershipOf(A, "dual")).toMatchObject({
          roleId: membershipA.roleId,
          rbacStatus: membershipA.rbacStatus,
        });
        expect(await overridesOf("dual")).toEqual([
          `${mA.id}:clients:DELETE:DENY`,
        ]);

        // PR 1B: o cargo em B é do vínculo de B — vale só em B.
        await updateUser(
          ids.dual,
          {
            ...screenB,
            jobRoleId: roleB,
            permissions: screenB.permissions.map((p) =>
              p.resource === "clients" && p.action === "VIEW"
                ? { ...p, granted: true, scope: "ALL" as never }
                : p,
            ),
          },
          ids.adminB,
          "ADMIN",
          B,
        );
        expect(await membershipOf(B, "dual")).toMatchObject({
          roleId: roleB,
        });
        expect(await effective("dual")).toEqual(before);
        expect(await membershipOf(A, "dual")).toMatchObject({
          roleId: membershipA.roleId,
        });

        // Liberar em B o que A bloqueia: a vaga única (pessoa, permissão) é
        // do bloqueio de A → recusado, nada muda.
        const screenB2 = await sameAsScreen("dual", B);
        await expect(
          updateUser(
            ids.dual,
            {
              ...screenB2,
              permissions: screenB2.permissions.map((p) =>
                p.resource === "clients" && p.action === "DELETE"
                  ? { ...p, granted: true, scope: "ALL" as never }
                  : p,
              ),
            },
            ids.adminB,
            "ADMIN",
            B,
          ),
        ).rejects.toMatchObject({ status: 409 });
        expect(await effective("dual")).toEqual(before);
        expect(await overridesOf("dual")).toEqual([
          `${mA.id}:clients:DELETE:DENY`,
        ]);

        // B remove a pessoa: nada muda em A.
        await removeUserFromTenant(ids.dual, ids.adminB, B, "ADMIN");
        expect(await effective("dual")).toEqual(before);
        expect(await overridesOf("dual")).toEqual([
          `${mA.id}:clients:DELETE:DENY`,
        ]);
      });

      it("remover B preserva ALLOW e DENY de A e nunca amplia o acesso em A", async () => {
        // Estado que a escrita dupla antiga produzia: bloqueio gravado no
        // vínculo de B, liberação no vínculo de A.
        await makeUser("dual2", { roleId: roleA });
        const mA = await link(A, "dual2", { roleId: roleA });
        const mB = await link(B, "dual2", { roleId: roleB });
        await prisma.userPermissionOverride.createMany({
          data: [
            {
              userId: ids.dual2,
              membershipId: mB.id,
              permissionId: await permission("processes", "VIEW"),
              effect: "DENY",
            },
            {
              userId: ids.dual2,
              membershipId: mA.id,
              permissionId: await permission("agreements", "VIEW"),
              effect: "ALLOW",
              scope: "SELF",
            },
          ],
        });
        const before = await effective("dual2");
        // PR 1B: o bloqueio gravado no vínculo de B não vale em A.
        expect(before["processes:view"]).toBe("ALL");
        expect(before["agreements:view"]).toBe("SELF");

        await removeUserFromTenant(ids.dual2, ids.adminB, B, "ADMIN");

        // A continua exatamente igual: o DENY de B fica desvinculado (não
        // vale em escritório nenhum) e a liberação de A segue no vínculo de A.
        expect(await effective("dual2")).toEqual(before);
        expect(await overridesOf("dual2")).toEqual([
          "sem-vinculo:processes:VIEW:DENY",
          `${mA.id}:agreements:VIEW:ALLOW`,
        ]);
      });

      it("override do vínculo removido nunca volta a valer, nem por backfill", async () => {
        await makeUser("saiu", { roleId: roleA });
        await link(A, "saiu", { roleId: roleA });
        const mB = await link(B, "saiu", {
          rbacStatus: "REVIEW",
          legacyRole: "AUTHOR",
        });
        await prisma.userPermissionOverride.createMany({
          data: [
            {
              userId: ids.saiu,
              membershipId: mB.id,
              permissionId: await permission("agreements", "VIEW"),
              effect: "ALLOW",
            },
            {
              userId: ids.saiu,
              membershipId: mB.id,
              permissionId: await permission("processes", "VIEW"),
              effect: "DENY",
            },
          ],
        });
        const before = await effective("saiu");
        await removeUserFromTenant(ids.saiu, ids.adminB, B, "ADMIN");

        // ALLOW de B: fora da tabela de overrides, guardado no histórico.
        // DENY de B: desvinculado. No PR 1B nenhum dos dois valia em A.
        const archived = await prisma.userPermissionOverrideArchive.findMany({
          where: { userId: ids.saiu },
        });
        expect(archived).toMatchObject([
          { membershipId: mB.id, tenantId: B, effect: "ALLOW" },
        ]);
        const rows = await prisma.userPermissionOverride.findMany({
          where: { userId: ids.saiu },
        });
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ effect: "DENY", membershipId: null });
        expect(rows[0].detachedAt).toBeInstanceOf(Date);
        // A não muda: a liberação de B nunca valeu em A e nada aparece.
        expect(before["agreements:view"]).toBeUndefined();
        expect(await effective("saiu")).toEqual(before);

        // Um vínculo novo PENDING (C) passa pelo backfill e fica ACTIVE: a
        // exceção que era de B não pode ser ligada a C.
        await link(C, "saiu", { rbacStatus: "PENDING", legacyRole: "AUTHOR" });
        await prisma.tenantMembership.update({
          where: { tenantId_userId: { tenantId: A, userId: ids.saiu } },
          data: { active: false },
        });
        const plans = await planMembershipRbacBackfill(prisma, {
          tenantIds: [C],
        });
        await applyMembershipRbacBackfill(prisma, plans);
        const after = await prisma.userPermissionOverride.findMany({
          where: { userId: ids.saiu },
        });
        expect(after).toHaveLength(1);
        expect(after[0].membershipId).toBeNull();
        expect(after[0].detachedAt).toEqual(rows[0].detachedAt);
      });
    });

    describe("defeito 2 — edição em B grava dados de outro escritório", () => {
      // Pessoa que saiu de A (vínculo inativo, ainda com o bloqueio de A e o
      // departamento adicional de A) e hoje só está em B. O cadastro global
      // ainda aponta para o gestor e o departamento de A.
      beforeAll(async () => {
        await makeUser("mudou", {
          roleId: roleB,
          primaryDepartmentId: dept.a1,
          managerId: ids.gestorA,
        });
        const mA = await link(A, "mudou", {
          active: false,
          roleId: roleA,
          primaryDepartmentId: dept.a1,
          managerUserId: ids.gestorA,
        });
        await link(B, "mudou", { roleId: roleB });
        await prisma.userDepartment.create({
          data: { userId: ids.mudou, departmentId: dept.a2 },
        });
        await prisma.userPermissionOverride.create({
          data: {
            userId: ids.mudou,
            membershipId: mA.id,
            permissionId: await permission("clients", "DELETE"),
            effect: "DENY",
          },
        });
      });

      const editInB = async (over: Partial<UpdateUserInput>) =>
        updateUser(
          ids.mudou,
          await sameAsScreen("mudou", B, {
            jobRoleId: roleB,
            primaryDepartmentId: dept.b1,
            additionalDepartmentIds: [],
            managerId: ids.gestorB,
            ...over,
          }),
          ids.adminB,
          "ADMIN",
          B,
        );

      it("recusa gestor de outro escritório, mesmo igual ao cadastro global", async () => {
        await expect(editInB({ managerId: ids.gestorA })).rejects.toMatchObject(
          { status: 400 },
        );
        expect((await membershipOf(B, "mudou")).managerUserId).toBeNull();
      });

      it("recusa departamento principal de outro escritório", async () => {
        await expect(
          editInB({ primaryDepartmentId: dept.a1 }),
        ).rejects.toMatchObject({ status: 400 });
        expect((await membershipOf(B, "mudou")).primaryDepartmentId).toBeNull();
      });

      it("recusa departamento adicional de outro escritório", async () => {
        await expect(
          editInB({ additionalDepartmentIds: [dept.a2] }),
        ).rejects.toMatchObject({ status: 400 });
      });

      it("recusa cargo de outro escritório", async () => {
        await expect(editInB({ jobRoleId: roleA })).rejects.toMatchObject({
          status: 400,
        });
      });

      it("salvar em B não apaga o bloqueio nem o departamento de A, nem reativa A", async () => {
        await editInB({});
        expect(await membershipOf(B, "mudou")).toMatchObject({
          roleId: roleB,
          primaryDepartmentId: dept.b1,
          managerUserId: ids.gestorB,
        });
        const mA = await membershipOf(A, "mudou");
        expect(mA.active).toBe(false);
        expect(await overridesOf("mudou")).toContain(
          `${mA.id}:clients:DELETE:DENY`,
        );
        expect(
          await prisma.userDepartment.count({
            where: { userId: ids.mudou, departmentId: dept.a2 },
          }),
        ).toBe(1);
      });
    });

    describe("reativação de vínculo", () => {
      it("reativar um vínculo inativo não devolve o RBAC sozinho", async () => {
        await makeUser("volta", { roleId: roleA });
        await link(A, "volta", { active: false, roleId: roleA });
        await link(B, "volta", { roleId: roleB });
        // Reativação por fora da aplicação (SQL/suporte).
        await prisma.tenantMembership.update({
          where: { tenantId_userId: { tenantId: A, userId: ids.volta } },
          data: { active: true },
        });
        expect(await membershipOf(A, "volta")).toMatchObject({
          active: true,
          rbacStatus: "REVIEW",
        });
      });
    });

    /** Grade da tela com UMA permissão trocada. */
    const toggled = (
      screen: UpdateUserInput,
      resource: string,
      action: string,
      granted: boolean,
    ): UpdateUserInput => ({
      ...screen,
      permissions: screen.permissions.map((p) =>
        p.resource === resource && p.action === action
          ? { ...p, granted, scope: "ALL" as never }
          : p,
      ),
    });

    const lastAudit = (key: string) =>
      prisma.auditLog.findFirstOrThrow({
        where: { entityType: "User", entityId: String(ids[key]) },
        orderBy: { id: "desc" },
      });

    describe("banco — triggers e CHECK valem por qualquer caminho (SQL)", () => {
      it("remoção por SQL desvincula o DENY; nada religa; ALLOW nunca fica desvinculado", async () => {
        await makeUser("sql", { roleId: roleA });
        const mA = await link(A, "sql", { roleId: roleA });
        const mB = await link(B, "sql", { roleId: roleB });
        const deny = await prisma.userPermissionOverride.create({
          data: {
            userId: ids.sql,
            membershipId: mB.id,
            permissionId: await permission("clients", "DELETE"),
            effect: "DENY",
          },
        });
        const allow = await prisma.userPermissionOverride.create({
          data: {
            userId: ids.sql,
            membershipId: mA.id,
            permissionId: await permission("agreements", "VIEW"),
            effect: "ALLOW",
            scope: "SELF",
          },
        });
        const before = await effective("sql");

        await prisma.$executeRaw`DELETE FROM "TenantMembership" WHERE "id" = ${mB.id}`;
        const detached = await prisma.userPermissionOverride.findUniqueOrThrow({
          where: { id: deny.id },
        });
        expect(detached.membershipId).toBeNull();
        expect(detached.detachedAt).toBeInstanceOf(Date);
        expect(await effective("sql")).toEqual(before);

        // Backfill antigo / SQL tentando religar ou limpar a marca: sem efeito.
        await prisma.$executeRaw`UPDATE "UserPermissionOverride" SET "membershipId" = ${mA.id}, "detachedAt" = NULL WHERE "id" = ${deny.id}`;
        expect(
          await prisma.userPermissionOverride.findUniqueOrThrow({
            where: { id: deny.id },
          }),
        ).toMatchObject({
          membershipId: null,
          detachedAt: detached.detachedAt,
        });

        // ALLOW desvinculado à mão ou já nascendo desvinculado: recusado.
        await expect(
          prisma.$executeRaw`UPDATE "UserPermissionOverride" SET "membershipId" = NULL WHERE "id" = ${allow.id}`,
        ).rejects.toThrow();
        const processesView = await permission("processes", "VIEW");
        await expect(
          prisma.$executeRaw`INSERT INTO "UserPermissionOverride" ("userId", "permissionId", "effect", "detachedAt") VALUES (${ids.sql}, ${processesView}, 'ALLOW', now())`,
        ).rejects.toThrow();
        expect(await effective("sql")).toEqual(before);
      });
    });

    describe("edição autorizada — revogar, liberar de novo, revisar reativação", () => {
      it("revoga e libera de novo só no vínculo deste escritório", async () => {
        await makeUser("solo", { roleId: roleA });
        const mA = await link(A, "solo", { roleId: roleA });
        const screen = await sameAsScreen("solo", A);

        await updateUser(
          ids.solo,
          toggled(screen, "clients", "DELETE", false),
          ids.adminA,
          "ADMIN",
          A,
        );
        expect((await effective("solo"))["clients:delete"]).toBeUndefined();
        expect(await overridesOf("solo")).toEqual([
          `${mA.id}:clients:DELETE:DENY`,
        ]);

        await updateUser(
          ids.solo,
          toggled(await sameAsScreen("solo", A), "clients", "DELETE", true),
          ids.adminA,
          "ADMIN",
          A,
        );
        expect((await effective("solo"))["clients:delete"]).toBe("ALL");
        expect(await overridesOf("solo")).toEqual([]);
      });

      it("vínculo reativado fica em REVIEW até a edição de um administrador, auditada", async () => {
        await makeUser("reat", { roleId: roleA });
        await link(A, "reat", { roleId: roleA });
        const where = {
          tenantId_userId: { tenantId: A, userId: ids.reat },
        };
        await prisma.tenantMembership.update({
          where,
          data: { active: false },
        });
        await prisma.tenantMembership.update({ where, data: { active: true } });
        expect(await membershipOf(A, "reat")).toMatchObject({
          rbacStatus: "REVIEW",
          rbacReviewReason: "VINCULO_REATIVADO",
        });

        await updateUser(
          ids.reat,
          await sameAsScreen("reat", A),
          ids.adminA,
          "ADMIN",
          A,
        );
        expect(await membershipOf(A, "reat")).toMatchObject({
          rbacStatus: "ACTIVE",
          rbacReviewReason: null,
          roleId: roleA,
        });
        const audit = await lastAudit("reat");
        expect(audit).toMatchObject({ tenantId: A, actorId: ids.adminA });
        expect(audit.changes).toMatchObject({
          before: { rbacStatus: "REVIEW" },
          after: { rbacStatus: "ACTIVE" },
          membershipReviewed: true,
        });
      });

      it("ALLOW de vínculo inativo não concede", async () => {
        await makeUser("inat", {});
        await link(B, "inat");
        const mA = await link(A, "inat", { active: false });
        await prisma.userPermissionOverride.create({
          data: {
            userId: ids.inat,
            membershipId: mA.id,
            permissionId: await permission("agreements", "VIEW"),
            effect: "ALLOW",
          },
        });
        expect((await effective("inat"))["agreements:view"]).toBeUndefined();
      });

      it("regra de outro escritório (vínculo inativo) em conflito → 409, nada muda", async () => {
        await makeUser("conflito", { roleId: roleB });
        const mA = await link(A, "conflito", { active: false, roleId: roleA });
        await link(B, "conflito", { roleId: roleB });
        await prisma.userPermissionOverride.create({
          data: {
            userId: ids.conflito,
            membershipId: mA.id,
            permissionId: await permission("clients", "DELETE"),
            effect: "DENY",
          },
        });
        const before = await effective("conflito");
        await expect(
          updateUser(
            ids.conflito,
            toggled(
              await sameAsScreen("conflito", B),
              "clients",
              "DELETE",
              true,
            ),
            ids.adminB,
            "ADMIN",
            B,
          ),
        ).rejects.toMatchObject({ status: 409 });
        expect(await effective("conflito")).toEqual(before);
        expect(await overridesOf("conflito")).toEqual([
          `${mA.id}:clients:DELETE:DENY`,
        ]);
      });

      it("DENY desvinculado sai quando o escritório grava a mesma permissão, e a auditoria conta", async () => {
        await makeUser("solto", { roleId: roleA });
        const mA = await link(A, "solto", { roleId: roleA });
        const mB = await link(B, "solto");
        await prisma.userPermissionOverride.create({
          data: {
            userId: ids.solto,
            membershipId: mB.id,
            permissionId: await permission("processes", "VIEW"),
            effect: "DENY",
          },
        });
        await removeUserFromTenant(ids.solto, ids.adminB, B, "ADMIN");
        // PR 1B: o DENY desvinculado não vale em escritório nenhum...
        expect((await effective("solto"))["processes:view"]).toBe("ALL");

        // ...mas ocupa a vaga (pessoa, permissão). A restringe processos a
        // SELF: o DENY desvinculado sai e a exceção de A entra.
        const screen = await sameAsScreen("solto", A);
        await updateUser(
          ids.solto,
          {
            ...screen,
            permissions: screen.permissions.map((p) =>
              p.resource === "processes" && p.action === "VIEW"
                ? { ...p, granted: true, scope: "SELF" as never }
                : p,
            ),
          },
          ids.adminA,
          "ADMIN",
          A,
        );
        expect((await effective("solto"))["processes:view"]).toBe("SELF");
        expect(await overridesOf("solto")).toEqual([
          `${mA.id}:processes:VIEW:ALLOW`,
        ]);
        expect((await lastAudit("solto")).changes).toMatchObject({
          detachedOverridesRemoved: 1,
        });
      });
    });

    describe("concorrência", () => {
      it("vínculo criado em outro escritório durante a edição → troca de e-mail recusada", async () => {
        await makeUser("conc", { roleId: roleA });
        await link(A, "conc", { roleId: roleA });
        let release!: () => void;
        const gate = new Promise<void>((resolve) => (release = resolve));
        let locked!: () => void;
        const holding = new Promise<void>((resolve) => (locked = resolve));
        // Outra transação (ex.: um convite em B) segura a trava da pessoa e
        // cria o vínculo em B, ainda sem commit.
        const other = prisma.$transaction(
          async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"legispro:user-membership"}), ${ids.conc}::int)`;
            await tx.tenantMembership.create({
              data: {
                tenantId: B,
                userId: ids.conc,
                role: "member",
                active: true,
                rbacStatus: "REVIEW",
                legacyRole: "AUTHOR",
              },
            });
            locked();
            await gate;
          },
          { timeout: 30_000 },
        );
        await holding;
        // PR 1B: e-mail é da conta (vale nos dois escritórios). A checagem
        // fora da transação ainda vê um escritório só; a de dentro, já com a
        // trava, vê o vínculo novo e recusa.
        const edit = updateUser(
          ids.conc,
          { ...(await sameAsScreen("conc", A)), email: email("conc-novo") },
          ids.adminA,
          "ADMIN",
          A,
        );
        await new Promise((resolve) => setTimeout(resolve, 500));
        release();
        await other;
        await expect(edit).rejects.toMatchObject({ status: 409 });
        expect(
          (await prisma.user.findUniqueOrThrow({ where: { id: ids.conc } }))
            .email,
        ).toBe(email("conc"));
      });

      it("edições simultâneas em A e B (sem mudar RBAC) e remoção não se atropelam", async () => {
        await makeUser("par", { roleId: roleA });
        const mA = await link(A, "par", { roleId: roleA });
        await link(B, "par", { rbacStatus: "REVIEW", legacyRole: "AUTHOR" });
        await prisma.userPermissionOverride.create({
          data: {
            userId: ids.par,
            membershipId: mA.id,
            permissionId: await permission("clients", "DELETE"),
            effect: "DENY",
          },
        });
        const before = await effective("par");
        const [screenA, screenB] = await Promise.all([
          sameAsScreen("par", A),
          sameAsScreen("par", B),
        ]);
        const results = await Promise.allSettled([
          updateUser(
            ids.par,
            { ...screenA, name: "par A" },
            ids.adminA,
            "ADMIN",
            A,
          ),
          updateUser(
            ids.par,
            { ...screenB, name: "par B" },
            ids.adminB,
            "ADMIN",
            B,
          ),
          removeUserFromTenant(ids.par, ids.adminB, B, "ADMIN"),
        ]);
        // A edição em A sempre passa; a de B pode perder a corrida para a
        // remoção (404). Em nenhum caso A muda.
        expect(results[0].status).toBe("fulfilled");
        expect(results[2].status).toBe("fulfilled");
        if (results[1].status === "rejected") {
          expect(results[1].reason).toMatchObject({ status: 404 });
        }
        expect(await effective("par")).toEqual(before);
        expect(await overridesOf("par")).toEqual([
          `${mA.id}:clients:DELETE:DENY`,
        ]);
      });
    });
  },
);
