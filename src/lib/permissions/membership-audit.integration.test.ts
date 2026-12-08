/**
 * Hotfix PR 1A — conferência de integridade (`auditMembershipRbac`) contra
 * PostgreSQL REAL (TEST_DATABASE_URL; sem a variável a suíte é pulada). Cada
 * cenário fica no seu próprio escritório e a conferência é recortada por
 * escritório, para não depender do resto do banco.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { auditMembershipRbac } from "./membership-audit";
import {
  applyMembershipRbacBackfill,
  planMembershipRbacBackfill,
} from "./membership-backfill";

describe.skipIf(!isLocalDb)(
  "Hotfix PR 1A — conferência de integridade do RBAC por vínculo",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const T = (name: string) => `aud-${name}-${suffix}`;
    const tenants: string[] = [];
    const userIds: number[] = [];
    let processesView: number;
    let clientsView: number;

    async function office(name: string) {
      const id = T(name);
      tenants.push(id);
      await prisma.tenant.create({ data: { id, slug: id, name: id } });
      const role = await prisma.role.create({
        data: {
          tenantId: id,
          name: `Advogado ${name}`,
          permissions: {
            create: [
              { permissionId: processesView, scope: "DEPARTMENT" },
              { permissionId: clientsView, scope: "ALL" },
            ],
          },
        },
      });
      const department = await prisma.department.create({
        data: { tenantId: id, name: `d-${id}`, code: `D_${id}`.toUpperCase() },
      });
      return { id, roleId: role.id, departmentId: department.id };
    }

    async function person(global: { role?: string; roleId?: number | null }) {
      const user = await prisma.user.create({
        data: {
          name: "pessoa",
          email: `${randomUUID()}@auditoria-teste.local`,
          passwordHash: "!sem-login",
          status: "ACTIVE",
          active: true,
          role: global.role ?? "LAWYER",
          roleId: global.roleId ?? null,
        },
      });
      userIds.push(user.id);
      return user.id;
    }

    beforeAll(async () => {
      const upsert = (resource: string, action: string) =>
        prisma.permission.upsert({
          where: { resource_action: { resource, action } },
          create: { resource, action },
          update: {},
        });
      processesView = (await upsert("processes", "VIEW")).id;
      clientsView = (await upsert("clients", "VIEW")).id;
    });

    afterAll(async () => {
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
        where: { tenantId: { in: tenants } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.department.deleteMany({
        where: { tenantId: { in: tenants } },
      });
      await prisma.role.deleteMany({ where: { tenantId: { in: tenants } } });
      await prisma.tenant.deleteMany({ where: { id: { in: tenants } } });
      await prisma.$disconnect();
    });

    it("escritório limpo, depois do backfill: ok, sem escalada nem perda", async () => {
      const F = await office("limpo");
      const id = await person({ roleId: F.roleId });
      await prisma.tenantMembership.create({
        data: { tenantId: F.id, userId: id, role: "member", active: true },
      });
      await prisma.userPermissionOverride.create({
        data: { userId: id, permissionId: processesView, effect: "DENY" },
      });

      const before = await auditMembershipRbac(prisma, { tenantIds: [F.id] });
      expect(before.memberships.active.PENDING).toBe(1);
      expect(before.overrides.unattached).toEqual({ ALLOW: 0, DENY: 1 });
      expect(before.ok).toBe(false); // pendente

      await applyMembershipRbacBackfill(
        prisma,
        await planMembershipRbacBackfill(prisma, { tenantIds: [F.id] }),
      );
      const after = await auditMembershipRbac(prisma, { tenantIds: [F.id] });
      expect(after.memberships.active).toEqual({
        PENDING: 0,
        ACTIVE: 1,
        REVIEW: 0,
      });
      expect(after.overrides.activeMembership).toEqual({ ALLOW: 0, DENY: 1 });
      expect(after.effective).toMatchObject({
        compared: 1,
        escalations: 0,
        reductions: 0,
        usersLosingAllAccess: 0,
      });
      expect(after.ok).toBe(true);

      // Idempotente: rodar de novo não muda nada.
      const again = await planMembershipRbacBackfill(prisma, {
        tenantIds: [F.id],
      });
      expect(again).toHaveLength(0);
    });

    it("DENY de outro vínculo: o vínculo liberaria o que hoje é negado → escalada", async () => {
      const D = await office("deny");
      const E = await office("deny2");
      const id = await person({ roleId: D.roleId });
      const mD = await prisma.tenantMembership.create({
        data: {
          tenantId: D.id,
          userId: id,
          role: "member",
          active: true,
          rbacStatus: "ACTIVE",
          legacyRole: "LAWYER",
          roleId: D.roleId,
        },
      });
      const mE = await prisma.tenantMembership.create({
        data: {
          tenantId: E.id,
          userId: id,
          role: "member",
          active: true,
          rbacStatus: "REVIEW",
          legacyRole: "AUTHOR",
        },
      });
      await prisma.userPermissionOverride.create({
        data: {
          userId: id,
          membershipId: mE.id,
          permissionId: processesView,
          effect: "DENY",
        },
      });
      const report = await auditMembershipRbac(prisma, {
        tenantIds: [D.id, E.id],
      });
      expect(report.effective.escalations).toBe(1);
      expect(report.effective.escalationMembershipIds).toEqual([mD.id]);
      expect(report.ok).toBe(false);

      // Removido o vínculo de E, o DENY fica desvinculado e a escalada
      // continua apontada (não some da conferência).
      await prisma.tenantMembership.delete({ where: { id: mE.id } });
      const afterRemoval = await auditMembershipRbac(prisma, {
        tenantIds: [D.id, E.id],
      });
      expect(afterRemoval.overrides.detached).toEqual({ ALLOW: 0, DENY: 1 });
      expect(afterRemoval.effective.escalations).toBe(1);
    });

    it("escopo mais largo no vínculo, administrador por vínculo e perda total", async () => {
      const G = await office("escopo");
      // Hoje: cargo global restringido a SELF por override legado. No
      // vínculo: o cargo dá DEPARTMENT e o override não foi ligado.
      const largo = await person({ roleId: G.roleId });
      await prisma.userPermissionOverride.create({
        data: {
          userId: largo,
          permissionId: processesView,
          effect: "ALLOW",
          scope: "SELF",
        },
      });
      await prisma.tenantMembership.create({
        data: {
          tenantId: G.id,
          userId: largo,
          role: "member",
          active: true,
          rbacStatus: "ACTIVE",
          legacyRole: "LAWYER",
          roleId: G.roleId,
        },
      });
      // Vínculo ADMIN de quem hoje não é administrador.
      const admin = await person({ role: "LAWYER" });
      await prisma.tenantMembership.create({
        data: {
          tenantId: G.id,
          userId: admin,
          role: "member",
          active: true,
          rbacStatus: "ACTIVE",
          legacyRole: "ADMIN",
        },
      });
      // Tem acesso hoje e o único vínculo está em REVIEW.
      const perde = await person({ roleId: G.roleId });
      await prisma.tenantMembership.create({
        data: {
          tenantId: G.id,
          userId: perde,
          role: "member",
          active: true,
          rbacStatus: "REVIEW",
          legacyRole: "AUTHOR",
        },
      });

      const report = await auditMembershipRbac(prisma, { tenantIds: [G.id] });
      expect(report.effective.escalations).toBe(2);
      expect(report.admin.membershipAdminWithoutGlobal).toBe(1);
      expect(report.orphanOverrides).toBe(1);
      expect(report.effective.usersLosingAllAccess).toBe(1);
      expect(report.effective.usersLosingAllAccessIds).toEqual([perde]);
      expect(report.effective.reductions).toBe(1);
      expect(report.ok).toBe(false);
    });

    it("gestor e departamentos de outro escritório são apontados", async () => {
      const H = await office("cruz");
      const I = await office("cruz2");
      const gestor = await person({});
      await prisma.tenantMembership.create({
        data: { tenantId: I.id, userId: gestor, role: "member", active: true },
      });
      const id = await person({});
      await prisma.tenantMembership.create({
        data: {
          tenantId: H.id,
          userId: id,
          role: "member",
          active: true,
          rbacStatus: "ACTIVE",
          legacyRole: "AUTHOR",
          roleId: I.roleId,
          primaryDepartmentId: I.departmentId,
          managerUserId: gestor,
        },
      });
      await prisma.userDepartment.create({
        data: { userId: id, departmentId: I.departmentId },
      });
      const report = await auditMembershipRbac(prisma, { tenantIds: [H.id] });
      expect(report.crossTenant).toEqual({
        role: 1,
        primaryDepartment: 1,
        manager: 1,
        additionalDepartmentWithoutMembership: 1,
      });
      expect(report.ok).toBe(false);
    });

    it("vínculos ativos e inativos por status e overrides por situação", async () => {
      const J = await office("contagem");
      const id = await person({});
      const inactive = await prisma.tenantMembership.create({
        data: {
          tenantId: J.id,
          userId: id,
          role: "member",
          active: false,
          rbacStatus: "REVIEW",
          legacyRole: "AUTHOR",
        },
      });
      await prisma.userPermissionOverride.create({
        data: {
          userId: id,
          membershipId: inactive.id,
          permissionId: clientsView,
          effect: "ALLOW",
        },
      });
      const report = await auditMembershipRbac(prisma, { tenantIds: [J.id] });
      expect(report.memberships.inactive).toEqual({
        PENDING: 0,
        ACTIVE: 0,
        REVIEW: 1,
      });
      expect(report.overrides.inactiveMembership).toEqual({
        ALLOW: 1,
        DENY: 0,
      });
      // ALLOW de vínculo inativo não concede hoje: ninguém perde acesso.
      expect(report.effective.usersLosingAllAccess).toBe(0);
    });
  },
);
