/**
 * A5.1C — quadro de Ações contra PostgreSQL REAL (TEST_DATABASE_URL, banco
 * descartável; sem a variável a suíte é pulada). As rotas rodam de verdade;
 * só a sessão (`requireTenantPermission`) é simulada, com a MESMA regra de
 * permissão da produção (ADMIN = ALL, senão cargo + escopo).
 *
 * Prova que indicadores, contagens por etapa, filtros, "Minhas ações" e a
 * lista usam só registros autorizados, que ação ligada a processo protegido
 * não aparece em lugar nenhum e que a preferência é por usuário e escritório.
 */
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return {
    prisma: new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.TEST_DATABASE_URL ||
            "postgresql://ninguem@127.0.0.1:1/sem_banco_test",
        },
      },
    }),
  };
});

const session = vi.hoisted(() => ({ userId: 0, tenantId: "" }));
vi.mock("@/lib/tenant/context", () => ({
  requireTenantPermission: vi.fn(async (resource: string, action: string) => {
    const { prisma } = await import("@/lib/prisma");
    const { getEffectivePermissions, loadMembershipAuthz } =
      await import("@/lib/permissions/repository");
    const { can } = await import("@/lib/permissions/engine");
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: session.userId },
      select: { id: true, kind: true },
    });
    // PR 1B: papel e permissões do vínculo no escritório da sessão.
    const authz = await loadMembershipAuthz(row.id, session.tenantId);
    if (!authz)
      throw Object.assign(new Error("Acesso negado"), { status: 403 });
    const user = { ...row, role: authz.legacyRole, tenantId: session.tenantId };
    let scope = "ALL";
    if (user.role !== "ADMIN") {
      const grant = can(
        await getEffectivePermissions(user.id, session.tenantId),
        resource,
        action,
      );
      if (!grant)
        throw Object.assign(new Error("Acesso negado"), { status: 403 });
      scope = grant.scope;
    }
    return {
      user,
      scope,
      tenant: {
        tenantId: session.tenantId,
        tenantSlug: session.tenantId,
        tenantName: session.tenantId,
        membershipId: "m",
        membershipRole: "member",
      },
    };
  }),
}));

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import {
  addDaysToDateKey,
  saoPauloDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";
import { ensurePrimaryDepartment } from "@/lib/organizacao/departamentos";
import { ensureTenantPipelines } from "./pipeline-seed";
import type { PermissionScope } from "@/lib/permissions/catalog";
import type { LegalActionListResult } from "./types";
import { GET as listRoute } from "@/app/api/painel/acoes/route";
import { PATCH as moveRoute } from "@/app/api/painel/acoes/[id]/mover/route";
import {
  GET as prefsGet,
  PATCH as prefsPatch,
} from "@/app/api/painel/acoes/preferencias/route";
import { PATCH as dashboardPrefsPatch } from "@/app/api/painel/dashboard/preferencias/route";
import { GET as optionsRoute } from "@/app/api/painel/acoes/opcoes/route";

// Semear dois escritórios passa dos 10 s padrão com a suíte inteira em
// paralelo; sem isto o hook expira e a limpeza corre com o seed pela metade.
const HOOK_TIMEOUT = 120_000;

describe.skipIf(!isLocalDb)(
  "A5.1C — quadro de Ações (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `a51c-a-${suffix}`;
    const B = `a51c-b-${suffix}`;
    const users: Record<string, number> = {};
    const depts: Record<string, number> = {};
    const acts: Record<string, number> = {};
    const stages: Record<string, number> = {};
    const roles: number[] = [];
    const today = saoPauloDateKey();
    const day = (offset: number) =>
      startOfDateOnlyDay(addDaysToDateKey(today, offset));

    const as = (key: string, tenantId = A) => {
      session.userId = users[key];
      session.tenantId = tenantId;
    };
    async function list(query = ""): Promise<LegalActionListResult> {
      const response = await listRoute(
        new NextRequest(`http://localhost/api/painel/acoes?${query}`),
      );
      expect(response.status).toBe(200);
      return response.json();
    }
    const titles = (result: LegalActionListResult) =>
      result.actions.map((action) => action.title).sort();
    const move = (key: string, stageKey: string, fromKey?: string) =>
      moveRoute(
        new NextRequest(
          `http://localhost/api/painel/acoes/${acts[key]}/mover`,
          {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              stageId: stages[stageKey],
              ...(fromKey ? { fromStageId: stages[fromKey] } : {}),
            }),
          },
        ),
        { params: Promise.resolve({ id: String(acts[key]) }) },
      );

    async function role(grants: Array<[string, string, PermissionScope]>) {
      const created = await prisma.role.create({
        data: {
          tenantId: A,
          name: `a51c-r${roles.length}-${suffix}`,
          permissions: {
            create: await Promise.all(
              grants.map(async ([resource, action, scope]) => ({
                permissionId: (
                  await prisma.permission.upsert({
                    where: { resource_action: { resource, action } },
                    create: { resource, action },
                    update: {},
                  })
                ).id,
                scope,
              })),
            ),
          },
        },
      });
      roles.push(created.id);
      return created.id;
    }

    async function user(
      key: string,
      tenantIds: string[],
      opts: { role?: string; roleId?: number; dept?: number } = {},
    ) {
      users[key] = (
        await prisma.user.create({
          data: {
            name: `${key} ${suffix}`,
            email: `${key}-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: opts.role ?? "LAWYER",
            status: "ACTIVE",
            active: true,
            roleId: opts.roleId ?? null,
            primaryDepartmentId: opts.dept ?? null,
            // PR 1B: cargo e departamento valem no primeiro escritório (são
            // dele); o papel, em todos.
            tenantMemberships: {
              create: tenantIds.map((tenantId, i) => ({
                tenantId,
                active: true,
                rbacStatus: "ACTIVE",
                legacyRole: opts.role ?? "LAWYER",
                roleId: i === 0 ? (opts.roleId ?? null) : null,
                primaryDepartmentId: i === 0 ? (opts.dept ?? null) : null,
              })),
            },
          },
        })
      ).id;
    }

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
      depts.geral = (await ensurePrimaryDepartment(prisma, A)).id;
      for (const [key, tenantId] of [
        ["civel", A],
        ["trab", A],
        ["outroB", B],
      ] as const) {
        depts[key] = (
          await prisma.department.create({
            data: {
              tenantId,
              name: `${key}-${suffix}`,
              code: `${key}-${suffix}`.toUpperCase(),
            },
          })
        ).id;
      }
      const rDept = await role([
        ["actions", "VIEW", "DEPARTMENT"],
        ["actions", "EDIT", "DEPARTMENT"],
        ["processes", "VIEW", "DEPARTMENT"],
      ]);
      const rProcSelf = await role([
        ["actions", "VIEW", "ALL"],
        ["actions", "EDIT", "ALL"],
        ["processes", "VIEW", "SELF"],
      ]);
      const rReader = await role([["actions", "VIEW", "SELF"]]);
      await user("admin", [A], { role: "ADMIN" });
      await user("ana", [A], { roleId: rDept, dept: depts.civel });
      await user("carla", [A], { dept: depts.civel });
      await user("bia", [A], { dept: depts.trab });
      await user("caio", [A], { roleId: rProcSelf });
      await user("leitor", [A], { roleId: rReader });
      await user("duo", [A, B], { role: "ADMIN" });
      await user("adminB", [B], { role: "ADMIN" });

      const clientOf = async (tenantId: string, dept: number, name: string) =>
        (
          await prisma.client.create({
            data: {
              tenantId,
              name: `${name} ${suffix}`,
              departmentId: dept,
              departmentSource: "MANUAL",
            },
          })
        ).id;
      const cCivel = await clientOf(A, depts.civel, "Cliente Cível");
      const cTrab = await clientOf(A, depts.trab, "Cliente Trabalhista");
      const cB = await clientOf(B, depts.outroB, "Cliente B");
      const processOf = async (client: number, dept: number, lawyer: number) =>
        (
          await prisma.process.create({
            data: {
              tenantId: A,
              clientId: client,
              processNumber: String(Math.floor(Math.random() * 1e15)).padStart(
                20,
                "7",
              ),
              area: "civil",
              responsibleLawyerId: lawyer,
              departmentId: dept,
              departmentSource: "MANUAL",
            },
          })
        ).id;
      const pCivel = await processOf(cCivel, depts.civel, users.carla);
      const pTrab = await processOf(cTrab, depts.trab, users.bia);

      const { generalPipelineId } = await ensureTenantPipelines(prisma, A);
      for (const stage of await prisma.legalActionStage.findMany({
        where: { pipelineId: generalPipelineId },
      })) {
        stages[stage.key] = stage.id;
      }
      const { generalPipelineId: pipelineB } = await ensureTenantPipelines(
        prisma,
        B,
      );
      const stageB = await prisma.legalActionStage.findFirstOrThrow({
        where: { pipelineId: pipelineB, key: "NOVA" },
      });

      const action = async (
        key: string,
        data: {
          client: number;
          process?: number;
          responsible: number;
          stage: string;
          due: Date | null;
        },
      ) => {
        acts[key] = (
          await prisma.legalAction.create({
            data: {
              tenantId: A,
              title: key,
              actionType: "Sintética",
              clientId: data.client,
              processId: data.process ?? null,
              responsibleId: data.responsible,
              stageId: stages[data.stage],
              dueDate: data.due,
            },
          })
        ).id;
      };
      // a1 Cível c/ processo Cível (Carla), atrasada.
      await action("a1 Contestação", {
        client: cCivel,
        process: pCivel,
        responsible: users.carla,
        stage: "NOVA",
        due: day(-1),
      });
      // a2 Cível sem processo (Ana), vence hoje.
      await action("a2 Réplica", {
        client: cCivel,
        responsible: users.ana,
        stage: "ANALISE",
        due: day(0),
      });
      // a3 Trabalhista c/ processo (Bia), em 3 dias.
      await action("a3 Recurso", {
        client: cTrab,
        process: pTrab,
        responsible: users.bia,
        stage: "NOVA",
        due: day(3),
      });
      // a4 Trabalhista sem processo (Caio), em 20 dias.
      await action("a4 Memoriais", {
        client: cTrab,
        responsible: users.caio,
        stage: "ANALISE",
        due: day(20),
      });
      // a5 concluída com prazo vencido: nunca conta como atrasada.
      await action("a5 Acordo", {
        client: cCivel,
        responsible: users.carla,
        stage: "CONCLUIDA",
        due: day(-1),
      });
      // a6 do Caio, mas o PROCESSO é da Bia (protegido para o Caio).
      await action("a6 Embargos", {
        client: cTrab,
        process: pTrab,
        responsible: users.caio,
        stage: "NOVA",
        due: day(-1),
      });
      // a7 do leitor, sem processo e sem prazo.
      await action("a7 Juntada", {
        client: cCivel,
        responsible: users.leitor,
        stage: "NOVA",
        due: null,
      });
      // Outro escritório, mesmo título: nunca aparece em A.
      await prisma.legalAction.create({
        data: {
          tenantId: B,
          title: "a1 Contestação",
          actionType: "Sintética",
          clientId: cB,
          responsibleId: users.adminB,
          stageId: stageB.id,
          dueDate: day(-1),
        },
      });
    }, HOOK_TIMEOUT);

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.legalAction.deleteMany({ where: { tenantId: id } });
        await prisma.agendaEvent.deleteMany({ where: { tenantId: id } });
        await prisma.legalActionStage.deleteMany({
          where: { pipeline: { tenantId: id } },
        });
        await prisma.legalActionPipeline.deleteMany({
          where: { tenantId: id },
        });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
      }
      await prisma.user.deleteMany({
        where: { id: { in: Object.values(users) } },
      });
      await prisma.role.deleteMany({ where: { id: { in: roles } } });
      for (const id of [A, B]) {
        await prisma.department.deleteMany({ where: { tenantId: id } });
        await prisma.setting.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.$disconnect();
    }, HOOK_TIMEOUT);

    it("ADMIN: indicadores, contagens por etapa e permissões de tela", async () => {
      as("admin");
      const result = await list();
      expect(result.total).toBe(7);
      expect(result.summary).toEqual({ open: 6, late: 2, today: 1, week: 1 });
      expect(result.stageCounts).toMatchObject({
        [stages.NOVA]: 4,
        [stages.ANALISE]: 2,
        [stages.CONCLUIDA]: 1,
      });
      expect(result.canCreate).toBe(true);
      expect(result.canEdit).toBe(true);
      // Departamento do card: processo, senão cliente.
      const byTitle = Object.fromEntries(
        result.actions.map((action) => [action.title, action]),
      );
      expect(byTitle["a3 Recurso"].department?.id).toBe(depts.trab);
      expect(byTitle["a2 Réplica"].department?.id).toBe(depts.civel);
    });

    it("indicador clicado filtra a lista e não muda os outros contadores", async () => {
      as("admin");
      const late = await list("due=late");
      expect(titles(late)).toEqual(["a1 Contestação", "a6 Embargos"]);
      expect(late.summary).toEqual({ open: 6, late: 2, today: 1, week: 1 });
      expect(late.stageCounts?.[stages.NOVA]).toBe(2);
      expect(titles(await list("due=today"))).toEqual(["a2 Réplica"]);
      expect(titles(await list("due=week"))).toEqual(["a3 Recurso"]);
      expect((await list("due=open")).total).toBe(6);
      // Legado `overdue=true` = atrasadas.
      expect(titles(await list("overdue=true"))).toEqual([
        "a1 Contestação",
        "a6 Embargos",
      ]);
    });

    it("DEPARTMENT: lista, indicadores e contagens só com o autorizado", async () => {
      as("ana");
      const result = await list();
      expect(titles(result)).toEqual([
        "a1 Contestação",
        "a2 Réplica",
        "a5 Acordo",
      ]);
      expect(result.summary).toEqual({ open: 2, late: 1, today: 1, week: 0 });
      expect(result.stageCounts).toEqual({
        [stages.NOVA]: 1,
        [stages.ANALISE]: 1,
        [stages.CONCLUIDA]: 1,
      });
      expect(result.canCreate).toBe(false);
      expect(result.canEdit).toBe(true);
    });

    it("processo protegido: ação do próprio usuário some da lista, dos indicadores e das contagens", async () => {
      as("caio");
      const result = await list();
      expect(titles(result)).toEqual([
        "a2 Réplica",
        "a4 Memoriais",
        "a5 Acordo",
        "a7 Juntada",
      ]);
      // a6 é do Caio, mas o processo é da Bia: não conta como atrasada.
      expect(result.summary).toEqual({ open: 3, late: 0, today: 1, week: 0 });
      expect(result.stageCounts?.[stages.NOVA]).toBe(1);
      expect(JSON.stringify(result)).not.toContain("a6 Embargos");
      // "Minhas ações" também não abre o processo protegido.
      expect(titles(await list("mine=true"))).toEqual(["a4 Memoriais"]);
    });

    it("busca por texto vale junto com o escopo do processo (o spread antigo a apagava)", async () => {
      as("caio");
      expect(titles(await list("q=Memoriais"))).toEqual(["a4 Memoriais"]);
      as("admin");
      expect(titles(await list("q=Contesta"))).toEqual(["a1 Contestação"]);
    });

    it("departamento estreita, nunca amplia; outro escritório não vaza", async () => {
      as("admin");
      expect(titles(await list(`departmentId=${depts.trab}`))).toEqual([
        "a3 Recurso",
        "a4 Memoriais",
        "a6 Embargos",
      ]);
      expect(titles(await list(`departmentId=${depts.civel}`))).toEqual([
        "a1 Contestação",
        "a2 Réplica",
        "a5 Acordo",
        "a7 Juntada",
      ]);
      expect((await list(`departmentId=${depts.outroB}`)).total).toBe(0);
      as("ana");
      const other = await list(`departmentId=${depts.trab}`);
      expect(other.total).toBe(0);
      expect(other.summary).toEqual({ open: 0, late: 0, today: 0, week: 0 });
    });

    it("Minhas ações usa a sessão, não o parâmetro", async () => {
      as("ana");
      expect(
        titles(await list(`mine=true&responsibleId=${users.carla}`)),
      ).toEqual(["a2 Réplica"]);
      // Responsável fora do escopo não amplia nada.
      as("leitor");
      expect((await list(`responsibleId=${users.carla}`)).total).toBe(0);
    });

    it("só leitura: sem processos:VIEW, só ações sem processo; sem EDIT, sem mover", async () => {
      as("leitor");
      const result = await list();
      expect(titles(result)).toEqual(["a7 Juntada"]);
      expect(result.canEdit).toBe(false);
      expect(result.canCreate).toBe(false);
      expect((await move("a7 Juntada", "ANALISE", "NOVA")).status).toBe(403);
    });

    it("mover respeita escopo da ação e do processo no servidor", async () => {
      as("ana");
      expect((await move("a1 Contestação", "ANALISE", "NOVA")).status).toBe(
        200,
      );
      // Contagem real acompanha o movimento.
      expect((await list()).stageCounts?.[stages.ANALISE]).toBe(2);
      expect((await move("a1 Contestação", "NOVA", "ANALISE")).status).toBe(
        200,
      );
      expect((await move("a3 Recurso", "ANALISE", "NOVA")).status).toBe(403);
      as("caio");
      expect((await move("a6 Embargos", "ANALISE", "NOVA")).status).toBe(403);
      expect((await move("a4 Memoriais", "NOVA", "ANALISE")).status).toBe(200);
      expect((await move("a4 Memoriais", "ANALISE", "NOVA")).status).toBe(200);
      // Conflito: quem moveu viu outra etapa.
      expect((await move("a4 Memoriais", "NOVA", "CONCLUIDA")).status).toBe(
        409,
      );
    });

    it("opções dos filtros são do escritório da sessão", async () => {
      as("admin");
      const body = await (await optionsRoute()).json();
      const ids = body.departments.map((d: { id: number }) => d.id);
      expect(ids).toEqual(
        expect.arrayContaining([depts.geral, depts.civel, depts.trab]),
      );
      expect(ids).not.toContain(depts.outroB);
      expect(body.responsibles.map((u: { id: number }) => u.id)).not.toContain(
        users.adminB,
      );
    });

    it("preferência por usuário E escritório; o dashboard não apaga a do quadro", async () => {
      const patch = (body: unknown) =>
        prefsPatch(
          new Request("http://localhost/api/painel/acoes/preferencias", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
        );
      const read = async () => (await (await prefsGet()).json()).preferences;

      as("duo", A);
      expect((await patch({ view: "compact", mine: true })).status).toBe(200);
      as("duo", B);
      expect((await patch({ view: "list", sort: "priority" })).status).toBe(
        200,
      );
      // Corpo não escolhe escritório nem aceita campo desconhecido.
      expect((await patch({ tenantId: A, view: "kanban" })).status).toBe(400);
      expect((await patch({})).status).toBe(400);
      expect((await patch({ view: "mosaico" })).status).toBe(400);

      as("duo", A);
      expect(await read()).toMatchObject({ view: "compact", mine: true });
      as("duo", B);
      expect(await read()).toMatchObject({
        view: "list",
        sort: "priority",
        mine: false,
      });
      // Outro usuário no mesmo escritório não herda nada.
      as("admin", A);
      expect(await read()).toMatchObject({ view: "kanban", mine: false });

      // Dashboard grava as dele sem apagar o quadro.
      as("duo", A);
      const dash = await dashboardPrefsPatch(
        new Request("http://localhost/api/painel/dashboard/preferencias", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ defaultView: "juridico" }),
        }),
      );
      expect(dash.status).toBe(200);
      const stored = await prisma.user.findUniqueOrThrow({
        where: { id: users.duo },
        select: { dashboardPreferences: true },
      });
      expect(stored.dashboardPreferences).toMatchObject({
        defaultView: "juridico",
        actionsBoard: {
          [A]: { view: "compact", mine: true },
          [B]: { view: "list", sort: "priority" },
        },
      });
      // E o quadro grava sem apagar o dashboard.
      expect((await patch({ view: "kanban" })).status).toBe(200);
      const again = await prisma.user.findUniqueOrThrow({
        where: { id: users.duo },
        select: { dashboardPreferences: true },
      });
      expect(again.dashboardPreferences).toMatchObject({
        defaultView: "juridico",
        actionsBoard: { [A]: { view: "kanban" }, [B]: { view: "list" } },
      });
    });
  },
);
