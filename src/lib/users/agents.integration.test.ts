/**
 * Agentes de IA contra PostgreSQL REAL (TEST_DATABASE_URL, banco descartável;
 * sem a variável a suíte é pulada). Passa pelas rotas e pela sessão de verdade
 * (JWT + banco); só o cookie da requisição é simulado.
 */
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const cookieJar = vi.hoisted(() => new Map<string, string>());
const setCookie = vi.hoisted(() => vi.fn());
const sendEmail = vi.hoisted(() => vi.fn(async () => ({ sent: true })));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      cookieJar.has(name) ? { value: cookieJar.get(name)! } : undefined,
    set: setCookie,
    delete: vi.fn(),
  })),
}));
vi.mock("@/lib/email/send-template", () => ({
  sendTemplatedEmail: sendEmail,
}));

import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { getCurrentUser, hashPassword, signToken } from "@/lib/auth";
import {
  confirmLoginUnlock,
  confirmPasswordReset,
  confirmSetPasswordLink,
  hashResetCode,
  issueSetPasswordLink,
  requestPasswordReset,
  LINK_HASH_PREFIX,
} from "@/lib/auth/password-reset";
import { tenantLimitStatus } from "@/lib/modules/limits";
import { listEligibleResponsibles } from "@/lib/organizacao/departamentos";
import {
  getEffectivePermissions,
  getUserDepartmentIds,
  loadMembershipAuthz,
  tenantGrant,
} from "@/lib/permissions/repository";
import {
  UserNotInTenantError,
  assertActiveMembers,
} from "@/lib/tenant/assert-in-tenant";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import {
  GET as listRoute,
  POST as createRoute,
} from "@/app/api/painel/usuarios/route";
import {
  DELETE as deleteRoute,
  GET as detailRoute,
  PUT as updateRoute,
} from "@/app/api/painel/usuarios/[id]/route";
import { POST as resetRoute } from "@/app/api/painel/usuarios/[id]/resetar-senha/route";
import { POST as revokeSessionsRoute } from "@/app/api/painel/usuarios/[id]/revogar-sessoes/route";
import { POST as statusRoute } from "@/app/api/painel/usuarios/[id]/status-agente/route";
import { POST as transferRoute } from "@/app/api/painel/usuarios/[id]/transferir/route";
import { PUT as bridgeRoute } from "@/app/api/platform/tenants/[slug]/entitlements/route";
import { GET as basicRoute } from "@/app/api/painel/usuarios/basico/route";

describe.skipIf(!isLocalDb)(
  "Agentes de IA (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const A = `ag-a-${suffix}`;
    const B = `ag-b-${suffix}`;
    const PASSWORD = `Teste#${suffix}`;
    const ids: Record<string, number> = {};
    const dept: Record<string, number> = {};
    const ORIGINAL_SECRET = process.env.JWT_SECRET;

    const ENABLED = {
      modules: ["essencial", "processos"],
      features: ["ai_connect"],
      limits: { users: 50, aiAgents: 50 },
    };
    const setPlan = (tenantId: string, entitlements: object) =>
      prisma.tenant.update({
        where: { id: tenantId },
        data: { entitlements: entitlements as never },
      });

    const VIEW_PROCESSES = {
      resource: "processes",
      action: "VIEW",
      scope: "DEPARTMENT",
    };

    async function makeUser(key: string, tenantId: string, legacyRole: string) {
      const user = await prisma.user.create({
        data: {
          name: key,
          email: `${key}-${suffix}@agentes-teste.local`,
          passwordHash: await hashPassword(PASSWORD),
          status: "ACTIVE",
          active: true,
          adultDeclaredAt: new Date("2026-01-01T00:00:00Z"),
        },
      });
      ids[key] = user.id;
      await prisma.tenantMembership.create({
        data: { tenantId, userId: user.id, legacyRole, rbacStatus: "ACTIVE" },
      });
    }

    function signIn(key: string) {
      cookieJar.clear();
      cookieJar.set(
        "blog_session",
        signToken({ userId: ids[key], email: key, role: "ADMIN" }),
      );
    }

    const req = (body?: unknown, method = "POST") =>
      new NextRequest("http://localhost/api/painel/usuarios", {
        method,
        headers: { "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const at = (id: number) => ({
      params: Promise.resolve({ id: String(id) }),
    });

    const agentBody = (over: Record<string, unknown> = {}) => ({
      kind: "AI",
      name: "Agente Exemplo",
      departmentIds: [dept.a1],
      permissions: [],
      ...over,
    });

    /** Cria como administrador do escritório e devolve o id. */
    async function createAgent(
      over: Record<string, unknown> = {},
      who = "adminA",
    ) {
      signIn(who);
      const res = await createRoute(req(agentBody(over)));
      expect(res.status).toBe(201);
      return (await res.json()).userId as number;
    }
    async function setStatus(id: number, action: string, who = "adminA") {
      signIn(who);
      return statusRoute(req({ action }), at(id));
    }
    const audits = (id: number) =>
      prisma.auditLog.findMany({
        where: { entityType: "User", entityId: String(id) },
        orderBy: { id: "asc" },
      });

    beforeAll(async () => {
      process.env.JWT_SECRET = "a".repeat(40);
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: { id, slug: id, name: id, entitlements: ENABLED },
        });
      }
      for (const [key, tenantId] of [
        ["a1", A],
        ["a2", A],
        ["a3", A],
        ["b1", B],
      ] as const) {
        dept[key] = (
          await prisma.department.create({
            data: {
              tenantId,
              name: `${key}-${suffix}`,
              code: `${key}-${suffix}`,
            },
          })
        ).id;
      }
      await makeUser("adminA", A, "ADMIN");
      await makeUser("adminB", B, "ADMIN");
      await makeUser("gestorA", A, "AUTHOR");
      // `gestorA` gerencia usuários, mas não é administrador.
      const manage = await prisma.permission.upsert({
        where: { resource_action: { resource: "users", action: "MANAGE" } },
        create: { resource: "users", action: "MANAGE" },
        update: {},
      });
      const membership = await prisma.tenantMembership.findFirstOrThrow({
        where: { userId: ids.gestorA, tenantId: A },
      });
      await prisma.userPermissionOverride.create({
        data: {
          userId: ids.gestorA,
          membershipId: membership.id,
          permissionId: manage.id,
          effect: "ALLOW",
          scope: "ALL",
        },
      });
    });

    afterAll(async () => {
      process.env.JWT_SECRET = ORIGINAL_SECRET;
      const members = await prisma.tenantMembership.findMany({
        where: { tenantId: { in: [A, B] } },
        select: { userId: true },
      });
      await prisma.auditLog.deleteMany({ where: { tenantId: { in: [A, B] } } });
      await prisma.user.deleteMany({
        where: { id: { in: members.map((m) => m.userId) } },
      });
      await prisma.department.deleteMany({
        where: { tenantId: { in: [A, B] } },
      });
      await prisma.tenant.deleteMany({ where: { id: { in: [A, B] } } });
      await prisma.$disconnect();
    });

    describe("cadastro", () => {
      it("nasce suspenso, sem cargo, sem permissão e com e-mail técnico", async () => {
        const id = await createAgent({ departmentIds: [dept.a1, dept.a2] });
        const user = await prisma.user.findUniqueOrThrow({
          where: { id },
          include: { tenantMemberships: true },
        });
        expect(user).toMatchObject({
          kind: "AI",
          status: "SUSPENDED",
          active: false,
          role: "AUTHOR",
          roleId: null,
          bookable: false,
        });
        expect(user.email).toMatch(/^agente-[0-9a-f-]{36}@agentes\.invalid$/);
        expect(user.tenantMemberships).toHaveLength(1);
        expect(user.tenantMemberships[0]).toMatchObject({
          tenantId: A,
          role: "member",
          legacyRole: "AUTHOR",
          roleId: null,
          managerUserId: null,
          primaryDepartmentId: dept.a1,
        });
        expect((await getEffectivePermissions(id, A)).size).toBe(0);
      });

      it("a resposta não traz senha nem credencial", async () => {
        signIn("adminA");
        const res = await createRoute(req(agentBody()));
        expect(Object.keys(await res.json())).toEqual(["userId"]);
      });

      it("users:MANAGE sem ser administrador não cria, edita nem muda status", async () => {
        const id = await createAgent();
        signIn("gestorA");
        expect((await createRoute(req(agentBody()))).status).toBe(403);
        expect(
          (await updateRoute(req(agentBody({ name: "Outro" }), "PUT"), at(id)))
            .status,
        ).toBe(403);
        expect((await setStatus(id, "activate", "gestorA")).status).toBe(403);
        expect(await prisma.user.findUnique({ where: { id } })).toMatchObject({
          name: "Agente Exemplo",
          status: "SUSPENDED",
        });
      });

      it("recusa cargo, senha, ADMIN e permissão fora do teto", async () => {
        signIn("adminA");
        const before = await prisma.user.count({ where: { kind: "AI" } });
        for (const over of [
          { password: PASSWORD },
          { jobRoleId: 1 },
          { role: "ADMIN" },
          { permissions: [{ ...VIEW_PROCESSES, scope: "ALL" }] },
          {
            permissions: [
              { resource: "users", action: "MANAGE", scope: "DEPARTMENT" },
            ],
          },
        ]) {
          expect((await createRoute(req(agentBody(over)))).status).toBe(400);
        }
        expect(await prisma.user.count({ where: { kind: "AI" } })).toBe(before);
      });
    });

    describe("isolamento entre escritórios", () => {
      it("ADMIN de B não vê, edita, muda status nem exclui agente de A", async () => {
        const id = await createAgent();
        signIn("adminB");
        const list = await (await listRoute()).json();
        expect(list.users.some((u: { id: number }) => u.id === id)).toBe(false);
        expect((await detailRoute(req(undefined, "GET"), at(id))).status).toBe(
          404,
        );
        expect(
          (
            await updateRoute(
              req(agentBody({ departmentIds: [dept.b1] }), "PUT"),
              at(id),
            )
          ).status,
        ).toBe(404);
        for (const action of ["activate", "suspend", "revoke"]) {
          expect((await setStatus(id, action, "adminB")).status).toBe(404);
        }
        expect((await resetRoute(req(), at(id))).status).toBe(404);
        expect(
          (
            await deleteRoute(
              new NextRequest("http://localhost/x", { method: "DELETE" }),
              at(id),
            )
          ).status,
        ).toBe(404);
        expect((await audits(id)).map((a) => a.action)).toEqual([
          "AGENT_CREATED",
        ]);
      });

      it("recusa departamento de outro escritório, inclusive entre os adicionais", async () => {
        signIn("adminA");
        for (const departmentIds of [[dept.b1], [dept.a1, dept.b1]]) {
          expect(
            (await createRoute(req(agentBody({ departmentIds })))).status,
          ).toBe(400);
        }
      });

      it("segundo vínculo é recusado pelo banco, mesmo com o primeiro inativo", async () => {
        const id = await createAgent();
        const link = () =>
          prisma.tenantMembership.create({ data: { tenantId: B, userId: id } });
        await expect(link()).rejects.toThrow(/unico escritorio/);
        await prisma.tenantMembership.updateMany({
          where: { userId: id },
          data: { active: false },
        });
        await expect(link()).rejects.toThrow(/unico escritorio/);
        await expect(
          prisma.tenantMembership.updateMany({
            where: { userId: id },
            data: { tenantId: B },
          }),
        ).rejects.toThrow(/nao muda de escritorio/);
      });

      it("dois vínculos simultâneos: só um entra", async () => {
        const user = await prisma.user.create({
          data: {
            kind: "AI",
            name: "Agente sem vínculo",
            email: `corrida-${suffix}@agentes.invalid`,
            passwordHash: "!",
          },
        });
        const results = await Promise.allSettled(
          [A, B].map((tenantId) =>
            prisma.tenantMembership.create({
              data: { tenantId, userId: user.id },
            }),
          ),
        );
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(
          await prisma.tenantMembership.count({ where: { userId: user.id } }),
        ).toBe(1);
        // O escritório que venceu é sorte: não deixar a vaga ocupada nele.
        await prisma.user.delete({ where: { id: user.id } });
      });
    });

    describe("banco", () => {
      it("recusa trocar o tipo da conta, nos dois sentidos", async () => {
        const id = await createAgent();
        await expect(
          prisma.user.update({ where: { id }, data: { kind: "HUMAN" } }),
        ).rejects.toThrow(/kind/);
        await expect(
          prisma.user.update({
            where: { id: ids.gestorA },
            data: { kind: "AI" },
          }),
        ).rejects.toThrow(/kind/);
      });

      it("recusa ADMIN, titularidade e gestor no vínculo do agente", async () => {
        const id = await createAgent();
        for (const data of [
          { legacyRole: "ADMIN" },
          { legacyRole: "LAWYER" },
          { role: "owner" },
          { managerUserId: ids.adminA },
        ]) {
          await expect(
            prisma.tenantMembership.updateMany({ where: { userId: id }, data }),
          ).rejects.toThrow(/nao recebe cargo/);
        }
      });

      it("recusa senha nova no agente", async () => {
        const id = await createAgent();
        await expect(
          prisma.user.update({ where: { id }, data: { passwordHash: "x" } }),
        ).rejects.toThrow(/nao tem senha/);
      });
    });

    describe("login, sessão e senha", () => {
      /** Pior caso: agente ativo cuja senha alguém conhece. */
      async function agentWithKnownPassword() {
        const key = `bot${randomUUID().slice(0, 8)}`;
        const email = `${key}@agentes-teste.local`;
        const user = await prisma.user.create({
          data: {
            kind: "AI",
            name: key,
            email,
            passwordHash: await hashPassword(PASSWORD),
            status: "ACTIVE",
            active: true,
            adultDeclaredAt: new Date("2026-01-01T00:00:00Z"),
          },
        });
        await prisma.tenantMembership.create({
          data: { tenantId: A, userId: user.id, rbacStatus: "ACTIVE" },
        });
        ids[key] = user.id;
        return { key, id: user.id, email };
      }
      const login = (email: string, password: string, ip = "10.0.0.1") =>
        loginRoute(
          new NextRequest("http://localhost/api/auth/login", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-forwarded-for": ip,
            },
            body: JSON.stringify({ email, password }),
          }),
        );

      it("senha certa é recusada com a mesma resposta de conta inexistente", async () => {
        const bot = await agentWithKnownPassword();
        setCookie.mockClear();
        const denied = await login(bot.email, PASSWORD);
        const unknown = await login(
          `ninguem-${suffix}@agentes-teste.local`,
          PASSWORD,
        );
        expect(denied.status).toBe(401);
        expect(unknown.status).toBe(401);
        expect(await denied.json()).toEqual(await unknown.json());
        expect(setCookie).not.toHaveBeenCalled();
      });

      it("travar o login do agente não cria nem envia código", async () => {
        const bot = await agentWithKnownPassword();
        sendEmail.mockClear();
        // Mesmo IP: a terceira falha trava, e é ela que enviaria o código.
        let last: Response | null = null;
        for (let i = 0; i < 3; i++) {
          last = await login(bot.email, PASSWORD, "10.0.0.2");
        }
        expect(await last!.json()).toMatchObject({ locked: true });
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(sendEmail).not.toHaveBeenCalled();
        expect(
          await prisma.passwordResetCode.count({ where: { userId: bot.id } }),
        ).toBe(0);
      });

      it("cookie de sessão válido não abre sessão", async () => {
        const bot = await agentWithKnownPassword();
        signIn(bot.key);
        expect(await getCurrentUser()).toBeNull();
        expect((await basicRoute()).status).toBe(401);
      });

      it("pedido, código, link e desbloqueio são recusados", async () => {
        const bot = await agentWithKnownPassword();
        expect(await requestPasswordReset(prisma, bot.email)).toEqual({
          delivered: false,
        });
        await expect(issueSetPasswordLink(prisma, bot.id)).rejects.toThrow();

        // Registros forjados no banco também não valem.
        const secret = "a".repeat(43);
        const expiresAt = new Date(Date.now() + 60_000);
        await prisma.passwordResetCode.createMany({
          data: [
            {
              userId: bot.id,
              codeHash: hashResetCode("123456", bot.id),
              expiresAt,
            },
            {
              userId: bot.id,
              codeHash: LINK_HASH_PREFIX + hashResetCode(secret, bot.id),
              expiresAt,
            },
          ],
        });
        const newPassword = `Nova#${suffix}`;
        const invalid = { ok: false, reason: "INVALID_CODE" };
        expect(
          await confirmPasswordReset(prisma, {
            email: bot.email,
            code: "123456",
            newPassword,
          }),
        ).toEqual(invalid);
        expect(
          await confirmSetPasswordLink(prisma, {
            token: `${bot.id}.${secret}`,
            newPassword,
          }),
        ).toEqual(invalid);
        expect(
          await confirmLoginUnlock(prisma, {
            email: bot.email,
            code: "123456",
          }),
        ).toBe(false);
      });

      it("ações de pessoa sobre o agente: 409, sem mudar nada", async () => {
        const id = await createAgent();
        signIn("adminA");
        const before = await prisma.user.findUnique({ where: { id } });
        const del = (query = "") =>
          deleteRoute(
            new NextRequest(`http://localhost/x${query}`, { method: "DELETE" }),
            at(id),
          );
        expect((await resetRoute(req(), at(id))).status).toBe(409);
        expect((await revokeSessionsRoute(req(), at(id))).status).toBe(409);
        expect((await del()).status).toBe(409);
        expect((await del("?unlink=1")).status).toBe(409);
        expect(
          (
            await updateRoute(
              req(
                {
                  name: "Virou pessoa",
                  email: `p-${suffix}@agentes-teste.local`,
                  status: "ACTIVE",
                  password: PASSWORD,
                },
                "PUT",
              ),
              at(id),
            )
          ).status,
        ).toBe(409);
        expect(
          (
            await transferRoute(
              req({ toUserId: id, items: ["processes"] }),
              at(ids.gestorA),
            )
          ).status,
        ).toBe(409);
        expect(await prisma.user.findUnique({ where: { id } })).toEqual(before);
      });
    });

    describe("permissões", () => {
      it("vale só o marcado, nos departamentos autorizados", async () => {
        const id = await createAgent({
          departmentIds: [dept.a1, dept.a2],
          permissions: [VIEW_PROCESSES],
        });
        expect([...(await getEffectivePermissions(id, A)).keys()]).toEqual([
          "processes:view",
        ]);
        expect((await getUserDepartmentIds(id, A)).sort()).toEqual(
          [dept.a1, dept.a2].sort(),
        );
        expect(await tenantGrant(id, A, "clients", "VIEW")).toBeNull();
        // Nada em outro escritório.
        expect((await getEffectivePermissions(id, B)).size).toBe(0);
        expect(await getUserDepartmentIds(id, B)).toEqual([]);
      });

      it("editar substitui; lista vazia remove tudo", async () => {
        const id = await createAgent({
          departmentIds: [dept.a1, dept.a2],
          permissions: [VIEW_PROCESSES],
        });
        signIn("adminA");
        const res = await updateRoute(
          req(
            agentBody({ name: "Agente Dois", departmentIds: [dept.a3] }),
            "PUT",
          ),
          at(id),
        );
        expect(res.status).toBe(200);
        expect((await res.json()).user).toMatchObject({
          kind: "AI",
          name: "Agente Dois",
          primaryDepartmentId: dept.a3,
          additionalDepartmentIds: [],
          jobRoleId: null,
        });
        expect((await getEffectivePermissions(id, A)).size).toBe(0);
        expect(await getUserDepartmentIds(id, A)).toEqual([dept.a3]);
      });

      it("concessão proibida gravada por fora é descartada na leitura", async () => {
        const id = await createAgent({ permissions: [VIEW_PROCESSES] });
        const membership = await prisma.tenantMembership.findFirstOrThrow({
          where: { userId: id },
        });
        for (const [resource, action, scope] of [
          ["users", "MANAGE", "ALL"],
          ["clients", "VIEW", "ALL"],
        ]) {
          const permission = await prisma.permission.upsert({
            where: { resource_action: { resource, action } },
            create: { resource, action },
            update: {},
          });
          await prisma.userPermissionOverride.create({
            data: {
              userId: id,
              membershipId: membership.id,
              permissionId: permission.id,
              effect: "ALLOW",
              scope,
            },
          });
        }
        expect([...(await getEffectivePermissions(id, A)).keys()]).toEqual([
          "processes:view",
        ]);
        expect(await tenantGrant(id, A, "users", "MANAGE")).toBeNull();
        expect(await loadMembershipAuthz(id, A)).toMatchObject({
          isAgent: true,
          legacyRole: "AUTHOR",
          roleId: null,
        });
      });

      it("agente ativo não aparece como responsável nem na lista de pessoas", async () => {
        const id = await createAgent({ permissions: [VIEW_PROCESSES] });
        expect((await setStatus(id, "activate")).status).toBe(200);
        const { users } = await (await basicRoute()).json();
        expect(users.some((u: { id: number }) => u.id === id)).toBe(false);
        expect(users.some((u: { id: number }) => u.id === ids.adminA)).toBe(
          true,
        );
        const responsibles = await listEligibleResponsibles(A, "processes");
        expect(responsibles.some((r) => r.id === id)).toBe(false);
        await expect(
          assertActiveMembers(prisma, A, [id]),
        ).rejects.toBeInstanceOf(UserNotInTenantError);
      });
    });

    describe("plano e cota", () => {
      it("sem ai_connect: não cria nem ativa; suspender e revogar continuam", async () => {
        const id = await createAgent();
        await setStatus(id, "activate");
        const other = await createAgent();
        try {
          for (const plan of [
            { modules: ["essencial"], limits: { users: 50, aiAgents: 50 } },
            { modules: ["essencial"], features: "ai_connect" },
            { modules: ["essencial"], features: [], limits: { aiAgents: 50 } },
          ]) {
            await setPlan(A, plan);
            signIn("adminA");
            expect((await createRoute(req(agentBody()))).status).toBe(403);
            expect((await setStatus(other, "activate")).status).toBe(403);
          }
          await prisma.$executeRaw`UPDATE "Tenant" SET "entitlements" = NULL WHERE "id" = ${A}`;
          signIn("adminA");
          expect((await createRoute(req(agentBody()))).status).toBe(403);
          expect((await setStatus(id, "suspend")).status).toBe(200);
          expect((await setStatus(id, "revoke")).status).toBe(200);
        } finally {
          await setPlan(A, ENABLED);
        }
      });

      it("criações simultâneas no limite: só entra o que cabe; revogar libera", async () => {
        signIn("adminB");
        await setPlan(B, { ...ENABLED, limits: { users: 50, aiAgents: 2 } });
        const make = () =>
          createRoute(req(agentBody({ departmentIds: [dept.b1] })));
        const results = await Promise.all(Array.from({ length: 6 }, make));
        const created = results.filter((r) => r.status === 201);
        expect(created).toHaveLength(2);
        const refused = results.find((r) => r.status === 403)!;
        expect(await refused.json()).toMatchObject({
          code: "QUOTA_EXCEEDED",
          resource: "aiAgents",
        });
        // Suspenso continua ocupando; revogado libera.
        const { userId } = await created[0].json();
        expect((await make()).status).toBe(403);
        await setStatus(userId, "revoke", "adminB");
        expect((await make()).status).toBe(201);
        await setPlan(B, ENABLED);
      });

      it("agente não ocupa vaga de usuário, e pessoa não ocupa vaga de agente", async () => {
        const read = async () =>
          Object.fromEntries(
            (await tenantLimitStatus(A, prisma)).map((s) => [
              s.resource,
              s.used,
            ]),
          );
        const before = await read();
        await createAgent();
        const after = await read();
        expect(after.users).toBe(before.users);
        expect(after.aiAgents).toBe(before.aiAgents + 1);

        // Vagas de usuário esgotadas não impedem o agente.
        await setPlan(A, { ...ENABLED, limits: { users: 1, aiAgents: 50 } });
        await createAgent();
        await setPlan(A, ENABLED);
      });

      it("a lista informa plano, limite e uso", async () => {
        signIn("adminA");
        const { agents } = await (await listRoute()).json();
        expect(agents).toMatchObject({
          enabled: true,
          canManage: true,
          limit: 50,
        });
        signIn("gestorA");
        const asManager = await (await listRoute()).json();
        expect(asManager.agents?.canManage ?? false).toBe(false);
      });
    });

    describe("ponte com a LeadForge", () => {
      const SECRET = "segredo-de-teste-da-ponte";
      const put = (body: object) =>
        bridgeRoute(
          new NextRequest("http://localhost/api/platform/tenants/x", {
            method: "PUT",
            headers: {
              "content-type": "application/json",
              "x-platform-secret": SECRET,
            },
            body: JSON.stringify(body),
          }),
          { params: Promise.resolve({ slug: B }) },
        );

      it("grava, audita e desliga ai_connect; envio antigo segue aceito", async () => {
        const original = process.env.LEGISPRO_PLATFORM_SECRET;
        process.env.LEGISPRO_PLATFORM_SECRET = SECRET;
        const stored = async () =>
          (await prisma.tenant.findUniqueOrThrow({ where: { id: B } }))
            .entitlements;
        try {
          // Ponte antiga, sem `features`: continua aceita e desliga o recurso.
          expect((await put({ modules: ["processos"] })).status).toBe(200);
          expect(await stored()).toEqual({
            modules: ["essencial", "processos"],
          });
          // Só `features` mudou: precisa gravar mesmo assim.
          expect(
            (await put({ modules: ["processos"], features: ["ai_connect"] }))
              .status,
          ).toBe(200);
          expect(await stored()).toMatchObject({ features: ["ai_connect"] });
          const last = await prisma.auditLog.findFirstOrThrow({
            where: { tenantId: B, action: "tenant.entitlements.sync" },
            orderBy: { id: "desc" },
          });
          expect(last.changes).toMatchObject({
            before: { features: [] },
            after: { features: ["ai_connect"] },
          });
          const bad = await put({ modules: ["processos"], features: ["x"] });
          expect(bad.status).toBe(400);
          expect(await stored()).toMatchObject({ features: ["ai_connect"] });
        } finally {
          if (original === undefined) {
            delete process.env.LEGISPRO_PLATFORM_SECRET;
          } else process.env.LEGISPRO_PLATFORM_SECRET = original;
          await setPlan(B, ENABLED);
        }
      });
    });

    describe("ciclo e auditoria", () => {
      it("cada mudança gera uma linha, com escritório, autor e antes/depois", async () => {
        const id = await createAgent({ permissions: [VIEW_PROCESSES] });
        await setStatus(id, "activate");
        await setStatus(id, "activate"); // repetida: não grava de novo
        await setStatus(id, "suspend");
        signIn("adminA");
        await updateRoute(
          req(agentBody({ adminNotes: "Texto reservado" }), "PUT"),
          at(id),
        );
        await setStatus(id, "revoke");
        const rows = await audits(id);
        expect(rows.map((r) => r.action)).toEqual([
          "AGENT_CREATED",
          "AGENT_ACTIVATED",
          "AGENT_SUSPENDED",
          "AGENT_UPDATED",
          "AGENT_REVOKED",
        ]);
        for (const row of rows) {
          expect(row).toMatchObject({ tenantId: A, actorId: ids.adminA });
        }
        expect(rows[1].changes).toMatchObject({
          before: { status: "SUSPENDED" },
          after: { status: "ACTIVE" },
        });
        expect(rows[3].changes).toMatchObject({
          before: { permissions: ["processes:view:DEPARTMENT"] },
          after: { permissions: [] },
          notesChanged: true,
        });
        expect(JSON.stringify(rows)).not.toContain("Texto reservado");
      });

      it("revogado não volta: API recusa e o banco também", async () => {
        const id = await createAgent();
        await setStatus(id, "revoke");
        expect((await setStatus(id, "activate")).status).toBe(409);
        expect((await setStatus(id, "suspend")).status).toBe(409);
        signIn("adminA");
        expect(
          (await updateRoute(req(agentBody({ name: "Volta" }), "PUT"), at(id)))
            .status,
        ).toBe(409);
        await expect(
          prisma.user.update({ where: { id }, data: { status: "ACTIVE" } }),
        ).rejects.toThrow(/revogado/);
      });

      it("status-agente não serve para pessoa", async () => {
        expect((await setStatus(ids.gestorA, "suspend")).status).toBe(404);
        expect(
          await prisma.user.findUnique({ where: { id: ids.gestorA } }),
        ).toMatchObject({ status: "ACTIVE" });
      });
    });

    describe("pessoas seguem como antes", () => {
      it("criar, editar e redefinir a senha de uma pessoa continua funcionando", async () => {
        signIn("adminA");
        const email = `pessoa-${suffix}@agentes-teste.local`;
        const created = await createRoute(
          req({ name: "Pessoa Exemplo", email, status: "ACTIVE" }),
        );
        expect(created.status).toBe(201);
        const { userId, tempPassword } = await created.json();
        expect(tempPassword).toBeTruthy();
        const updated = await updateRoute(
          req({ name: "Pessoa Dois", email, status: "ACTIVE" }, "PUT"),
          at(userId),
        );
        expect((await updated.json()).user).toMatchObject({
          kind: "HUMAN",
          name: "Pessoa Dois",
        });
        expect((await resetRoute(req(), at(userId))).status).toBe(200);
      });
    });
  },
);
