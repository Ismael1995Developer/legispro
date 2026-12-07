/**
 * Feature-024 — provisão de escritório pela ponte, contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { provisionTenant } from "./provision-tenant";

describe.skipIf(!isLocalDb)(
  "provisionTenant (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const slugA = `prov-a-${suffix}`;
    const slugB = `prov-b-${suffix}`;
    const emailA = `titular-a-${suffix}@exemplo.com`;
    const emailB = `titular-b-${suffix}@exemplo.com`;

    afterAll(async () => {
      for (const slug of [slugA, slugB]) {
        const tenant = await prisma.tenant.findUnique({ where: { slug } });
        if (!tenant) continue;
        await prisma.systemOption.deleteMany({
          where: { tenantId: tenant.id },
        });
        await prisma.legalActionStage.deleteMany({
          where: { tenantId: tenant.id },
        });
        await prisma.legalActionPipeline.deleteMany({
          where: { tenantId: tenant.id },
        });
        await prisma.tenantMembership.deleteMany({
          where: { tenantId: tenant.id },
        });
        await prisma.rolePermission.deleteMany({
          where: { role: { tenantId: tenant.id } },
        });
        await prisma.user.deleteMany({
          where: { email: { in: [emailA, emailB] } },
        });
        await prisma.role.deleteMany({ where: { tenantId: tenant.id } });
        await prisma.tenantUnit.deleteMany({ where: { tenantId: tenant.id } });
        // A5.1A: cadastros garantem o departamento principal do escritório
        // (com auditoria da criação).
        await prisma.auditLog.deleteMany({ where: { tenantId: tenant.id } });
        await prisma.department.deleteMany({ where: { tenantId: tenant.id } });
        await prisma.tenant.delete({ where: { id: tenant.id } });
      }
      await prisma.$disconnect();
    });

    it("cria escritório, unidade, cargo Administrador e titular com troca de senha obrigatória", async () => {
      const result = await provisionTenant(prisma, {
        slug: slugA,
        name: "Escritório A",
        modules: ["processos"],
        owner: { name: "Titular A", email: emailA.toUpperCase() },
      });
      expect(result).toMatchObject({
        status: "PROVISIONED",
        tenantCreated: true,
        ownerCreated: true,
      });
      if (result.status !== "PROVISIONED") return;
      // Nenhuma senha sai da provisão: só o id, para emitir o link.
      expect(result).not.toHaveProperty("ownerTempPassword");
      expect(result.ownerUserId).toEqual(expect.any(Number));

      const tenant = await prisma.tenant.findUnique({ where: { slug: slugA } });
      expect(tenant?.entitlements).toEqual({
        modules: ["essencial", "processos"],
      });
      const user = await prisma.user.findUnique({ where: { email: emailA } });
      expect(user?.mustChangePassword).toBe(true);
      expect(user?.id).toBe(result.ownerUserId);
      const membership = await prisma.tenantMembership.findFirst({
        where: { userId: user!.id, tenantId: result.tenantId },
      });
      expect(membership).toMatchObject({ role: "owner", active: true });
      expect(
        await prisma.role.count({
          where: { tenantId: result.tenantId, name: "Administrador" },
        }),
      ).toBe(1);
      // PR 1A: o vínculo do titular nasce com o RBAC DESTE escritório.
      expect(membership).toMatchObject({
        legacyRole: "ADMIN",
        rbacStatus: "ACTIVE",
        roleId: user!.roleId,
      });
      const role = await prisma.role.findUniqueOrThrow({
        where: { id: membership!.roleId! },
      });
      expect(role.tenantId).toBe(result.tenantId);
    });

    it("repetir é idempotente: não duplica, não troca a senha e atualiza os módulos", async () => {
      const before = await prisma.user.findUnique({ where: { email: emailA } });
      const result = await provisionTenant(prisma, {
        slug: slugA,
        name: "Escritório A",
        modules: ["processos", "honorarios"],
        owner: { name: "Titular A", email: emailA },
      });
      expect(result).toMatchObject({
        status: "PROVISIONED",
        tenantCreated: false,
        ownerCreated: false,
        ownerUserId: null,
      });
      const after = await prisma.user.findUnique({ where: { email: emailA } });
      expect(after?.passwordHash).toBe(before?.passwordHash);
      const tenant = await prisma.tenant.findUnique({ where: { slug: slugA } });
      expect(tenant?.entitlements).toEqual({
        modules: ["essencial", "processos", "honorarios"],
      });
      expect(
        await prisma.role.count({
          where: { tenantId: tenant!.id, name: "Administrador" },
        }),
      ).toBe(1);
    });

    it("e-mail de titular que já é de OUTRO escritório não é anexado: conflito sem alterar nada", async () => {
      const result = await provisionTenant(prisma, {
        slug: slugB,
        name: "Escritório B",
        modules: [],
        owner: { name: "Outro", email: emailA },
      });
      expect(result).toEqual({ status: "OWNER_EMAIL_CONFLICT" });
      expect(await prisma.tenant.findUnique({ where: { slug: slugB } })).toBe(
        null,
      );
    });

    it("escritório suspenso não é reativado pela ponte", async () => {
      await provisionTenant(prisma, {
        slug: slugB,
        name: "Escritório B",
        modules: [],
        owner: { name: "Titular B", email: emailB },
      });
      await prisma.tenant.update({
        where: { slug: slugB },
        data: { status: "SUSPENDED" },
      });
      const result = await provisionTenant(prisma, {
        slug: slugB,
        name: "Escritório B",
        modules: ["processos"],
        owner: { name: "Titular B", email: emailB },
      });
      expect(result).toEqual({ status: "SLUG_TAKEN" });
    });
  },
);
