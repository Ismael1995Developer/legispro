/**
 * PR 1B sobre o hotfix do PR 1A — validação integrada contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 *
 * Complementa `membership-authz` e `membership-hotfix` nos pontos que eles
 * não exercitam pela sessão real (JWT + banco):
 * - sem fallback para o cadastro global: `User.role = ADMIN`, cargo global e
 *   override legado (sem vínculo) não dão nada;
 * - vínculo inativo que ainda diz `ADMIN`/`ACTIVE`, vínculo reativado (REVIEW)
 *   e escritório suspenso: sem papel, sem escritório, sem acesso;
 * - administrador da plataforma: allowlist E vínculo `ADMIN` ativo no
 *   escritório da plataforma; ser ADMIN de um escritório cliente não basta;
 * - revogação: token emitido antes de `revokeUserSessions` morre em todos os
 *   escritórios da conta; sem vínculo restante, a sessão fica sem escritório.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Sessão real (JWT + banco); só o cookie da requisição é simulado.
const cookieJar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      cookieJar.has(name) ? { value: cookieJar.get(name)! } : undefined,
    set: vi.fn(),
    delete: vi.fn(),
  })),
}));

// Escritório da plataforma próprio desta suíte: o real não é tocado.
const PLATFORM = vi.hoisted(
  () => `val-plat-${Math.random().toString(36).slice(2, 10)}`,
);
vi.mock("@/lib/platform/bootstrap-master", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/platform/bootstrap-master")>()),
  PLATFORM_TENANT_ID: PLATFORM,
}));

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import {
  authorizeInTenant,
  getCurrentUser,
  requireAdmin,
  requirePlatformAdmin,
  signToken,
} from "@/lib/auth";
import {
  removeUserFromTenant,
  revokeUserSessions,
} from "@/lib/users/repository";
import { ACTIVE_TENANT_COOKIE } from "@/lib/tenant/active-membership";
import { can } from "./engine";
import { getEffectivePermissions, tenantGrant } from "./repository";

describe.skipIf(!isLocalDb)(
  "PR 1B — validação integrada sobre o hotfix (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const A = `val-a-${suffix}`;
    const B = `val-b-${suffix}`;
    const S = `val-s-${suffix}`; // escritório suspenso
    const TENANTS = [A, B, S, PLATFORM];
    const email = (who: string) => `${who}-${suffix}@validacao-teste.local`;
    const ids: Record<string, number> = {};
    const perm: Record<string, number> = {};
    let roleA: number; // A: processos e clientes, todos

    const SECRET = "v".repeat(40); // segredo só de teste, gerado
    const ORIGINAL_SECRET = process.env.JWT_SECRET;
    const ORIGINAL_PLATFORM_ADMINS = process.env.PLATFORM_ADMIN_USER_IDS;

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

    /** Cadastro global ENGANOSO de propósito: ADMIN e o cargo de A. */
    async function makeUser(key: string) {
      ids[key] = (
        await prisma.user.create({
          data: {
            name: key,
            email: email(key),
            passwordHash: "!sem-login",
            status: "ACTIVE",
            active: true,
            adultDeclaredAt: new Date("2026-01-01T00:00:00Z"),
            role: "ADMIN",
            roleId: roleA,
          },
        })
      ).id;
      return ids[key];
    }

    function link(
      tenantId: string,
      key: string,
      rbac: {
        active?: boolean;
        rbacStatus?: string;
        legacyRole?: string;
        roleId?: number | null;
      } = {},
    ) {
      return prisma.tenantMembership.create({
        data: {
          tenantId,
          userId: ids[key],
          active: rbac.active ?? true,
          rbacStatus: rbac.rbacStatus ?? "ACTIVE",
          legacyRole: rbac.legacyRole ?? "LAWYER",
          roleId: rbac.roleId ?? null,
        },
      });
    }

    const tokenFor = (key: string) =>
      signToken({ userId: ids[key], email: email(key), role: "ADMIN" });

    /** Requisição com o token dado (e, se houver, o escritório ativo). */
    function request(token: string, activeTenant?: string) {
      cookieJar.clear();
      cookieJar.set("blog_session", token);
      if (activeTenant) cookieJar.set(ACTIVE_TENANT_COOKIE, activeTenant);
    }

    async function sessionAs(key: string, activeTenant?: string) {
      request(tokenFor(key), activeTenant);
      return getCurrentUser();
    }

    beforeAll(async () => {
      process.env.JWT_SECRET = SECRET;
      for (const id of TENANTS) {
        await prisma.tenant.create({
          data: {
            id,
            slug: id,
            name: id,
            status: id === S ? "SUSPENDED" : "ACTIVE",
          },
        });
      }
      roleA = (
        await prisma.role.create({
          data: {
            tenantId: A,
            name: `Advogado ${suffix}`,
            permissions: {
              create: [
                {
                  permissionId: await permission("processes", "VIEW"),
                  scope: "ALL",
                },
                {
                  permissionId: await permission("clients", "VIEW"),
                  scope: "ALL",
                },
              ],
            },
          },
        })
      ).id;
      await permission("users", "MANAGE");

      await makeUser("adminA");
      await makeUser("adminB");
      await link(A, "adminA", { legacyRole: "ADMIN" });
      await link(B, "adminB", { legacyRole: "ADMIN" });
    });

    afterAll(async () => {
      process.env.JWT_SECRET = ORIGINAL_SECRET;
      if (ORIGINAL_PLATFORM_ADMINS === undefined) {
        delete process.env.PLATFORM_ADMIN_USER_IDS;
      } else {
        process.env.PLATFORM_ADMIN_USER_IDS = ORIGINAL_PLATFORM_ADMINS;
      }
      const userIds = Object.values(ids);
      await prisma.userPermissionOverride.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userPermissionOverrideArchive.deleteMany({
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
      await prisma.role.deleteMany({ where: { tenantId: { in: TENANTS } } });
      await prisma.tenant.deleteMany({ where: { id: { in: TENANTS } } });
      await prisma.$disconnect();
    });

    describe("sem fallback para o cadastro global", () => {
      it("ADMIN, cargo e override legado do User não dão nada sem vínculo ativo", async () => {
        await makeUser("fantasma");
        // Vínculo INATIVO que ainda diz ADMIN/ACTIVE, com cargo e exceção.
        const inactive = await link(A, "fantasma", {
          active: false,
          legacyRole: "ADMIN",
          roleId: roleA,
        });
        await prisma.userPermissionOverride.createMany({
          data: [
            {
              userId: ids.fantasma,
              membershipId: inactive.id,
              permissionId: perm["clients:VIEW"],
              effect: "ALLOW",
              scope: "ALL",
            },
            {
              // Legado, de antes do backfill: sem vínculo.
              userId: ids.fantasma,
              membershipId: null,
              permissionId: perm["users:MANAGE"],
              effect: "ALLOW",
              scope: "ALL",
            },
          ],
        });

        const user = await sessionAs("fantasma", A);
        expect(user).toMatchObject({
          tenantId: null,
          membershipId: null,
          role: "AUTHOR",
          roleId: null,
        });
        await expect(requireAdmin()).rejects.toMatchObject({ status: 403 });
        for (const [resource, action] of [
          ["processes", "VIEW"],
          ["clients", "VIEW"],
          ["users", "MANAGE"],
        ] as const) {
          await expect(
            authorizeInTenant(user!, resource, action),
          ).rejects.toMatchObject({ status: 403 });
          expect(
            await tenantGrant(ids.fantasma, A, resource, action),
          ).toBeNull();
        }
        expect((await getEffectivePermissions(ids.fantasma, A)).size).toBe(0);
      });

      it("override legado (sem vínculo) não concede nem restringe no vínculo ativo", async () => {
        await makeUser("legado");
        await link(A, "legado", { roleId: roleA });
        await prisma.userPermissionOverride.createMany({
          data: [
            {
              userId: ids.legado,
              membershipId: null,
              permissionId: perm["users:MANAGE"],
              effect: "ALLOW",
              scope: "ALL",
            },
            {
              userId: ids.legado,
              membershipId: null,
              permissionId: perm["clients:VIEW"],
              effect: "DENY",
            },
          ],
        });
        const user = await sessionAs("legado");
        expect(user).toMatchObject({ tenantId: A, role: "LAWYER" });
        const inA = await getEffectivePermissions(ids.legado, A);
        expect(can(inA, "users", "MANAGE")).toBeNull();
        expect(can(inA, "clients", "VIEW")?.scope).toBe("ALL");
        await expect(
          authorizeInTenant(user!, "users", "MANAGE"),
        ).rejects.toMatchObject({ status: 403 });
        expect(await authorizeInTenant(user!, "clients", "VIEW")).toBe("ALL");
      });
    });

    describe("vínculos REVIEW, inativos e escritório suspenso", () => {
      it("ADMIN reativado fica em REVIEW: sem papel nem acesso até a revisão", async () => {
        await makeUser("reativado");
        const m = await link(A, "reativado", {
          legacyRole: "ADMIN",
          roleId: roleA,
        });
        expect(await sessionAs("reativado")).toMatchObject({ role: "ADMIN" });

        await prisma.tenantMembership.update({
          where: { id: m.id },
          data: { active: false },
        });
        const off = await sessionAs("reativado");
        expect(off).toMatchObject({ tenantId: null, role: "AUTHOR" });
        await expect(requireAdmin()).rejects.toMatchObject({ status: 403 });

        await prisma.tenantMembership.update({
          where: { id: m.id },
          data: { active: true },
        });
        const review = await sessionAs("reativado");
        expect(review).toMatchObject({
          tenantId: A,
          role: "AUTHOR",
          rbacStatus: "REVIEW",
          roleId: null,
        });
        await expect(requireAdmin()).rejects.toMatchObject({ status: 403 });
        await expect(
          authorizeInTenant(review!, "processes", "VIEW"),
        ).rejects.toMatchObject({ status: 403 });
        expect(
          await tenantGrant(ids.reativado, A, "users", "MANAGE"),
        ).toBeNull();
      });

      it("vínculo ADMIN em escritório suspenso não abre sessão nele", async () => {
        await makeUser("suspenso");
        await link(S, "suspenso", { legacyRole: "ADMIN" });
        const user = await sessionAs("suspenso", S);
        expect(user).toMatchObject({ tenantId: null, role: "AUTHOR" });
        await expect(requireAdmin()).rejects.toMatchObject({ status: 403 });
        await expect(
          authorizeInTenant(user!, "clients", "VIEW"),
        ).rejects.toMatchObject({ status: 403 });
      });

      // PR 1C: a garantia não depende de quem chama passar pela sessão.
      // Cálculo feito fora dela (lista de responsáveis, distribuição,
      // integrações futuras) também não vê permissão em escritório parado.
      it("escritório suspenso ou cancelado não tem permissão efetiva nem consultado direto", async () => {
        const roleS = await prisma.role.create({
          data: {
            tenantId: S,
            name: `Advogado S ${suffix}`,
            permissions: {
              create: [
                {
                  permissionId: await permission("processes", "VIEW"),
                  scope: "ALL",
                },
              ],
            },
          },
        });
        await makeUser("suspensoCargo");
        await makeUser("suspensoAdmin");
        await link(S, "suspensoCargo", { roleId: roleS.id });
        await link(S, "suspensoAdmin", { legacyRole: "ADMIN" });

        const direct = async () => ({
          cargo: can(
            await getEffectivePermissions(ids.suspensoCargo, S),
            "processes",
            "VIEW",
          ),
          admin: await tenantGrant(ids.suspensoAdmin, S, "users", "MANAGE"),
        });

        try {
          expect(await direct()).toEqual({ cargo: null, admin: null });

          await prisma.tenant.update({
            where: { id: S },
            data: { status: "CANCELED" },
          });
          expect(await direct()).toEqual({ cargo: null, admin: null });

          // Reativado, o mesmo vínculo volta a valer: o bloqueio é o status.
          await prisma.tenant.update({
            where: { id: S },
            data: { status: "ACTIVE" },
          });
          expect(await direct()).toMatchObject({
            cargo: { scope: "ALL" },
            admin: { scope: "ALL" },
          });
        } finally {
          await prisma.tenant.update({
            where: { id: S },
            data: { status: "SUSPENDED" },
          });
        }
        expect(await direct()).toEqual({ cargo: null, admin: null });
      });
    });

    describe("isolamento de ADMIN", () => {
      it("administrador da plataforma: allowlist E vínculo ADMIN ativo na plataforma", async () => {
        await makeUser("master");
        await makeUser("intruso");
        await link(A, "master", { legacyRole: "ADMIN" });
        await link(A, "intruso", { legacyRole: "ADMIN" });
        process.env.PLATFORM_ADMIN_USER_IDS = String(ids.master);

        // ADMIN de escritório cliente + allowlist, sem vínculo na plataforma.
        await sessionAs("master");
        await expect(requireAdmin()).resolves.toMatchObject({ tenantId: A });
        await expect(requirePlatformAdmin()).rejects.toMatchObject({
          status: 403,
        });

        // Vínculo na plataforma ainda em REVIEW: não basta.
        const platform = await link(PLATFORM, "master", {
          legacyRole: "ADMIN",
          rbacStatus: "REVIEW",
        });
        await sessionAs("master", A);
        await expect(requirePlatformAdmin()).rejects.toMatchObject({
          status: 403,
        });

        // Revisado: vale, e não depende do escritório ativo da sessão.
        await prisma.tenantMembership.update({
          where: { id: platform.id },
          data: { rbacStatus: "ACTIVE" },
        });
        await sessionAs("master", A);
        await expect(requirePlatformAdmin()).resolves.toMatchObject({
          id: ids.master,
        });

        // Vínculo ADMIN na plataforma sem estar na allowlist: recusado.
        await link(PLATFORM, "intruso", { legacyRole: "ADMIN" });
        await sessionAs("intruso", PLATFORM);
        await expect(requirePlatformAdmin()).rejects.toMatchObject({
          status: 403,
        });
      });
    });

    describe("revogação de sessões e acessos", () => {
      it("revogar a partir de B derruba o token antigo também em A", async () => {
        await makeUser("conta");
        await link(A, "conta", { roleId: roleA });
        await link(B, "conta");
        const old = tokenFor("conta");
        request(old, A);
        expect(await getCurrentUser()).toMatchObject({ tenantId: A });

        await revokeUserSessions(ids.conta, ids.adminB, B, "ADMIN");
        request(old, A);
        expect(await getCurrentUser()).toBeNull();
        request(old, B);
        expect(await getCurrentUser()).toBeNull();
      });

      it("sem vínculo restante, o token vivo fica sem escritório e sem acesso", async () => {
        await makeUser("saindo");
        await link(A, "saindo", { roleId: roleA });
        await link(B, "saindo", { legacyRole: "ADMIN" });
        const token = tokenFor("saindo");

        request(token, B);
        expect(await getCurrentUser()).toMatchObject({
          tenantId: B,
          role: "ADMIN",
        });

        // Sai de B: o cookie antigo de B não leva mais a B nem ao ADMIN.
        await removeUserFromTenant(ids.saindo, ids.adminB, B, "ADMIN");
        request(token, B);
        expect(await getCurrentUser()).toMatchObject({
          tenantId: A,
          role: "LAWYER",
        });
        await expect(requireAdmin()).rejects.toMatchObject({ status: 403 });

        // Sai de A: conta viva, mas sem escritório nenhum.
        await removeUserFromTenant(ids.saindo, ids.adminA, A, "ADMIN");
        request(token, A);
        const none = await getCurrentUser();
        expect(none).toMatchObject({ tenantId: null, role: "AUTHOR" });
        await expect(
          authorizeInTenant(none!, "processes", "VIEW"),
        ).rejects.toMatchObject({ status: 403 });
        expect((await getEffectivePermissions(ids.saindo, A)).size).toBe(0);
        expect((await getEffectivePermissions(ids.saindo, B)).size).toBe(0);
      });
    });
  },
);
