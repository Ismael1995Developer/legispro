/**
 * PR 1C — rede de vínculos e sessão, pelas ROTAS reais (handlers do App
 * Router) contra PostgreSQL REAL (TEST_DATABASE_URL, banco descartável; sem a
 * variável a suíte é pulada). Sessão real (JWT + banco); só o cookie da
 * requisição é simulado.
 *
 * Dois escritórios (A e B) e uma conta compartilhada com escopo de processos
 * diferente em cada um (SELF em A, ALL em B):
 * - dados ligados a um processo (honorários, parceiros e repasses, valores,
 *   sucumbência) seguem o escopo do processo: id de processo alheio → 403;
 *   de outro escritório → 404; nada é gravado;
 * - um DENY gravado e depois removido no vínculo de A não muda nada em B;
 * - senha nova definida pelo administrador revoga as sessões abertas;
 * - `Authorization: Bearer <JWT de sessão>` não autentica (só o cookie).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const cookieJar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      cookieJar.has(name) ? { value: cookieJar.get(name)! } : undefined,
    set: vi.fn(),
    delete: vi.fn(),
  })),
}));

import { NextRequest } from "next/server";
import {
  DB_TEST_OPTIONS,
  createTestPrisma,
  isLocalDb,
} from "@/lib/test-support/db";
import { getCurrentUser, signToken } from "@/lib/auth";
import { getUserDetail, updateUser } from "@/lib/users/repository";
import type { UpdateUserInput } from "@/lib/users/validation";
import { ACTIVE_TENANT_COOKIE } from "@/lib/tenant/active-membership";
import * as honorarios from "@/app/api/painel/processos/[id]/honorarios/route";
import * as honorario from "@/app/api/painel/processos/[id]/honorarios/[feeId]/route";
import * as parceiros from "@/app/api/painel/processos/[id]/parceiros/route";
import * as parceiro from "@/app/api/painel/processos/[id]/parceiros/[partnerId]/route";
import * as repasses from "@/app/api/painel/processos/[id]/parceiros/[partnerId]/repasses/route";
import * as sucumbencia from "@/app/api/painel/processos/[id]/sucumbencia/route";
import * as valores from "@/app/api/painel/processos/[id]/valores/route";
import * as valor from "@/app/api/painel/processos/[id]/valores/[valueId]/route";

describe.skipIf(!isLocalDb)(
  "PR 1C — rede de vínculos pelas rotas (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const prisma = createTestPrisma();
    const suffix = randomUUID().slice(0, 8);
    const A = `rede-a-${suffix}`;
    const B = `rede-b-${suffix}`;
    const TENANTS = [A, B];
    const email = (who: string) => `${who}-${suffix}@rede-teste.local`;
    const ids: Record<string, number> = {};
    const proc: Record<"P1" | "P2" | "PB", number> = {} as never;
    let roleSelfA: number;
    let roleAllB: number;

    const SECRET = "r".repeat(40); // segredo só de teste, gerado
    const ORIGINAL_SECRET = process.env.JWT_SECRET;

    async function permission(resource: string, action: string) {
      return (
        await prisma.permission.upsert({
          where: { resource_action: { resource, action } },
          create: { resource, action },
          update: {},
        })
      ).id;
    }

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
            // Cadastro global enganoso: nada pode cair para ele.
            role: "ADMIN",
          },
        })
      ).id;
    }

    function link(
      tenantId: string,
      key: string,
      rbac: { legacyRole?: string; roleId?: number | null } = {},
    ) {
      return prisma.tenantMembership.create({
        data: {
          tenantId,
          userId: ids[key],
          active: true,
          rbacStatus: "ACTIVE",
          legacyRole: rbac.legacyRole ?? "LAWYER",
          roleId: rbac.roleId ?? null,
        },
      });
    }

    async function makeProcess(tenantId: string, responsible: string) {
      const client = await prisma.client.create({
        data: { tenantId, name: `cliente ${responsible} ${suffix}` },
      });
      return (
        await prisma.process.create({
          data: {
            tenantId,
            clientId: client.id,
            area: "civil",
            responsibleLawyerId: ids[responsible],
          },
        })
      ).id;
    }

    const tokenFor = (key: string) =>
      signToken({ userId: ids[key], email: email(key), role: "AUTHOR" });

    /** Próximas chamadas: sessão de `key` no escritório `tenantId`. */
    function as(key: string, tenantId?: string, token = tokenFor(key)) {
      cookieJar.clear();
      cookieJar.set("blog_session", token);
      if (tenantId) cookieJar.set(ACTIVE_TENANT_COOKIE, tenantId);
    }

    function req(method: string, body?: unknown, headers?: HeadersInit) {
      return new NextRequest("http://localhost/api/painel/teste", {
        method,
        headers: { "content-type": "application/json", ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    }

    const at = <T extends Record<string, string>>(p: T) => ({
      params: Promise.resolve(p),
    });

    /** Status de cada rota ligada ao processo, na sessão atual. */
    async function statuses(processId: number) {
      const id = String(processId);
      return {
        honorariosGet: (await honorarios.GET(req("GET"), at({ id }))).status,
        honorariosPost: (
          await honorarios.POST(
            req("POST", { kind: "percentual", percentage: 20 }),
            at({ id }),
          )
        ).status,
        honorarioPatch: (
          await honorario.PATCH(
            req("PATCH", { notes: "x" }),
            at({ id, feeId: "999999999" }),
          )
        ).status,
        honorarioDelete: (
          await honorario.DELETE(req("DELETE"), at({ id, feeId: "999999999" }))
        ).status,
        parceirosGet: (await parceiros.GET(req("GET"), at({ id }))).status,
        parceiroDelete: (
          await parceiro.DELETE(
            req("DELETE"),
            at({ id, partnerId: "999999999" }),
          )
        ).status,
        repassesPost: (
          await repasses.POST(
            req("POST", { amount: "10,00" }),
            at({ id, partnerId: "999999999" }),
          )
        ).status,
        sucumbenciaGet: (await sucumbencia.GET(req("GET"), at({ id }))).status,
        valoresGet: (await valores.GET(req("GET"), at({ id }))).status,
        valorPatch: (
          await valor.PATCH(
            req("PATCH", { action: "discard" }),
            at({ id, valueId: "999999999" }),
          )
        ).status,
      };
    }

    const all = (status: number) => ({
      honorariosGet: status,
      honorariosPost: status,
      honorarioPatch: status,
      honorarioDelete: status,
      parceirosGet: status,
      parceiroDelete: status,
      repassesPost: status,
      sucumbenciaGet: status,
      valoresGet: status,
      valorPatch: status,
    });

    beforeAll(async () => {
      process.env.JWT_SECRET = SECRET;
      for (const id of TENANTS) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
      const grants = async (scope: string) => [
        { permissionId: await permission("processes", "VIEW"), scope },
        { permissionId: await permission("processes", "EDIT"), scope },
      ];
      roleSelfA = (
        await prisma.role.create({
          data: {
            tenantId: A,
            name: `Só os próprios ${suffix}`,
            permissions: { create: await grants("SELF") },
          },
        })
      ).id;
      roleAllB = (
        await prisma.role.create({
          data: {
            tenantId: B,
            name: `Todos ${suffix}`,
            permissions: { create: await grants("ALL") },
          },
        })
      ).id;

      for (const key of ["compartilhado", "outroA", "outroB", "adminA"]) {
        await makeUser(key);
      }
      await link(A, "compartilhado", { roleId: roleSelfA });
      await link(B, "compartilhado", { roleId: roleAllB });
      await link(A, "outroA", { roleId: roleSelfA });
      await link(B, "outroB", { roleId: roleAllB });
      await link(A, "adminA", { legacyRole: "ADMIN" });

      proc.P1 = await makeProcess(A, "compartilhado");
      proc.P2 = await makeProcess(A, "outroA");
      proc.PB = await makeProcess(B, "outroB");
    });

    afterAll(async () => {
      process.env.JWT_SECRET = ORIGINAL_SECRET;
      const userIds = Object.values(ids);
      const processIds = Object.values(proc);
      await prisma.feeConfiguration.deleteMany({
        where: { processId: { in: processIds } },
      });
      await prisma.userPermissionOverride.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userPermissionOverrideArchive.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.process.deleteMany({ where: { id: { in: processIds } } });
      await prisma.client.deleteMany({ where: { tenantId: { in: TENANTS } } });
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

    describe("dados ligados ao processo seguem o escopo do processo", () => {
      it("escopo SELF em A: processo alheio → 403 em todas as rotas, nada gravado", async () => {
        as("compartilhado", A);
        expect(await statuses(proc.P2)).toEqual(all(403));
        expect(
          await prisma.feeConfiguration.count({
            where: { processId: proc.P2 },
          }),
        ).toBe(0);
      });

      it("escopo SELF em A: o próprio processo passa da checagem de escopo", async () => {
        as("compartilhado", A);
        const s = await statuses(proc.P1);
        // Leitura e criação valem; ids de filhos inexistentes dão 404 do
        // próprio recurso (honorário, parceiro, valor), não 403.
        expect(s).toMatchObject({
          honorariosGet: 200,
          honorariosPost: 201,
          parceirosGet: 200,
          sucumbenciaGet: 200,
          valoresGet: 200,
        });
        for (const k of [
          "honorarioPatch",
          "honorarioDelete",
          "parceiroDelete",
          "repassesPost",
          "valorPatch",
        ] as const) {
          expect(s[k]).not.toBe(403);
        }
      });

      it("processo de outro escritório → 404, mesmo para quem vê tudo lá", async () => {
        as("compartilhado", A);
        expect(await statuses(proc.PB)).toEqual(all(404));
        // Em B (escopo ALL) a pessoa vê o processo de B, mas não os de A.
        as("compartilhado", B);
        expect((await statuses(proc.PB)).honorariosGet).toBe(200);
        expect(await statuses(proc.P2)).toEqual(all(404));
      });

      it("administrador de A vê qualquer processo de A, nenhum de B", async () => {
        as("adminA");
        expect((await statuses(proc.P2)).honorariosGet).toBe(200);
        expect(await statuses(proc.PB)).toEqual(all(404));
      });
    });

    describe("DENY por escritório", () => {
      it("gravar e remover um DENY no vínculo de A não muda nada em B", async () => {
        const mA = await prisma.tenantMembership.findUniqueOrThrow({
          where: {
            tenantId_userId: { tenantId: A, userId: ids.compartilhado },
          },
        });
        const override = await prisma.userPermissionOverride.create({
          data: {
            userId: ids.compartilhado,
            membershipId: mA.id,
            permissionId: await permission("processes", "VIEW"),
            effect: "DENY",
          },
        });
        as("compartilhado", A);
        expect((await statuses(proc.P1)).honorariosGet).toBe(403);
        as("compartilhado", B);
        expect((await statuses(proc.PB)).honorariosGet).toBe(200);

        await prisma.userPermissionOverride.delete({
          where: { id: override.id },
        });
        as("compartilhado", A);
        expect((await statuses(proc.P1)).honorariosGet).toBe(200);
        as("compartilhado", B);
        expect((await statuses(proc.PB)).honorariosGet).toBe(200);
      });
    });

    describe("sessão", () => {
      it("senha nova definida pelo administrador revoga as sessões abertas", async () => {
        const old = tokenFor("outroA");
        as("outroA", undefined, old);
        expect(await getCurrentUser()).toMatchObject({ tenantId: A });

        const detail = await getUserDetail(ids.outroA, A);
        const input: UpdateUserInput = {
          name: detail!.name,
          email: detail!.email,
          jobRoleId: detail!.jobRoleId,
          primaryDepartmentId: detail!.primaryDepartmentId,
          additionalDepartmentIds: detail!.additionalDepartmentIds,
          managerId: detail!.managerId,
          status: "ACTIVE",
          permissions: [],
          password: "senha-nova-de-teste",
        } as UpdateUserInput;
        await updateUser(ids.outroA, input, ids.adminA, "ADMIN", A);

        as("outroA", undefined, old);
        expect(await getCurrentUser()).toBeNull();
      });

      it("Bearer com JWT de sessão válido não autentica", async () => {
        cookieJar.clear();
        const res = await honorarios.GET(
          req("GET", undefined, {
            authorization: `Bearer ${tokenFor("adminA")}`,
          }),
          at({ id: String(proc.P2) }),
        );
        expect(res.status).toBe(401);
      });
    });
  },
);
