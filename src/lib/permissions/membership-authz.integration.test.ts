/**
 * PR 1B — autorização pelo vínculo do escritório, contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 *
 * A mesma pessoa em dois escritórios, com cargo, papel, departamento, gestor
 * e exceções diferentes em cada um. O cadastro global (`User.role`,
 * `roleId`, departamento, gestor) é preenchido de propósito com valores
 * ENGANOSOS (administrador, cargo de outro escritório): nada pode cair para
 * ele. Cobre: permissões por escritório, ADMIN só onde autorizado, override
 * de um escritório sem efeito no outro, edição num escritório sem efeito no
 * outro, vínculos PENDING/REVIEW sem acesso, escolha do escritório ativo na
 * sessão (inclusive ambígua), escopos departamento e equipe por escritório,
 * gestor de departamento do próprio escritório, conta compartilhada,
 * revogação preservando o acesso legítimo e o espelho legado do rollback.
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

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { authorizeInTenant, getCurrentUser, signToken } from "@/lib/auth";
import { createDepartment } from "@/lib/departments/repository";
import {
  removeUserFromTenant,
  resetUserPassword,
  SharedAccountChangeError,
  updateUser,
} from "@/lib/users/repository";
import { ACTIVE_TENANT_COOKIE } from "@/lib/tenant/active-membership";
import { can } from "./engine";
import {
  countActiveUsersManagers,
  getDepartmentPeerIds,
  getEffectivePermissions,
  getSubordinateIds,
  getUserDepartmentIds,
  loadMembershipAuthz,
  scopeContextFor,
  tenantGrant,
} from "./repository";
import {
  applyLegacyMirror,
  MIRROR_REASONS,
  planLegacyMirror,
} from "./legacy-mirror";
import { NEUTRAL_USER_RBAC } from "./membership-rbac";

describe.skipIf(!isLocalDb)(
  "PR 1B — autorização pelo vínculo do escritório (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const A = `authz-a-${suffix}`;
    const B = `authz-b-${suffix}`;
    const C = `authz-c-${suffix}`;
    const TENANTS = [A, B, C];
    const email = (who: string) => `${who}-${suffix}@authz-teste.local`;
    const KEYS = [
      "dual",
      "adminA",
      "adminB",
      "gestorA",
      "gestorB",
      "colegaA",
      "colegaB",
      "revisao",
      "pendente",
    ] as const;
    type Key = (typeof KEYS)[number];
    const ids = {} as Record<Key, number>;
    const dept = {} as Record<"a1" | "a2" | "b1", number>;
    const perm = {} as Record<string, number>;
    let roleA: number; // A: processos do departamento, clientes de todos
    let roleB: number; // B: processos só os próprios
    let roleGestorA: number; // A: processos da equipe, gerencia usuários
    let roleGestorB: number; // B: processos da equipe

    // Segredo só de teste, gerado (não é credencial).
    const SECRET = "t".repeat(40);
    const ORIGINAL_SECRET = process.env.JWT_SECRET;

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

    async function role(
      tenantId: string,
      name: string,
      grants: [string, string, string][],
    ) {
      const permissions = [];
      for (const [resource, action, scope] of grants) {
        permissions.push({
          permissionId: await permission(resource, action),
          scope,
        });
      }
      return (
        await prisma.role.create({
          data: {
            tenantId,
            name: `${name} ${suffix}`,
            permissions: { create: permissions },
          },
        })
      ).id;
    }

    async function makeUser(key: Key) {
      ids[key] = (
        await prisma.user.create({
          data: {
            name: key,
            email: email(key),
            passwordHash: "!sem-login",
            status: "ACTIVE",
            active: true,
            adultDeclaredAt: new Date("2026-01-01T00:00:00Z"),
            // Cadastro global ENGANOSO: se algo cair para ele, vira ADMIN.
            role: "ADMIN",
          },
        })
      ).id;
    }

    async function link(
      tenantId: string,
      key: Key,
      rbac: {
        legacyRole?: string;
        roleId?: number | null;
        primaryDepartmentId?: number | null;
        managerUserId?: number | null;
        rbacStatus?: string;
      } = {},
    ) {
      return prisma.tenantMembership.create({
        data: {
          tenantId,
          userId: ids[key],
          active: true,
          rbacStatus: rbac.rbacStatus ?? "ACTIVE",
          legacyRole: rbac.legacyRole ?? "LAWYER",
          roleId: rbac.roleId ?? null,
          primaryDepartmentId: rbac.primaryDepartmentId ?? null,
          managerUserId: rbac.managerUserId ?? null,
        },
      });
    }

    const membershipOf = (tenantId: string, key: Key) =>
      prisma.tenantMembership.findUniqueOrThrow({
        where: { tenantId_userId: { tenantId, userId: ids[key] } },
      });

    async function sessionAs(key: Key, activeTenant?: string) {
      cookieJar.clear();
      cookieJar.set(
        "blog_session",
        signToken({ userId: ids[key], email: email(key), role: "AUTHOR" }),
      );
      if (activeTenant) cookieJar.set(ACTIVE_TENANT_COOKIE, activeTenant);
      return getCurrentUser();
    }

    beforeAll(async () => {
      process.env.JWT_SECRET = SECRET;
      for (const id of TENANTS) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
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
      roleA = await role(A, "Advogado A", [
        ["processes", "VIEW", "DEPARTMENT"],
        ["clients", "VIEW", "ALL"],
      ]);
      roleB = await role(B, "Assistente B", [["processes", "VIEW", "SELF"]]);
      roleGestorA = await role(A, "Gestor A", [
        ["processes", "VIEW", "SUBORDINATES"],
        ["users", "MANAGE", "ALL"],
      ]);
      roleGestorB = await role(B, "Gestor B", [
        ["processes", "VIEW", "SUBORDINATES"],
      ]);
      await permission("users", "MANAGE");

      for (const key of KEYS) await makeUser(key);
      // Cadastro global da pessoa compartilhada aponta para o cargo e o
      // departamento de A, como se fosse dela em todo lugar.
      await prisma.user.update({
        where: { id: ids.dual },
        data: {
          roleId: roleGestorA,
          primaryDepartmentId: dept.a1,
          managerId: null,
        },
      });

      await link(A, "adminA", { legacyRole: "ADMIN" });
      await link(B, "adminB", { legacyRole: "ADMIN" });
      await link(A, "gestorA", {
        roleId: roleGestorA,
        primaryDepartmentId: dept.a2,
      });
      await link(B, "gestorB", { roleId: roleGestorB });
      await link(A, "colegaA", { primaryDepartmentId: dept.a1 });
      await link(B, "colegaB", { primaryDepartmentId: dept.b1 });
      await link(A, "dual", {
        legacyRole: "LAWYER",
        roleId: roleA,
        primaryDepartmentId: dept.a1,
        managerUserId: ids.gestorA,
      });
      await link(B, "dual", {
        legacyRole: "AUTHOR",
        roleId: roleB,
        primaryDepartmentId: dept.b1,
        managerUserId: ids.gestorB,
      });
      // Vínculos ambíguos (REVIEW) e não preenchidos (PENDING), com papel e
      // cargo gravados: nenhum dos dois pode valer.
      await link(A, "revisao", {
        rbacStatus: "REVIEW",
        legacyRole: "ADMIN",
        roleId: roleGestorA,
        primaryDepartmentId: dept.a1,
        managerUserId: ids.gestorA,
      });
      await link(A, "pendente", {
        rbacStatus: "PENDING",
        legacyRole: "ADMIN",
        roleId: roleGestorA,
      });
    });

    afterAll(async () => {
      process.env.JWT_SECRET = ORIGINAL_SECRET;
      const userIds = Object.values(ids);
      await prisma.userPermissionOverride.deleteMany({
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

    it("a mesma pessoa tem permissões diferentes em cada escritório", async () => {
      const inA = await getEffectivePermissions(ids.dual, A);
      const inB = await getEffectivePermissions(ids.dual, B);
      expect(can(inA, "processes", "VIEW")?.scope).toBe("DEPARTMENT");
      expect(can(inA, "clients", "VIEW")?.scope).toBe("ALL");
      expect(can(inB, "processes", "VIEW")?.scope).toBe("SELF");
      expect(can(inB, "clients", "VIEW")).toBeNull();
      // O cargo global (Gestor A) não vale em lugar nenhum.
      expect(can(inA, "users", "MANAGE")).toBeNull();
      expect(can(inB, "users", "MANAGE")).toBeNull();
      // Sem vínculo, nenhum escritório; sem escritório, nada.
      expect((await getEffectivePermissions(ids.dual, C)).size).toBe(0);
      expect((await getEffectivePermissions(ids.dual, null)).size).toBe(0);
    });

    it("ADMIN vale só no escritório do vínculo ADMIN, nunca pelo cadastro global", async () => {
      expect(await tenantGrant(ids.adminA, A, "users", "MANAGE")).toEqual({
        scope: "ALL",
        isOverride: false,
      });
      expect(await tenantGrant(ids.adminA, B, "users", "MANAGE")).toBeNull();
      expect(await tenantGrant(ids.adminB, A, "clients", "VIEW")).toBeNull();
      // `User.role = ADMIN` de todos aqui: a pessoa compartilhada não é
      // administradora em lugar nenhum.
      expect(await tenantGrant(ids.dual, A, "users", "MANAGE")).toBeNull();
      expect(await tenantGrant(ids.dual, B, "users", "MANAGE")).toBeNull();
    });

    it("vínculo REVIEW ou PENDING não recebe nada: nem papel, cargo, departamento ou equipe", async () => {
      for (const key of ["revisao", "pendente"] as const) {
        const authz = await loadMembershipAuthz(ids[key], A);
        expect(authz).toMatchObject({
          legacyRole: "AUTHOR",
          roleId: null,
          primaryDepartmentId: null,
          managerUserId: null,
        });
        expect((await getEffectivePermissions(ids[key], A)).size).toBe(0);
        expect(await tenantGrant(ids[key], A, "users", "MANAGE")).toBeNull();
        expect(await getUserDepartmentIds(ids[key], A)).toEqual([]);
        expect(await getSubordinateIds(ids[key], A)).toEqual([ids[key]]);
      }
      // Quem está em REVIEW não entra na equipe do gestor nem no departamento.
      expect(await getSubordinateIds(ids.gestorA, A)).not.toContain(
        ids.revisao,
      );
      expect(await getDepartmentPeerIds(ids.colegaA, A)).not.toContain(
        ids.revisao,
      );
    });

    it("sessão: o papel é o do escritório ativo; ambígua ou fora do vínculo fica sem escritório", async () => {
      const inA = await sessionAs("dual", A);
      expect(inA).toMatchObject({
        tenantId: A,
        role: "LAWYER",
        roleId: roleA,
        primaryDepartmentId: dept.a1,
        managerId: ids.gestorA,
        rbacStatus: "ACTIVE",
      });
      const inB = await sessionAs("dual", B);
      expect(inB).toMatchObject({
        tenantId: B,
        role: "AUTHOR",
        roleId: roleB,
        primaryDepartmentId: dept.b1,
        managerId: ids.gestorB,
      });
      // Dois vínculos e nenhuma escolha: nenhum escritório, nenhum acesso.
      const ambiguous = await sessionAs("dual");
      expect(ambiguous).toMatchObject({
        tenantId: null,
        role: "AUTHOR",
        roleId: null,
      });
      await expect(
        authorizeInTenant(ambiguous!, "clients", "VIEW"),
      ).rejects.toMatchObject({ status: 403 });
      // Cookie apontando para escritório sem vínculo não vale.
      expect(await sessionAs("dual", C)).toMatchObject({ tenantId: null });
      // Um vínculo só: é ele, mesmo sem cookie (e cookie alheio é ignorado).
      expect(await sessionAs("adminA", B)).toMatchObject({
        tenantId: A,
        role: "ADMIN",
      });
      // REVIEW: está no escritório, mas sem papel nem acesso.
      const review = await sessionAs("revisao");
      expect(review).toMatchObject({
        tenantId: A,
        role: "AUTHOR",
        rbacStatus: "REVIEW",
        roleId: null,
      });
      await expect(
        authorizeInTenant(review!, "processes", "VIEW"),
      ).rejects.toMatchObject({ status: 403 });
      // A autorização segue o escritório ativo da sessão.
      expect(await authorizeInTenant(inA!, "clients", "VIEW")).toBe("ALL");
      await expect(
        authorizeInTenant(inB!, "clients", "VIEW"),
      ).rejects.toMatchObject({ status: 403 });
    });

    it("departamento por escritório: colegas e departamentos não atravessam escritórios", async () => {
      await prisma.userDepartment.create({
        data: { userId: ids.dual, departmentId: dept.a2 },
      });
      expect((await getUserDepartmentIds(ids.dual, A)).sort()).toEqual(
        [dept.a1, dept.a2].sort(),
      );
      expect(await getUserDepartmentIds(ids.dual, B)).toEqual([dept.b1]);

      const peersA = await getDepartmentPeerIds(ids.dual, A);
      expect(peersA).toEqual(
        expect.arrayContaining([ids.dual, ids.colegaA, ids.gestorA]),
      );
      expect(peersA).not.toContain(ids.colegaB);
      const peersB = await getDepartmentPeerIds(ids.dual, B);
      expect(peersB).toEqual(expect.arrayContaining([ids.dual, ids.colegaB]));
      expect(peersB).not.toContain(ids.colegaA);

      // Mudar o departamento do vínculo em A muda o escopo na hora; B não muda.
      await prisma.tenantMembership.update({
        where: { tenantId_userId: { tenantId: A, userId: ids.dual } },
        data: { primaryDepartmentId: dept.a2 },
      });
      await prisma.userDepartment.deleteMany({ where: { userId: ids.dual } });
      const ctx = await scopeContextFor(ids.dual, "DEPARTMENT", A);
      expect(ctx.departmentIds).toEqual([dept.a2]);
      expect(ctx.departmentPeerIds).not.toContain(ids.colegaA);
      expect(ctx.departmentPeerIds).toContain(ids.gestorA);
      expect(await getUserDepartmentIds(ids.dual, B)).toEqual([dept.b1]);
      await prisma.tenantMembership.update({
        where: { tenantId_userId: { tenantId: A, userId: ids.dual } },
        data: { primaryDepartmentId: dept.a1 },
      });
    });

    it("gestor e equipe por escritório: o gestor de A não alcança a pessoa em B", async () => {
      expect(await getSubordinateIds(ids.gestorA, A)).toContain(ids.dual);
      expect(await getSubordinateIds(ids.gestorB, B)).toContain(ids.dual);
      // Sem vínculo no outro escritório: só a própria pessoa.
      expect(await getSubordinateIds(ids.gestorA, B)).toEqual([ids.gestorA]);
      expect(await getSubordinateIds(ids.gestorB, A)).toEqual([ids.gestorB]);
      const ctx = await scopeContextFor(ids.gestorA, "SUBORDINATES", A);
      expect(ctx.subordinateIds).toContain(ids.dual);
    });

    it("exceção (override) do vínculo de A não vale em B", async () => {
      const mA = await membershipOf(A, "dual");
      const allow = await prisma.userPermissionOverride.create({
        data: {
          userId: ids.dual,
          membershipId: mA.id,
          permissionId: await permission("users", "MANAGE"),
          effect: "ALLOW",
          scope: "ALL",
        },
      });
      try {
        expect(await tenantGrant(ids.dual, A, "users", "MANAGE")).toMatchObject(
          { scope: "ALL", isOverride: true },
        );
        expect(await tenantGrant(ids.dual, B, "users", "MANAGE")).toBeNull();
        // Conta para "último gestor de usuários" só no escritório dele.
        expect(await countActiveUsersManagers(B)).toBe(0);
      } finally {
        await prisma.userPermissionOverride.delete({ where: { id: allow.id } });
      }
      // Override legado, sem vínculo: não vale em lugar nenhum.
      const legacy = await prisma.userPermissionOverride.create({
        data: {
          userId: ids.dual,
          permissionId: await permission("users", "MANAGE"),
          effect: "ALLOW",
          scope: "ALL",
        },
      });
      try {
        expect(await tenantGrant(ids.dual, A, "users", "MANAGE")).toBeNull();
        expect(await tenantGrant(ids.dual, B, "users", "MANAGE")).toBeNull();
      } finally {
        await prisma.userPermissionOverride.delete({
          where: { id: legacy.id },
        });
      }
    });

    it("editar a pessoa em B não muda nada em A; conta compartilhada fica com espelho neutro", async () => {
      await updateUser(
        ids.dual,
        {
          name: "dual",
          email: email("dual"),
          jobRoleId: roleGestorB,
          primaryDepartmentId: dept.b1,
          additionalDepartmentIds: [],
          managerId: null,
          status: "ACTIVE",
          permissions: [],
        },
        ids.adminB,
        "ADMIN",
        B,
      );
      expect(await membershipOf(B, "dual")).toMatchObject({
        roleId: roleGestorB,
        managerUserId: null,
        rbacStatus: "ACTIVE",
      });
      expect(await membershipOf(A, "dual")).toMatchObject({
        roleId: roleA,
        legacyRole: "LAWYER",
        primaryDepartmentId: dept.a1,
        managerUserId: ids.gestorA,
      });
      const inA = await getEffectivePermissions(ids.dual, A);
      expect(can(inA, "processes", "VIEW")?.scope).toBe("DEPARTMENT");
      const inB = await getEffectivePermissions(ids.dual, B);
      expect(can(inB, "processes", "VIEW")?.scope).toBe("SUBORDINATES");
      // Espelho global (rollback): 2 vínculos → neutro, nunca o cargo de um
      // escritório valendo no outro.
      const global = await prisma.user.findUniqueOrThrow({
        where: { id: ids.dual },
        select: {
          role: true,
          roleId: true,
          primaryDepartmentId: true,
          managerId: true,
        },
      });
      expect(global).toEqual(NEUTRAL_USER_RBAC);
    });

    it("conta compartilhada: e-mail, senha e reset não mudam a partir de um escritório", async () => {
      const base = {
        name: "dual",
        email: email("dual"),
        jobRoleId: roleA,
        primaryDepartmentId: dept.a1,
        additionalDepartmentIds: [],
        managerId: ids.gestorA,
        status: "ACTIVE" as const,
        permissions: [],
      };
      await expect(
        updateUser(
          ids.dual,
          { ...base, email: email("tomada") },
          ids.adminA,
          "ADMIN",
          A,
        ),
      ).rejects.toBeInstanceOf(SharedAccountChangeError);
      await expect(
        updateUser(
          ids.dual,
          { ...base, password: "senha-nova-de-teste-1" },
          ids.adminA,
          "ADMIN",
          A,
        ),
      ).rejects.toBeInstanceOf(SharedAccountChangeError);
      await expect(
        resetUserPassword(ids.dual, ids.adminA, A, "ADMIN"),
      ).rejects.toBeInstanceOf(SharedAccountChangeError);
      const after = await prisma.user.findUniqueOrThrow({
        where: { id: ids.dual },
        select: { email: true, passwordHash: true },
      });
      expect(after).toEqual({
        email: email("dual"),
        passwordHash: "!sem-login",
      });
    });

    it("gestor de departamento precisa ter vínculo no escritório", async () => {
      await expect(
        createDepartment(
          {
            name: `Fora ${suffix}`,
            code: `FORA_${suffix}`.toUpperCase(),
            managerId: ids.gestorB,
          },
          ids.adminA,
          A,
        ),
      ).rejects.toMatchObject({ status: 400 });
      const ok = await createDepartment(
        {
          name: `Dentro ${suffix}`,
          code: `DENTRO_${suffix}`.toUpperCase(),
          managerId: ids.gestorA,
        },
        ids.adminA,
        A,
      );
      expect(ok.managerId).toBe(ids.gestorA);
    });

    it("espelho legado: plano aponta conta compartilhada e vínculo restrito; aplicar zera o desvio", async () => {
      // Desvio proposital: espelho global antigo de administrador.
      await prisma.user.updateMany({
        where: { id: { in: [ids.dual, ids.revisao, ids.pendente] } },
        data: { role: "ADMIN", roleId: roleGestorA },
      });
      const mine = new Set(Object.values(ids));
      const before = await planLegacyMirror(prisma);
      const plans = before.plans.filter((p) => mine.has(p.userId));
      const reasonOf = (id: number) =>
        plans.find((p) => p.userId === id)?.reason;
      expect(reasonOf(ids.dual)).toBe(MIRROR_REASONS.SHARED);
      expect(reasonOf(ids.revisao)).toBe(MIRROR_REASONS.RESTRICTED);
      expect(reasonOf(ids.pendente)).toBe(MIRROR_REASONS.RESTRICTED);
      for (const p of plans) expect(p.to.role).not.toBe("ADMIN");

      expect(await applyLegacyMirror(prisma, plans)).toEqual({
        updated: plans.length,
      });
      const again = await planLegacyMirror(prisma);
      expect(again.plans.filter((p) => mine.has(p.userId))).toEqual([]);
      for (const key of ["dual", "revisao", "pendente"] as const) {
        expect(
          await prisma.user.findUniqueOrThrow({
            where: { id: ids[key] },
            select: {
              role: true,
              roleId: true,
              primaryDepartmentId: true,
              managerId: true,
            },
          }),
        ).toEqual(NEUTRAL_USER_RBAC);
      }
      // A pessoa de um escritório só tem o espelho fiel do vínculo.
      expect(
        await prisma.user.findUniqueOrThrow({
          where: { id: ids.gestorA },
          select: { role: true, roleId: true, primaryDepartmentId: true },
        }),
      ).toEqual({
        role: "LAWYER",
        roleId: roleGestorA,
        primaryDepartmentId: dept.a2,
      });
    });

    it("revogação: sair de B tira tudo em B e preserva o acesso legítimo em A", async () => {
      await removeUserFromTenant(ids.dual, ids.adminB, B, "ADMIN");

      expect(await loadMembershipAuthz(ids.dual, B)).toBeNull();
      expect((await getEffectivePermissions(ids.dual, B)).size).toBe(0);
      expect(await getSubordinateIds(ids.gestorB, B)).not.toContain(ids.dual);
      expect(await getDepartmentPeerIds(ids.colegaB, B)).not.toContain(
        ids.dual,
      );
      // A continua igual.
      const inA = await getEffectivePermissions(ids.dual, A);
      expect(can(inA, "processes", "VIEW")?.scope).toBe("DEPARTMENT");
      expect(can(inA, "clients", "VIEW")?.scope).toBe("ALL");
      expect(await getSubordinateIds(ids.gestorA, A)).toContain(ids.dual);
      // Sessão: agora um vínculo só, A, mesmo com o cookie antigo de B.
      expect(await sessionAs("dual", B)).toMatchObject({
        tenantId: A,
        role: "LAWYER",
        roleId: roleA,
      });
      // Espelho: volta a ser a cópia fiel do único vínculo (A).
      expect(
        await prisma.user.findUniqueOrThrow({
          where: { id: ids.dual },
          select: {
            role: true,
            roleId: true,
            primaryDepartmentId: true,
            managerId: true,
          },
        }),
      ).toEqual({
        role: "LAWYER",
        roleId: roleA,
        primaryDepartmentId: dept.a1,
        managerId: ids.gestorA,
      });
    });
  },
);
