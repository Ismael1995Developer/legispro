/**
 * Dois escritórios + um usuário compartilhado: exclusão física a partir de A
 * não pode apagar o vínculo em B; o caminho certo é remover só o membership.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import {
  deleteUser,
  removeUserFromTenant,
  updateUser,
  UserHasOtherMembershipsError,
} from "./repository";

describe.skipIf(!isSafeTestDatabase(process.env.DATABASE_URL))(
  "deleteUser multi-tenant — usuário compartilhado (banco de teste)",
  () => {
    const prisma = new PrismaClient();
    const suffix = `mt-del-${Date.now()}`;
    const T_A = `test-del-a-${suffix}`;
    const T_B = `test-del-b-${suffix}`;
    let adminA: { id: number };
    let shared: { id: number };

    beforeAll(async () => {
      await prisma.tenant.createMany({
        data: [
          { id: T_A, slug: T_A, name: `A ${suffix}` },
          { id: T_B, slug: T_B, name: `B ${suffix}` },
        ],
      });
      adminA = await prisma.user.create({
        data: {
          name: "Admin A",
          email: `admin-a-${suffix}@teste-mt.local`,
          passwordHash: "!sem-login",
          status: "ACTIVE",
          role: "ADMIN",
        },
      });
      shared = await prisma.user.create({
        data: {
          name: "Compartilhado",
          email: `shared-${suffix}@teste-mt.local`,
          passwordHash: "!sem-login",
          status: "INACTIVE",
          role: "AUTHOR",
        },
      });
      await prisma.tenantMembership.createMany({
        data: [
          { tenantId: T_A, userId: adminA.id, role: "owner", active: true },
          { tenantId: T_A, userId: shared.id, role: "member", active: true },
          { tenantId: T_B, userId: shared.id, role: "member", active: true },
        ],
      });
    });

    afterAll(async () => {
      await prisma.tenantMembership.deleteMany({
        where: { tenantId: { in: [T_A, T_B] } },
      });
      await prisma.user.deleteMany({
        where: {
          email: {
            in: [
              `admin-a-${suffix}@teste-mt.local`,
              `shared-${suffix}@teste-mt.local`,
            ],
          },
        },
      });
      // PR 1B: a auditoria guarda o escritório (FK Restrict, retenção).
      await prisma.auditLog.deleteMany({
        where: { tenantId: { in: [T_A, T_B] } },
      });
      await prisma.tenant.deleteMany({ where: { id: { in: [T_A, T_B] } } });
      await prisma.$disconnect();
    });

    it("deleteUser a partir de A recusa e preserva o membership em B", async () => {
      await expect(
        deleteUser(shared.id, adminA.id, T_A, "ADMIN"),
      ).rejects.toBeInstanceOf(UserHasOtherMembershipsError);

      const stillInB = await prisma.tenantMembership.findFirst({
        where: { tenantId: T_B, userId: shared.id, active: true },
      });
      expect(stillInB).not.toBeNull();
      expect(
        await prisma.user.findUnique({ where: { id: shared.id } }),
      ).not.toBeNull();
    });

    it("updateUser não desativa globalmente a conta compartilhada", async () => {
      await expect(
        updateUser(
          shared.id,
          {
            name: "Compartilhado",
            email: `shared-${suffix}@teste-mt.local`,
            status: "SUSPENDED",
            additionalDepartmentIds: [],
            password: "",
            permissions: [],
          },
          adminA.id,
          "ADMIN",
          T_A,
        ),
      ).rejects.toBeInstanceOf(UserHasOtherMembershipsError);
      const row = await prisma.user.findUniqueOrThrow({
        where: { id: shared.id },
      });
      expect(row.status).toBe("INACTIVE");
    });

    it("removeUserFromTenant em A mantém o usuário e o vínculo em B", async () => {
      // Precisa ACTIVE para o gestor; o compartilhado está INACTIVE — ok para unlink.
      await removeUserFromTenant(shared.id, adminA.id, T_A, "ADMIN");

      expect(
        await prisma.tenantMembership.findFirst({
          where: { tenantId: T_A, userId: shared.id },
        }),
      ).toBeNull();
      expect(
        await prisma.tenantMembership.findFirst({
          where: { tenantId: T_B, userId: shared.id, active: true },
        }),
      ).not.toBeNull();
      expect(
        await prisma.user.findUnique({ where: { id: shared.id } }),
      ).not.toBeNull();
    });

    it("depois de só restar B, deleteUser a partir de B exclui a conta", async () => {
      // Admin em B para poder excluir
      await prisma.tenantMembership.create({
        data: {
          tenantId: T_B,
          userId: adminA.id,
          role: "owner",
          active: true,
        },
      });
      await deleteUser(shared.id, adminA.id, T_B, "ADMIN");
      expect(
        await prisma.user.findUnique({ where: { id: shared.id } }),
      ).toBeNull();
      expect(
        await prisma.tenantMembership.count({
          where: { userId: shared.id },
        }),
      ).toBe(0);
    });
  },
);
