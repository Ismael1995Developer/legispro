/**
 * Fase 1.3A/1.3B — bootstrap do Platform Master contra o banco paralelo
 * real. Mesmo padrão dos arquivos irmãos (`fase-1-2f-final-audit...`,
 * `fase-1-2g-...`): `describe.skipIf` fora do paralelo.
 *
 *   DATABASE_URL="postgresql://legispro:legispro_paralelo_pw@localhost:5434/legispro_paralelo?schema=public" \
 *     npx vitest run src/lib/tenant/fase-1-3a-platform-master-bootstrap.integration.test.ts
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { isSafeTestDatabase } from "@/lib/test-support/database-guard";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  bootstrapPlatformMaster,
  PLATFORM_TENANT_ID,
  PLATFORM_TENANT_SLUG,
  PLATFORM_TENANT_NAME,
  PLATFORM_UNIT_NAME,
  PLATFORM_ADMIN_ROLE_NAME,
  type BootstrapMasterResult,
} from "@/lib/platform/bootstrap-master";
import { allPermissionPairs } from "@/lib/permissions/catalog";

const dbUrl = process.env.DATABASE_URL ?? "";
const isParaleloDb = isSafeTestDatabase(dbUrl);

function assertCreated(
  result: BootstrapMasterResult,
): asserts result is { status: "MASTER_CREATED"; userId: number } {
  if (result.status !== "MASTER_CREATED") {
    throw new Error(`esperava MASTER_CREATED, recebeu ${result.status}`);
  }
}
function assertExists(
  result: BootstrapMasterResult,
): asserts result is { status: "MASTER_EXISTS"; userId: number } {
  if (result.status !== "MASTER_EXISTS") {
    throw new Error(`esperava MASTER_EXISTS, recebeu ${result.status}`);
  }
}

describe.skipIf(!isParaleloDb)(
  "Fase 1.3A/1.3B — bootstrapPlatformMaster (banco paralelo)",
  () => {
    const prisma = new PrismaClient();
    const email = `master-1-3a-${Date.now()}@teste-audit.local`;

    beforeAll(() => {
      if (!isSafeTestDatabase(process.env.DATABASE_URL ?? "")) {
        throw new Error(
          "Recusando rodar: DATABASE_URL não é o banco paralelo.",
        );
      }
    });

    afterAll(async () => {
      // Limpeza: tenant leadforge-platform e tudo que pende dele. Nunca
      // mexe no tenant Karine (nem existe neste bootstrap).
      const user = await prisma.user.findUnique({ where: { email } });
      await prisma.tenantMembership.deleteMany({
        where: { tenantId: PLATFORM_TENANT_ID },
      });
      await prisma.rolePermission.deleteMany({
        where: { role: { tenantId: PLATFORM_TENANT_ID } },
      });
      await prisma.role.deleteMany({
        where: { tenantId: PLATFORM_TENANT_ID },
      });
      await prisma.tenantUnit.deleteMany({
        where: { tenantId: PLATFORM_TENANT_ID },
      });
      if (user) {
        await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
      }
      await prisma.tenant
        .delete({ where: { id: PLATFORM_TENANT_ID } })
        .catch(() => {});
      await prisma.$disconnect();
    });

    it("valida nome/e-mail obrigatórios antes de tocar no banco", async () => {
      await expect(
        bootstrapPlatformMaster(prisma, {
          name: "  ",
          email: "x@y.com",
          password: "senha-valida-123",
        }),
      ).rejects.toThrow(/obrigatórios/);
      await expect(
        bootstrapPlatformMaster(prisma, {
          name: "Master",
          email: "  ",
          password: "senha-valida-123",
        }),
      ).rejects.toThrow(/obrigatórios/);
    });

    it("senha curta demais é rejeitada ANTES de criar qualquer coisa", async () => {
      const before = await prisma.tenant.findUnique({
        where: { id: PLATFORM_TENANT_ID },
      });
      expect(before).toBeNull();

      await expect(
        bootstrapPlatformMaster(prisma, {
          name: "Master Curto",
          email: `curta-1-3a-${Date.now()}@teste-audit.local`,
          password: "123",
        }),
      ).rejects.toThrow(/no mínimo/);

      const after = await prisma.tenant.findUnique({
        where: { id: PLATFORM_TENANT_ID },
      });
      expect(after).toBeNull();
    });

    it("1ª execução: cria Tenant leadforge-platform, TenantUnit primária, Role Administrador e o Master com membership owner", async () => {
      const result = await bootstrapPlatformMaster(prisma, {
        name: "Platform Master",
        email,
        password: "senha-inicial-do-master-123",
      });
      assertCreated(result);
      expect(typeof result.userId).toBe("number");

      const tenant = await prisma.tenant.findUnique({
        where: { id: PLATFORM_TENANT_ID },
      });
      expect(tenant).toMatchObject({
        id: PLATFORM_TENANT_ID,
        slug: PLATFORM_TENANT_SLUG,
        name: PLATFORM_TENANT_NAME,
        status: "ACTIVE",
      });

      const unit = await prisma.tenantUnit.findFirst({
        where: { tenantId: PLATFORM_TENANT_ID, isPrimary: true },
      });
      expect(unit).toMatchObject({
        name: PLATFORM_UNIT_NAME,
        isPrimary: true,
        active: true,
      });

      const role = await prisma.role.findFirst({
        where: { tenantId: PLATFORM_TENANT_ID, name: PLATFORM_ADMIN_ROLE_NAME },
      });
      expect(role).not.toBeNull();
      expect(role?.isSystem).toBe(true);
      const grantedPermissions = await prisma.rolePermission.count({
        where: { roleId: role!.id },
      });
      expect(grantedPermissions).toBe(allPermissionPairs().length);

      const user = await prisma.user.findUniqueOrThrow({
        where: { id: result.userId },
      });
      expect(user.email).toBe(email);
      expect(user.role).toBe("ADMIN");
      expect(user.status).toBe("ACTIVE");
      expect(user.active).toBe(true);
      expect(user.roleId).toBe(role!.id);
      expect(user.mustChangePassword).toBe(true);
      // Nunca em texto puro — sempre um hash bcrypt válido.
      expect(user.passwordHash).not.toBe("senha-inicial-do-master-123");
      expect(
        await bcrypt.compare(
          "senha-inicial-do-master-123",
          user.passwordHash ?? "",
        ),
      ).toBe(true);

      const membership = await prisma.tenantMembership.findFirst({
        where: { tenantId: PLATFORM_TENANT_ID, userId: result.userId },
      });
      expect(membership).toMatchObject({
        tenantId: PLATFORM_TENANT_ID,
        userId: result.userId,
        role: "owner",
        active: true,
      });
    });

    it("2ª execução (mesmo e-mail, senha DIFERENTE): MASTER_EXISTS, mesmo userId, NADA duplicado, senha original intacta", async () => {
      const before = await prisma.user.findUniqueOrThrow({ where: { email } });
      const passwordHashBefore = before.passwordHash;

      const result = await bootstrapPlatformMaster(prisma, {
        name: "Platform Master",
        email,
        password: "uma-senha-completamente-diferente-456",
      });

      assertExists(result);
      expect(result.userId).toBe(before.id);

      const after = await prisma.user.findUniqueOrThrow({ where: { email } });
      // MUITO IMPORTANTE: a senha NUNCA é resetada numa segunda execução.
      expect(after.passwordHash).toBe(passwordHashBefore);
      expect(
        await bcrypt.compare(
          "senha-inicial-do-master-123",
          after.passwordHash ?? "",
        ),
      ).toBe(true);
      expect(
        await bcrypt.compare(
          "uma-senha-completamente-diferente-456",
          after.passwordHash ?? "",
        ),
      ).toBe(false);

      // Nenhuma duplicação: 1 tenant, 1 unit primária, 1 role Administrador,
      // 1 membership, 1 usuário com este e-mail.
      const tenantCount = await prisma.tenant.count({
        where: { id: PLATFORM_TENANT_ID },
      });
      expect(tenantCount).toBe(1);
      const unitCount = await prisma.tenantUnit.count({
        where: { tenantId: PLATFORM_TENANT_ID, isPrimary: true },
      });
      expect(unitCount).toBe(1);
      const roleCount = await prisma.role.count({
        where: { tenantId: PLATFORM_TENANT_ID, name: PLATFORM_ADMIN_ROLE_NAME },
      });
      expect(roleCount).toBe(1);
      const membershipCount = await prisma.tenantMembership.count({
        where: { tenantId: PLATFORM_TENANT_ID, userId: before.id },
      });
      expect(membershipCount).toBe(1);
      const userCount = await prisma.user.count({ where: { email } });
      expect(userCount).toBe(1);
    });

    describe("Fase 1.3B (SECURITY-1) — MASTER_EMAIL_CONFLICT: e-mail já usado por alguém que não é o Master de verdade", () => {
      const OTHER_TENANT_ID = "aud3-other-tenant";
      let conflictUserId: number | undefined;

      afterEach(async () => {
        if (conflictUserId) {
          await prisma.tenantMembership.deleteMany({
            where: { userId: conflictUserId },
          });
          await prisma.user
            .delete({ where: { id: conflictUserId } })
            .catch(() => {});
          conflictUserId = undefined;
        }
      });

      afterAll(async () => {
        await prisma.tenant
          .delete({ where: { id: OTHER_TENANT_ID } })
          .catch(() => {});
      });

      it("usuário existe mas está em OUTRO tenant (nenhuma membership em leadforge-platform) → MASTER_EMAIL_CONFLICT", async () => {
        await prisma.tenant.upsert({
          where: { id: OTHER_TENANT_ID },
          update: {},
          create: {
            id: OTHER_TENANT_ID,
            slug: OTHER_TENANT_ID,
            name: "Outro tenant (1.3B)",
          },
        });
        const conflictEmail = `conflict-outro-tenant-${Date.now()}@teste-audit.local`;
        const user = await prisma.user.create({
          data: {
            name: "Usuário de outro tenant",
            email: conflictEmail,
            passwordHash: "x",
          },
        });
        conflictUserId = user.id;
        await prisma.tenantMembership.create({
          data: {
            tenantId: OTHER_TENANT_ID,
            userId: user.id,
            role: "owner",
            active: true,
          },
        });

        const result = await bootstrapPlatformMaster(prisma, {
          name: "Tentativa",
          email: conflictEmail,
          password: "qualquer-senha-123",
        });
        expect(result.status).toBe("MASTER_EMAIL_CONFLICT");
        expect(result).not.toHaveProperty("userId");
      });

      it("usuário existe SEM nenhuma membership → MASTER_EMAIL_CONFLICT", async () => {
        const conflictEmail = `conflict-sem-membership-${Date.now()}@teste-audit.local`;
        const user = await prisma.user.create({
          data: {
            name: "Usuário sem membership",
            email: conflictEmail,
            passwordHash: "x",
          },
        });
        conflictUserId = user.id;

        const result = await bootstrapPlatformMaster(prisma, {
          name: "Tentativa",
          email: conflictEmail,
          password: "qualquer-senha-123",
        });
        expect(result.status).toBe("MASTER_EMAIL_CONFLICT");
        expect(result).not.toHaveProperty("userId");

        // Nenhuma alteração automática: continua sem membership nenhuma.
        const membershipCount = await prisma.tenantMembership.count({
          where: { userId: user.id },
        });
        expect(membershipCount).toBe(0);
      });

      it("membership em leadforge-platform REVOGADA (active:false) → MASTER_EMAIL_CONFLICT", async () => {
        const conflictEmail = `conflict-revogada-${Date.now()}@teste-audit.local`;
        const user = await prisma.user.create({
          data: {
            name: "Usuário revogado",
            email: conflictEmail,
            passwordHash: "x",
          },
        });
        conflictUserId = user.id;
        await prisma.tenantMembership.create({
          data: {
            tenantId: PLATFORM_TENANT_ID,
            userId: user.id,
            role: "owner",
            active: false,
          },
        });

        const result = await bootstrapPlatformMaster(prisma, {
          name: "Tentativa",
          email: conflictEmail,
          password: "qualquer-senha-123",
        });
        expect(result.status).toBe("MASTER_EMAIL_CONFLICT");
        expect(result).not.toHaveProperty("userId");

        // Nenhuma reativação automática.
        const membership = await prisma.tenantMembership.findFirstOrThrow({
          where: { userId: user.id, tenantId: PLATFORM_TENANT_ID },
        });
        expect(membership.active).toBe(false);
      });

      it("membership em leadforge-platform com role='member' (não owner) → MASTER_EMAIL_CONFLICT", async () => {
        const conflictEmail = `conflict-member-${Date.now()}@teste-audit.local`;
        const user = await prisma.user.create({
          data: {
            name: "Usuário member",
            email: conflictEmail,
            passwordHash: "x",
          },
        });
        conflictUserId = user.id;
        await prisma.tenantMembership.create({
          data: {
            tenantId: PLATFORM_TENANT_ID,
            userId: user.id,
            role: "member",
            active: true,
          },
        });

        const result = await bootstrapPlatformMaster(prisma, {
          name: "Tentativa",
          email: conflictEmail,
          password: "qualquer-senha-123",
        });
        expect(result.status).toBe("MASTER_EMAIL_CONFLICT");
        expect(result).not.toHaveProperty("userId");

        // Nenhuma promoção automática a owner.
        const membership = await prisma.tenantMembership.findFirstOrThrow({
          where: { userId: user.id, tenantId: PLATFORM_TENANT_ID },
        });
        expect(membership.role).toBe("member");
      });

      it("membership em leadforge-platform ATIVA com role='owner' → MASTER_EXISTS (o único caso legítimo)", async () => {
        const conflictEmail = `owner-legitimo-${Date.now()}@teste-audit.local`;
        const user = await prisma.user.create({
          data: {
            name: "Owner legítimo",
            email: conflictEmail,
            passwordHash: "x",
          },
        });
        conflictUserId = user.id;
        await prisma.tenantMembership.create({
          data: {
            tenantId: PLATFORM_TENANT_ID,
            userId: user.id,
            role: "owner",
            active: true,
          },
        });

        const result = await bootstrapPlatformMaster(prisma, {
          name: "Tentativa",
          email: conflictEmail,
          password: "qualquer-senha-123",
        });
        assertExists(result);
        expect(result.userId).toBe(user.id);
      });
    });
  },
);
