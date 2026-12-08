/**
 * A5.1B — distribuição por OAB e conclusão do escopo, contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 * Nenhuma chamada ao fornecedor.
 */
import { randomUUID } from "node:crypto";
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
const supplier = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/lib/sij/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/sij/client")>();
  return {
    ...original,
    fetchSijCases: vi.fn(() => {
      supplier.calls++;
      throw new Error("chamada ao fornecedor proibida neste teste");
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import { saoPauloDateKey } from "@/lib/datas";
import { processPage, type SyncCounters } from "@/lib/publicacoes/sync";
import { normalizeOab } from "@/lib/sij/oab";
import { setOabDistribution } from "./distribuicao";
import { backfillTenantDistribution } from "./backfill-distribuicao";
import { ensurePrimaryDepartment } from "./departamentos";
import { ensureTenantPipelines } from "@/lib/acoes/pipeline-seed";
import { scopeContextFor } from "@/lib/permissions/repository";
import type { PermissionScope } from "@/lib/permissions/catalog";
import {
  discoveryScopeWhere,
  isRoutedInScope,
  publicationScopeWhere,
} from "@/lib/permissions/scope-filters";
import { listPublications } from "@/lib/publicacoes/repository";
import { listDiscoveries, routeDiscovery } from "@/lib/processos/discovery";
import { listLegalNotifications } from "@/lib/notificacoes/juridicas";
import { getDashboard } from "@/lib/dashboard/repository";
import { dashboardAccessFor, legalActionWhere } from "@/lib/dashboard/access";
import {
  actionProcessVisible,
  processGrantFor,
} from "@/lib/acoes/process-scope";
import {
  auditableFilters,
  exportGrant,
  seesWholeBase,
} from "@/lib/dados/export-scope";

// CNJs sintéticos com dígito verificador correto.
const CNJ_1 = "10001233820255040011";
const CNJ_2 = "50001232720254047100";
const CNJ_3 = "07108026720248130024";
const CNJ_4 = "00012340320268260100";

describe.skipIf(!isLocalDb)(
  "A5.1B — distribuição por OAB e escopo (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `a51b-a-${suffix}`;
    const B = `a51b-b-${suffix}`;
    const today = saoPauloDateKey(new Date());
    const users: Record<string, number> = {};
    const depts: Record<string, number> = {};
    const oabs: Record<string, number> = {};
    const roles: number[] = [];
    const perm: Record<string, number> = {};
    let clientA = 0;
    const OAB = {
      civel1: ["RS", "111111"],
      civel2: ["RS", "222222"],
      trab: ["RS", "333333"],
      inativo: ["RS", "444444"],
      semDestino: ["RS", "555555"],
    } as const;
    const tenantOabs = new Set(
      Object.values(OAB).map(([uf, n]) => normalizeOab(uf, n)!),
    );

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

    async function role(grants: Array<[string, string, PermissionScope]>) {
      const r = await prisma.role.create({
        data: {
          tenantId: A,
          name: `r${roles.length}-${suffix}`,
          permissions: {
            create: await Promise.all(
              grants.map(async ([res, act, scope]) => ({
                permissionId: await permission(res, act),
                scope,
              })),
            ),
          },
        },
      });
      roles.push(r.id);
      return r.id;
    }

    async function user(
      key: string,
      tenantId: string,
      opts: {
        role?: string;
        roleId?: number;
        dept?: number;
        managerId?: number;
      } = {},
    ) {
      users[key] = (
        await prisma.user.create({
          data: {
            name: key,
            email: `${key}-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: opts.role ?? "LAWYER",
            status: "ACTIVE",
            active: true,
            roleId: opts.roleId ?? null,
            primaryDepartmentId: opts.dept ?? null,
            managerId: opts.managerId ?? null,
            // PR 1B: a autorização lê o vínculo (ACTIVE) deste escritório.
            tenantMemberships: {
              create: {
                tenantId,
                active: true,
                rbacStatus: "ACTIVE",
                legacyRole: opts.role ?? "LAWYER",
                roleId: opts.roleId ?? null,
                primaryDepartmentId: opts.dept ?? null,
                managerUserId: opts.managerId ?? null,
              },
            },
          },
        })
      ).id;
    }

    const item = (
      cnj: string,
      oabKeys: Array<keyof typeof OAB>,
      extra = {},
    ) => ({
      id: randomUUID(),
      numeroProcesso: cnj,
      dataDisponibilizacao: today,
      meio: "D",
      nomeClasse: "PROCEDIMENTO COMUM CÍVEL",
      nomeOrgao: "1ª Vara Sintética",
      siglaTribunal: "TJSP",
      texto: "Fica V. Sa. intimado do despacho sintético.",
      tipoComunicacao: "Intimação",
      tipoDocumento: "Notificação",
      link: null,
      visualizado: false,
      advogados: oabKeys.map((k) => ({
        nome: "Adv",
        inscricoesOab: {
          principal: { ufOab: OAB[k][0], numeroOab: OAB[k][1] },
          suplementares: [],
        },
      })),
      ...extra,
    });

    const ingest = (items: unknown[], historical = false) => {
      const counters: SyncCounters = {
        fetched: 0,
        created: 0,
        updated: 0,
        skipped: 0,
        linked: 0,
        suggested: 0,
        applied: 0,
      };
      return processPage(
        items,
        counters,
        [],
        prisma,
        A,
        tenantOabs,
        undefined,
        {
          historical,
        },
      );
    };

    const pubByCnj = (cnj: string) =>
      prisma.courtPublication.findMany({
        where: { tenantId: A, processNumber: cnj },
        orderBy: { id: "asc" },
      });
    const discovery = (cnj: string) =>
      prisma.processDiscovery.findUniqueOrThrow({
        where: { tenantId_processNumber: { tenantId: A, processNumber: cnj } },
      });
    const ctxOf = async (key: string, scope: PermissionScope) => ({
      scope,
      ctx: await scopeContextFor(users[key], scope, A),
    });

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
      depts.geral = (await ensurePrimaryDepartment(prisma, A)).id;
      for (const [key, tenantId, active] of [
        ["civel", A, true],
        ["trab", A, true],
        ["inativo", A, false],
        ["outroB", B, true],
      ] as const) {
        depts[key] = (
          await prisma.department.create({
            data: {
              tenantId,
              name: `${key}-${suffix}`,
              code: `${key}-${suffix}`.toUpperCase(),
              isActive: active,
            },
          })
        ).id;
      }
      const procs = (
        scope: PermissionScope,
      ): Array<[string, string, PermissionScope]> => [
        ["processes", "VIEW", scope],
        ["processes", "EDIT", scope],
      ];
      const rDept = await role(procs("DEPARTMENT"));
      const rSelf = await role(procs("SELF"));
      const rTeam = await role(procs("SUBORDINATES"));
      const rAll = await role([
        ...procs("ALL"),
        ["actions", "VIEW", "ALL"],
        ["deadlines", "VIEW", "ALL"],
        ["clients", "VIEW", "ALL"],
      ]);
      const rSelfActions = await role([
        ...procs("SELF"),
        ["actions", "VIEW", "ALL"],
        ["deadlines", "VIEW", "ALL"],
        ["clients", "VIEW", "ALL"],
        ["clients", "EXPORT", "ALL"],
      ]);
      await user("admin", A, { role: "ADMIN" });
      await user("todos", A, { roleId: rAll });
      await user("gestor", A, { roleId: rTeam });
      await user("civel", A, { roleId: rDept, dept: depts.civel });
      await user("trab", A, { roleId: rDept, dept: depts.trab });
      await user("advogado", A, {
        roleId: rSelf,
        dept: depts.civel,
        managerId: users.gestor,
      });
      await user("operador", A, { roleId: rSelfActions });
      await user("semAcesso", A, { role: "AUTHOR" });
      await user("adminB", B, { role: "ADMIN" });
      for (const [key, [uf, number]] of Object.entries(OAB)) {
        oabs[key] = (
          await prisma.monitoredOab.create({
            data: { tenantId: A, uf, number, source: "MANUAL" },
          })
        ).id;
      }
      const cfg = (
        departmentId: number | null,
        defaultResponsibleId: number | null,
        usePrimaryFallback = true,
      ) => ({
        departmentId,
        defaultResponsibleId,
        usePrimaryFallback,
      });
      await setOabDistribution(
        A,
        oabs.civel1,
        cfg(depts.civel, null),
        users.admin,
      );
      await setOabDistribution(
        A,
        oabs.civel2,
        cfg(depts.civel, users.advogado),
        users.admin,
      );
      await setOabDistribution(
        A,
        oabs.trab,
        cfg(depts.trab, null),
        users.admin,
      );
      // Departamento desativado depois de configurado: cai no fallback.
      await prisma.monitoredOab.update({
        where: { id: oabs.inativo },
        data: { departmentId: depts.inativo },
      });
      await setOabDistribution(
        A,
        oabs.semDestino,
        cfg(null, null, false),
        users.admin,
      );
      clientA = (
        await prisma.client.create({
          data: { tenantId: A, type: "PF", name: "Cliente sintético" },
        })
      ).id;
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.legalNotification.deleteMany({ where: { tenantId: id } });
        await prisma.processDiscovery.deleteMany({ where: { tenantId: id } });
        await prisma.publicationSuggestion.deleteMany({
          where: { tenantId: id },
        });
        await prisma.processValue.deleteMany({ where: { tenantId: id } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: id } });
        await prisma.legalAction.deleteMany({ where: { tenantId: id } });
        await prisma.legalActionStage.deleteMany({
          where: { pipeline: { tenantId: id } },
        });
        await prisma.legalActionPipeline.deleteMany({
          where: { tenantId: id },
        });
        await prisma.deadline.deleteMany({
          where: { process: { tenantId: id } },
        });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.monitoredOab.deleteMany({ where: { tenantId: id } });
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
    });

    it("configuração: valida departamento e responsável do escritório", async () => {
      await expect(
        setOabDistribution(
          A,
          oabs.civel1,
          {
            departmentId: depts.outroB,
            defaultResponsibleId: null,
            usePrimaryFallback: true,
          },
          users.admin,
        ),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        setOabDistribution(
          A,
          oabs.civel1,
          {
            departmentId: depts.civel,
            defaultResponsibleId: users.semAcesso,
            usePrimaryFallback: true,
          },
          users.admin,
        ),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        setOabDistribution(
          B,
          oabs.civel1,
          {
            departmentId: null,
            defaultResponsibleId: null,
            usePrimaryFallback: true,
          },
          users.adminB,
        ),
      ).rejects.toMatchObject({ status: 404 });
    });

    it("OAB por departamento, responsável padrão e consolidação do mesmo CNJ", async () => {
      await ingest([item(CNJ_1, ["civel1"]), item(CNJ_1, ["civel2"])]);
      const pubs = await pubByCnj(CNJ_1);
      expect(pubs.map((p) => [p.routing, p.departmentId])).toEqual([
        ["OAB", depts.civel],
        ["OAB", depts.civel],
      ]);
      expect(pubs[1].responsibleUserId).toBe(users.advogado);
      const d = await discovery(CNJ_1);
      expect(d).toMatchObject({ routing: "OAB", departmentId: depts.civel });
      // Um só responsável definido entre as comunicações: ele é o da sugestão.
      expect(d.responsibleUserId).toBe(users.advogado);
      expect(
        await prisma.processDiscovery.count({
          where: { tenantId: A, processNumber: CNJ_1 },
        }),
      ).toBe(1);
      expect(supplier.calls).toBe(0);
    });

    it("OABs de departamentos diferentes → REVISAO, só quem vê tudo; decisão autorizada fica", async () => {
      await ingest([item(CNJ_2, ["civel1", "trab"])]);
      const [pub] = await pubByCnj(CNJ_2);
      expect(pub).toMatchObject({ routing: "REVISAO", departmentId: null });
      const d = await discovery(CNJ_2);
      expect(d.routing).toBe("REVISAO");
      for (const [key, scope, visible] of [
        ["civel", "DEPARTMENT", false],
        ["trab", "DEPARTMENT", false],
        ["advogado", "SELF", false],
        ["todos", "ALL", true],
      ] as const) {
        const { ctx } = await ctxOf(key, scope);
        expect(isRoutedInScope(scope, { ...d, process: null }, ctx)).toBe(
          visible,
        );
      }
      await routeDiscovery(
        d.id,
        A,
        { departmentId: depts.trab, responsibleUserId: null },
        users.admin,
      );
      // Nova comunicação conflitante não desfaz a decisão da pessoa.
      await ingest([item(CNJ_2, ["civel1"])]);
      expect(await discovery(CNJ_2)).toMatchObject({
        routing: "MANUAL",
        departmentId: depts.trab,
      });
    });

    it("departamento desativado cai no principal; sem destino e sem fallback fica sem distribuição", async () => {
      await ingest([item(CNJ_3, ["inativo"]), item(CNJ_4, ["semDestino"])]);
      expect((await pubByCnj(CNJ_3))[0]).toMatchObject({
        routing: "OAB",
        departmentId: depts.geral,
      });
      expect((await pubByCnj(CNJ_4))[0]).toMatchObject({
        routing: null,
        departmentId: null,
      });
    });

    it("mudar o destino da OAB não move comunicações antigas", async () => {
      const before = (await pubByCnj(CNJ_1)).map((p) => p.departmentId);
      await setOabDistribution(
        A,
        oabs.civel1,
        {
          departmentId: depts.trab,
          defaultResponsibleId: null,
          usePrimaryFallback: true,
        },
        users.admin,
      );
      expect((await pubByCnj(CNJ_1)).map((p) => p.departmentId)).toEqual(
        before,
      );
      await setOabDistribution(
        A,
        oabs.civel1,
        {
          departmentId: depts.civel,
          defaultResponsibleId: null,
          usePrimaryFallback: true,
        },
        users.admin,
      );
    });

    it("caixa e sugestões: departamento, responsável e hierarquia; contagens iguais à lista", async () => {
      const visible = async (key: string, scope: PermissionScope) => {
        const { ctx } = await ctxOf(key, scope);
        const list = await listPublications(
          A,
          { pageSize: 100 },
          prisma,
          publicationScopeWhere(scope, ctx),
        );
        const disc = await listDiscoveries(
          A,
          { pageSize: 100 },
          prisma,
          discoveryScopeWhere(scope, ctx),
        );
        return {
          cnjs: new Set(list.items.map((p) => p.processNumber)),
          total: list.total,
          disc: disc.items.map((d) => d.processNumber),
        };
      };
      const civel = await visible("civel", "DEPARTMENT");
      expect(civel.cnjs.has(CNJ_1)).toBe(true);
      expect(civel.cnjs.has(CNJ_4)).toBe(false);
      // A comunicação em REVISAO do CNJ_2 não aparece (a posterior, roteada
      // só ao cível, aparece); a sugestão decidida para o trabalhista, não.
      const { ctx: civelCtx } = await ctxOf("civel", "DEPARTMENT");
      const [revisao] = await pubByCnj(CNJ_2);
      const civelIds = (
        await listPublications(
          A,
          { pageSize: 100 },
          prisma,
          publicationScopeWhere("DEPARTMENT", civelCtx),
        )
      ).items.map((p) => p.id);
      expect(civelIds).not.toContain(revisao.id);
      expect(civel.disc).not.toContain(CNJ_2);
      const trab = await visible("trab", "DEPARTMENT");
      expect(trab.cnjs.has(CNJ_1)).toBe(false);
      expect(trab.disc).toContain(CNJ_2); // decidido para o trabalhista
      // Responsável padrão (SELF) e o gestor dele (SUBORDINATES).
      const adv = await visible("advogado", "SELF");
      expect([...adv.cnjs]).toEqual([CNJ_1]);
      const gestor = await visible("gestor", "SUBORDINATES");
      expect(gestor.cnjs.has(CNJ_1)).toBe(true);
      const todos = await visible("todos", "ALL");
      expect(todos.cnjs.has(CNJ_4)).toBe(true);
    });

    it("processo protegido: vinculada segue o escopo do processo, não a distribuição", async () => {
      const proc = await prisma.process.create({
        data: {
          tenantId: A,
          clientId: clientA,
          area: "civil",
          status: "arquivado",
          responsibleLawyerId: users.todos,
          departmentId: depts.trab,
          departmentSource: "MANUAL",
        },
      });
      const [pub] = await pubByCnj(CNJ_1);
      await prisma.courtPublication.update({
        where: { id: pub.id },
        data: { processId: proc.id, status: "VINCULADA" },
      });
      const { ctx } = await ctxOf("civel", "DEPARTMENT");
      const list = await listPublications(
        A,
        { pageSize: 100 },
        prisma,
        publicationScopeWhere("DEPARTMENT", ctx),
      );
      expect(list.items.map((p) => p.id)).not.toContain(pub.id);
      await prisma.courtPublication.update({
        where: { id: pub.id },
        data: { processId: null, status: "NOVA" },
      });
    });

    it("A5: aviso de processo identificado só para quem pode ver; revogação e sigilo", async () => {
      await prisma.legalNotification.deleteMany({ where: { tenantId: A } });
      await ingest([
        item("40001231020264047100", ["civel2"], {
          texto: "Processo sigiloso. Trecho reservado sintético.",
        }),
      ]);
      const notified = (
        await prisma.legalNotification.findMany({
          where: { tenantId: A, type: "PROCESSO_IDENTIFICADO" },
        })
      ).map((n) => n.userId);
      expect(notified).toEqual(
        expect.arrayContaining([
          users.admin,
          users.todos,
          users.civel,
          users.advogado,
          users.gestor,
        ]),
      );
      expect(notified).not.toContain(users.trab);
      expect(notified).not.toContain(users.semAcesso);
      const rows = await prisma.legalNotification.findMany({
        where: { tenantId: A, type: "PROCESSO_IDENTIFICADO" },
      });
      for (const r of rows) {
        expect(r.sensitive).toBe(true);
        expect(r.body).not.toMatch(/reservado|TJSP/);
      }
      // Revogação: o advogado sai do responsável da sugestão → some na leitura.
      const viewer = {
        tenantId: A,
        userId: users.advogado,
        role: "LAWYER",
        modules: null,
      };
      expect(await listLegalNotifications(viewer)).toHaveLength(1);
      await prisma.processDiscovery.updateMany({
        where: { tenantId: A, processNumber: "40001231020264047100" },
        data: { responsibleUserId: null },
      });
      expect(await listLegalNotifications(viewer)).toHaveLength(0);
    });

    it("dashboard: contagens e listas no escopo; financeiro e prazo de processo protegido não vazam", async () => {
      const mine = await prisma.process.create({
        data: {
          tenantId: A,
          clientId: clientA,
          area: "civil",
          status: "em_andamento",
          responsibleLawyerId: users.operador,
        },
      });
      const other = await prisma.process.create({
        data: {
          tenantId: A,
          clientId: clientA,
          area: "civil",
          status: "em_andamento",
          responsibleLawyerId: users.todos,
        },
      });
      const due = new Date(Date.now() + 2 * 86_400_000);
      await prisma.deadline.create({
        data: { processId: mine.id, title: "meu", dueDate: due },
      });
      await prisma.deadline.create({
        data: { processId: other.id, title: "alheio", dueDate: due },
      });
      const operador = { id: users.operador, role: "LAWYER", tenantId: A };
      const access = await dashboardAccessFor(operador);
      const dash = await getDashboard(A, new Date(), access);
      // Prazos ALL, processos SELF: o prazo do processo alheio não aparece.
      expect(dash.proximosPrazos.map((p) => p.title)).toEqual(["meu"]);
      expect(dash.kpis.processosAtivos).toBe(1);
      expect(dash.financeVisible).toBe(false);
      expect(dash.finance.vencido).toBe(0);
      const full = await getDashboard(A, new Date());
      expect(full.kpis.processosAtivos).toBeGreaterThanOrEqual(2);
      expect(full.financeVisible).toBe(true);
      // Sem acesso a processos, nenhum processo conta.
      const noAccess = await getDashboard(
        A,
        new Date(),
        await dashboardAccessFor({
          id: users.semAcesso,
          role: "AUTHOR",
          tenantId: A,
        }),
      );
      expect(noAccess.kpis.processosAtivos).toBe(0);
      expect(noAccess.proximosPrazos).toHaveLength(0);
    });

    it("ações ligadas a processo protegido não aparecem pela permissão da ação", async () => {
      await ensureTenantPipelines(prisma, A);
      const stage = await prisma.legalActionStage.findFirstOrThrow({
        where: { pipeline: { tenantId: A } },
        select: { id: true },
      });
      const other = await prisma.process.findFirstOrThrow({
        where: { tenantId: A, responsibleLawyerId: users.todos },
      });
      const operador = { id: users.operador, role: "LAWYER", tenantId: A };
      expect(await actionProcessVisible(operador, other.id, A)).toBe(false);
      expect(await actionProcessVisible(operador, null, A)).toBe(true);
      expect(
        await actionProcessVisible(
          { id: users.todos, role: "LAWYER", tenantId: A },
          other.id,
          A,
        ),
      ).toBe(true);
      const processes = await processGrantFor(operador);
      const where = legalActionWhere(
        { tenantId: A },
        {
          actions: {
            scope: "ALL",
            ctx: { userId: users.operador, departmentPeerIds: [] },
          },
          processes,
        },
      );
      expect(JSON.stringify(where)).toContain("processId");
      const action = await prisma.legalAction.create({
        data: {
          tenantId: A,
          clientId: clientA,
          processId: other.id,
          title: "Ação sintética",
          actionType: "outro",
          stageId: stage.id,
        },
      });
      const own = await prisma.legalAction.create({
        data: {
          tenantId: A,
          clientId: clientA,
          title: "Ação sem processo",
          actionType: "outro",
          stageId: stage.id,
        },
      });
      const visible = (
        await prisma.legalAction.findMany({ where, select: { id: true } })
      ).map((a) => a.id);
      expect(visible).not.toContain(action.id);
      expect(visible).toContain(own.id);
    });

    it("exportação exige EXPORT; auditoria sem conteúdo sensível", async () => {
      expect(
        await exportGrant(
          { id: users.operador, role: "LAWYER", tenantId: A },
          "clients",
        ),
      ).toBe("ALL");
      expect(
        await exportGrant(
          { id: users.operador, role: "LAWYER", tenantId: A },
          "processes",
        ),
      ).toBeNull();
      expect(
        await exportGrant(
          { id: users.todos, role: "LAWYER", tenantId: A },
          "clients",
        ),
      ).toBeNull();
      expect(
        await exportGrant(
          { id: users.admin, role: "ADMIN", tenantId: A },
          "agreements",
        ),
      ).toBe("ALL");
      expect(
        await seesWholeBase({ id: users.todos, role: "LAWYER", tenantId: A }),
      ).toBe(false);
      expect(
        await seesWholeBase({ id: users.admin, role: "ADMIN", tenantId: A }),
      ).toBe(true);
      expect(
        auditableFilters({
          q: "123.456.789-00",
          ids: [1, 2, 3],
          status: "active",
          columns: ["a"],
        }),
      ).toEqual({
        q: "[informado]",
        idsCount: 3,
        status: "active",
        columns: 1,
      });
    });

    it("backfill: simula sem gravar; aplica só com evidência; idempotente; não toca vinculadas nem MANUAL", async () => {
      const legacy = await prisma.courtPublication.create({
        data: {
          tenantId: A,
          provider: "SIJ",
          externalId: `legacy-${suffix}`,
          processNumber: CNJ_3,
          status: "NOVA",
          availableAt: new Date(`${today}T15:00:00.000Z`),
          text: "Comunicação antiga sintética.",
          textHash: `h-${suffix}`,
          payload: item(CNJ_3, ["trab"]),
          category: "INTIMACAO",
        },
      });
      const noEvidence = await prisma.courtPublication.create({
        data: {
          tenantId: A,
          provider: "SIJ",
          externalId: `legacy2-${suffix}`,
          processNumber: CNJ_3,
          status: "NOVA",
          availableAt: new Date(`${today}T15:00:00.000Z`),
          text: "Outra antiga sintética.",
          textHash: `h2-${suffix}`,
          payload: item(CNJ_3, ["inativo"]),
          category: "INTIMACAO",
        },
      });
      const dry = await backfillTenantDistribution(prisma, A, { apply: false });
      expect(dry.routedOab).toBeGreaterThanOrEqual(1);
      expect(
        (
          await prisma.courtPublication.findUniqueOrThrow({
            where: { id: legacy.id },
          })
        ).routing,
      ).toBeNull();
      await backfillTenantDistribution(prisma, A, { apply: true });
      expect(
        await prisma.courtPublication.findUniqueOrThrow({
          where: { id: legacy.id },
        }),
      ).toMatchObject({
        routing: "OAB",
        departmentId: depts.trab,
      });
      // Fallback (departamento inativo → principal) não é evidência.
      expect(
        (
          await prisma.courtPublication.findUniqueOrThrow({
            where: { id: noEvidence.id },
          })
        ).routing,
      ).toBeNull();
      const again = await backfillTenantDistribution(prisma, A, {
        apply: true,
      });
      expect(again.routedOab + again.routedRevisao).toBe(0);
      expect(await discovery(CNJ_2)).toMatchObject({
        routing: "MANUAL",
        departmentId: depts.trab,
      });
    });
  },
);
