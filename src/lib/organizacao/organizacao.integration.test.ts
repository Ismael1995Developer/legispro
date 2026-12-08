/**
 * A5.1A — departamentos, responsabilidade e RBAC contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 * Cobre: principal único (inclusive sob concorrência), criação de escritório,
 * cadastro com departamento, transferência individual e em lote com
 * auditoria, escopos DEPARTMENT e SUBORDINATES, isolamento entre escritórios,
 * revogação, backfill de registros antigos sem ampliar visibilidade,
 * exportação com escopo e a leitura das notificações da A5.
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

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import {
  ensurePrimaryDepartment,
  listEligibleResponsibles,
  setPrimaryDepartment,
} from "./departamentos";
import { transferResponsibility } from "./responsabilidade";
import {
  backfillTenantResponsibility,
  validateTenantResponsibility,
} from "./backfill";
import {
  deleteDepartment,
  updateDepartment,
} from "@/lib/departments/repository";
import {
  createProcess,
  listProcesses,
} from "@/lib/processos/process-repository";
import { createClient, listClients } from "@/lib/clientes/client-repository";
import { scopeContextFor } from "@/lib/permissions/repository";
import {
  clientScopeWhere,
  isRecordInScope,
  processScopeWhere,
} from "@/lib/permissions/scope-filters";
import type { PermissionScope } from "@/lib/permissions/catalog";
import { findProcessIdsForExport } from "@/lib/dados/export-queries";
import { provisionTenant } from "@/lib/platform/provision-tenant";
import { listLegalNotifications } from "@/lib/notificacoes/juridicas";

describe.skipIf(!isLocalDb)(
  "A5.1A — departamentos e responsabilidade (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `a51-a-${suffix}`;
    const B = `a51-b-${suffix}`;
    const users: Record<string, number> = {};
    const depts: Record<string, number> = {};
    const roles: number[] = [];
    let clientA = 0;
    const perm: Record<string, number> = {};

    async function permission(resource: string, action: string) {
      const key = `${resource}:${action}`;
      if (!perm[key]) {
        perm[key] = (
          await prisma.permission.upsert({
            where: { resource_action: { resource, action } },
            create: { resource, action },
            update: {},
          })
        ).id;
      }
      return perm[key];
    }

    /** Cargo com VIEW/EDIT de clientes e processos no escopo pedido. */
    async function role(tenantId: string, scope: PermissionScope) {
      const ids = await Promise.all([
        permission("processes", "VIEW"),
        permission("processes", "EDIT"),
        permission("processes", "CREATE"),
        permission("clients", "VIEW"),
        permission("clients", "EDIT"),
        permission("clients", "CREATE"),
      ]);
      const r = await prisma.role.create({
        data: {
          tenantId,
          name: `${scope} ${suffix} ${roles.length}`,
          permissions: {
            create: ids.map((permissionId) => ({ permissionId, scope })),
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
      return users[key];
    }

    async function process(
      tenantId: string,
      data: {
        clientId: number;
        responsibleLawyerId?: number | null;
        departmentId?: number | null;
        departmentSource?: string | null;
      },
    ) {
      return prisma.process.create({
        data: {
          tenantId,
          area: "civil",
          status: "arquivado",
          clientId: data.clientId,
          responsibleLawyerId: data.responsibleLawyerId ?? null,
          departmentId: data.departmentId ?? null,
          departmentSource: data.departmentSource ?? null,
        },
      });
    }

    const visibleProcessIds = async (key: string, scope: PermissionScope) => {
      const ctx = await scopeContextFor(users[key], scope, A);
      const rows = await prisma.process.findMany({
        where: { AND: [{ tenantId: A }, processScopeWhere(scope, ctx) ?? {}] },
        select: { id: true },
      });
      return rows.map((r) => r.id).sort((x, y) => x - y);
    };

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({ data: { id, slug: id, name: id } });
      }
      for (const [key, tenantId] of [
        ["civel", A],
        ["trab", A],
        ["inativo", A],
        ["outroB", B],
      ] as const) {
        depts[key] = (
          await prisma.department.create({
            data: {
              tenantId,
              name: `${key}-${suffix}`,
              code: `${key}-${suffix}`.toUpperCase(),
              isActive: key !== "inativo",
            },
          })
        ).id;
      }
      const roleDept = await role(A, "DEPARTMENT");
      const roleSelf = await role(A, "SELF");
      const roleTeam = await role(A, "SUBORDINATES");
      await user("admin", A, { role: "ADMIN" });
      await user("gestor", A, { roleId: roleTeam, dept: depts.trab });
      await user("civel1", A, { roleId: roleDept, dept: depts.civel });
      await user("civel2", A, {
        roleId: roleSelf,
        dept: depts.civel,
        managerId: users.gestor,
      });
      await user("trab1", A, { roleId: roleDept, dept: depts.trab });
      await user("semAcesso", A, { role: "AUTHOR" });
      await user("adminB", B, { role: "ADMIN", dept: depts.outroB });
      clientA = (
        await prisma.client.create({
          data: { tenantId: A, type: "PF", name: "Cliente sintético" },
        })
      ).id;
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.legalNotification.deleteMany({ where: { tenantId: id } });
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
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.$disconnect();
    });

    it("principal: criado uma vez sob concorrência, nunca dois por escritório", async () => {
      const results = await Promise.all(
        Array.from({ length: 6 }, () => ensurePrimaryDepartment(prisma, A)),
      );
      expect(new Set(results.map((r) => r.id)).size).toBe(1);
      expect(results.filter((r) => r.created)).toHaveLength(1);
      depts.geral = results[0].id;
      const geral = await prisma.department.findUniqueOrThrow({
        where: { id: depts.geral },
      });
      expect(geral).toMatchObject({ name: "Geral", isPrimary: true });
      // O banco recusa um segundo principal.
      await expect(
        prisma.department.update({
          where: { id: depts.civel },
          data: { isPrimary: true },
        }),
      ).rejects.toThrow();
      // Departamentos existentes ficaram como estavam.
      expect(await prisma.department.count({ where: { tenantId: A } })).toBe(4);
    });

    it("principal: trocar mantém exatamente um; inativo e de outro escritório são recusados", async () => {
      await Promise.all([
        setPrimaryDepartment(A, depts.civel, users.admin),
        setPrimaryDepartment(A, depts.trab, users.admin),
      ]);
      expect(
        await prisma.department.count({
          where: { tenantId: A, isPrimary: true },
        }),
      ).toBe(1);
      await expect(
        setPrimaryDepartment(A, depts.inativo, users.admin),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        setPrimaryDepartment(A, depts.outroB, users.admin),
      ).rejects.toMatchObject({ status: 404 });
      await setPrimaryDepartment(A, depts.geral, users.admin);
      // O principal não pode ser desativado nem excluído.
      const geral = await prisma.department.findUniqueOrThrow({
        where: { id: depts.geral },
      });
      await expect(
        updateDepartment(
          depts.geral,
          { name: geral.name, code: geral.code, isActive: false },
          users.admin,
          A,
        ),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        deleteDepartment(depts.geral, users.admin, A),
      ).rejects.toMatchObject({ status: 409 });
    });

    it("escritório novo nasce com o departamento principal Geral", async () => {
      const slug = `a51-novo-${suffix}`;
      const result = await provisionTenant(prisma, {
        slug,
        name: "Escritório novo",
        modules: [],
        owner: { name: "Titular", email: `titular-${suffix}@exemplo.com` },
      } as never);
      expect(result.status).toBe("PROVISIONED");
      const tenantId = (result as { tenantId: string }).tenantId;
      const primary = await prisma.department.findMany({
        where: { tenantId, isPrimary: true },
      });
      expect(primary).toHaveLength(1);
      expect(primary[0].name).toBe("Geral");
      // Banco descartável: o escritório provisionado (slug único) fica.
    });

    it("cadastro: sugere o departamento do usuário, senão o principal; recusa destino inválido", async () => {
      const p1 = await createProcess(
        { clientId: clientA, area: "civil", status: "pre_protocolo" } as never,
        A,
        users.civel1,
      );
      expect(p1).toMatchObject({
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      const p2 = await createProcess(
        { clientId: clientA, area: "civil", status: "pre_protocolo" } as never,
        A,
        users.semAcesso,
      );
      expect(p2.departmentId).toBe(depts.geral);
      for (const bad of [depts.outroB, depts.inativo]) {
        await expect(
          createProcess(
            {
              clientId: clientA,
              area: "civil",
              status: "pre_protocolo",
              departmentId: bad,
            } as never,
            A,
            users.civel1,
          ),
        ).rejects.toMatchObject({ status: 400 });
      }
      const c = await createClient(
        {
          type: "PF",
          name: "Outro cliente",
          departmentId: depts.trab,
        } as never,
        A,
        users.civel1,
      );
      expect(c).toMatchObject({
        departmentId: depts.trab,
        departmentSource: "MANUAL",
      });
    });

    it("responsáveis elegíveis: só ativos do escritório com acesso ao recurso", async () => {
      const eligible = (await listEligibleResponsibles(A, "processes")).map(
        (r) => r.id,
      );
      expect(eligible).toEqual(
        expect.arrayContaining([users.admin, users.civel1, users.trab1]),
      );
      expect(eligible).not.toContain(users.semAcesso);
      expect(eligible).not.toContain(users.adminB);
    });

    it("escopo DEPARTMENT: entra pelo departamento responsável; SUBORDINATES pela hierarquia", async () => {
      const civil = await process(A, {
        clientId: clientA,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      const trab = await process(A, {
        clientId: clientA,
        departmentId: depts.trab,
        departmentSource: "MANUAL",
      });
      const doCivel2 = await process(A, {
        clientId: clientA,
        responsibleLawyerId: users.civel2,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      const civel1Sees = await visibleProcessIds("civel1", "DEPARTMENT");
      expect(civel1Sees).toEqual(
        expect.arrayContaining([civil.id, doCivel2.id]),
      );
      expect(civel1Sees).not.toContain(trab.id);
      // SELF continua só o próprio.
      const selfSees = await visibleProcessIds("civel2", "SELF");
      expect(selfSees).toEqual([doCivel2.id]);
      // O gestor vê o do subordinado (civel2), não o do departamento cível.
      const team = await visibleProcessIds("gestor", "SUBORDINATES");
      expect(team).toContain(doCivel2.id);
      expect(team).not.toContain(civil.id);
      // Ponto único igual ao filtro.
      const ctx = await scopeContextFor(users.civel1, "DEPARTMENT", A);
      expect(isRecordInScope("DEPARTMENT", civil, ctx)).toBe(true);
      expect(isRecordInScope("DEPARTMENT", trab, ctx)).toBe(false);
    });

    it("revogação: sair do departamento tira o acesso; filtro da tela não amplia o escopo", async () => {
      const civil = await process(A, {
        clientId: clientA,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      expect(await visibleProcessIds("trab1", "DEPARTMENT")).not.toContain(
        civil.id,
      );
      // Filtro pelo departamento cível, por quem é do trabalhista: nada.
      const ctx = await scopeContextFor(users.trab1, "DEPARTMENT", A);
      const list = await listProcesses(
        { departmentId: depts.civel },
        A,
        processScopeWhere("DEPARTMENT", ctx),
      );
      expect(list.processes.map((p) => p.id)).not.toContain(civil.id);
      // PR 1B: mexer só no cadastro global não muda nada no escritório.
      await prisma.user.update({
        where: { id: users.trab1 },
        data: { primaryDepartmentId: depts.civel },
      });
      expect(await visibleProcessIds("trab1", "DEPARTMENT")).not.toContain(
        civil.id,
      );
      await prisma.user.update({
        where: { id: users.trab1 },
        data: { primaryDepartmentId: depts.trab },
      });
      // civel1 muda para o trabalhista NO VÍNCULO: perde o cível na hora.
      const moveTo = (departmentId: number) =>
        prisma.tenantMembership.update({
          where: { tenantId_userId: { tenantId: A, userId: users.civel1 } },
          data: { primaryDepartmentId: departmentId },
        });
      await moveTo(depts.trab);
      expect(await visibleProcessIds("civel1", "DEPARTMENT")).not.toContain(
        civil.id,
      );
      await moveTo(depts.civel);
    });

    it("transferência: individual e em lote, com auditoria; fora do escopo é tudo ou nada", async () => {
      const mine = await process(A, {
        clientId: clientA,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      const alsoMine = await process(A, {
        clientId: clientA,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      const foreign = await process(A, {
        clientId: clientA,
        departmentId: depts.trab,
        departmentSource: "MANUAL",
      });
      const actor = {
        id: users.civel1,
        scope: "DEPARTMENT" as const,
        scopeCtx: await scopeContextFor(users.civel1, "DEPARTMENT", A),
      };
      await expect(
        transferResponsibility({
          resource: "processes",
          tenantId: A,
          ids: [mine.id, foreign.id],
          departmentId: depts.trab,
          actor,
        }),
      ).rejects.toMatchObject({ status: 403 });
      expect(
        (await prisma.process.findUniqueOrThrow({ where: { id: mine.id } }))
          .departmentId,
      ).toBe(depts.civel);

      const result = await transferResponsibility({
        resource: "processes",
        tenantId: A,
        ids: [mine.id, alsoMine.id],
        departmentId: depts.trab,
        responsibleLawyerId: users.trab1,
        actor,
      });
      expect(result.changed).toBe(2);
      const audits = await prisma.auditLog.findMany({
        where: {
          tenantId: A,
          action: "PROCESS_TRANSFERRED",
          entityId: { in: [String(mine.id), String(alsoMine.id)] },
        },
      });
      expect(audits).toHaveLength(2);
      expect(audits[0].changes).toMatchObject({
        before: { departmentId: depts.civel },
        after: { departmentId: depts.trab, responsibleLawyerId: users.trab1 },
        batch: true,
      });
      // Destino de outro escritório e responsável sem acesso: recusados.
      const admin = {
        id: users.admin,
        scope: "ALL" as const,
        scopeCtx: { userId: users.admin, departmentPeerIds: [] },
      };
      await expect(
        transferResponsibility({
          resource: "processes",
          tenantId: A,
          ids: [mine.id],
          departmentId: depts.outroB,
          actor: admin,
        }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        transferResponsibility({
          resource: "processes",
          tenantId: A,
          ids: [mine.id],
          responsibleLawyerId: users.semAcesso,
          actor: admin,
        }),
      ).rejects.toMatchObject({ status: 400 });
      // Registro de outro escritório: 404.
      const other = await prisma.client.create({
        data: { tenantId: B, type: "PF", name: "Cliente B" },
      });
      await expect(
        transferResponsibility({
          resource: "clients",
          tenantId: A,
          ids: [other.id],
          departmentId: depts.trab,
          actor: admin,
        }),
      ).rejects.toMatchObject({ status: 404 });
    });

    it("cliente e processo em departamentos diferentes: transferir o cliente não move os processos", async () => {
      const client = await prisma.client.create({
        data: {
          tenantId: A,
          type: "PF",
          name: "Cliente com processo",
          departmentId: depts.civel,
          departmentSource: "MANUAL",
        },
      });
      const proc = await process(A, {
        clientId: client.id,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      await transferResponsibility({
        resource: "clients",
        tenantId: A,
        ids: [client.id],
        departmentId: depts.trab,
        actor: {
          id: users.admin,
          scope: "ALL",
          scopeCtx: { userId: users.admin, departmentPeerIds: [] },
        },
      });
      expect(
        (await prisma.process.findUniqueOrThrow({ where: { id: proc.id } }))
          .departmentId,
      ).toBe(depts.civel);
      // Lista de clientes: filtro de departamento + escopo por AND (a busca
      // por texto não apaga o escopo).
      const ctx = await scopeContextFor(users.civel1, "DEPARTMENT", A);
      const list = await listClients(
        { q: "Cliente com processo" },
        A,
        clientScopeWhere("DEPARTMENT", ctx),
      );
      expect(list.clients.map((c) => c.id)).not.toContain(client.id);
    });

    it("excluir departamento com vínculos exige realocação; realocar move e audita", async () => {
      const temp = await prisma.department.create({
        data: { tenantId: A, name: `temp-${suffix}`, code: `TEMP-${suffix}` },
      });
      const proc = await process(A, {
        clientId: clientA,
        departmentId: temp.id,
        departmentSource: "MANUAL",
      });
      await expect(
        deleteDepartment(temp.id, users.admin, A),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        deleteDepartment(temp.id, users.admin, A, depts.outroB),
      ).rejects.toMatchObject({ status: 400 });
      await deleteDepartment(temp.id, users.admin, A, depts.civel);
      expect(
        (await prisma.process.findUniqueOrThrow({ where: { id: proc.id } }))
          .departmentId,
      ).toBe(depts.civel);
      expect(
        await prisma.auditLog.count({
          where: { tenantId: A, action: "DEPARTMENT_REALLOCATED" },
        }),
      ).toBe(1);
    });

    it("backfill: responsável → departamento dele; sem vínculo → principal sem ampliar visibilidade; idempotente", async () => {
      const legacyWithResp = await process(A, {
        clientId: clientA,
        responsibleLawyerId: users.trab1,
      });
      const legacyOrphan = await process(A, { clientId: clientA });
      // Responsável cujo departamento é de OUTRO escritório: não vale.
      const legacyForeign = await process(A, {
        clientId: clientA,
        responsibleLawyerId: users.adminB,
      });
      const kept = await process(A, {
        clientId: clientA,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      const before = await visibleProcessIds("civel1", "DEPARTMENT");
      // Quem é do departamento PRINCIPAL é quem ganharia acesso indevido.
      await user("geral1", A, { roleId: roles[0], dept: depts.geral });
      const beforeGeral = await visibleProcessIds("geral1", "DEPARTMENT");

      const first = await backfillTenantResponsibility(prisma, A);
      expect(first.primaryDepartmentId).toBe(depts.geral);
      const rows = await prisma.process.findMany({
        where: {
          id: {
            in: [legacyWithResp.id, legacyOrphan.id, legacyForeign.id, kept.id],
          },
        },
        orderBy: { id: "asc" },
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      expect(byId.get(legacyWithResp.id)).toMatchObject({
        departmentId: depts.trab,
        departmentSource: "RESPONSAVEL",
      });
      expect(byId.get(legacyOrphan.id)).toMatchObject({
        departmentId: depts.geral,
        departmentSource: "PRINCIPAL",
      });
      expect(byId.get(legacyForeign.id)).toMatchObject({
        departmentId: depts.geral,
        departmentSource: "PRINCIPAL",
      });
      expect(byId.get(kept.id)).toMatchObject({
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      // Ninguém passou a ver o que não via (PRINCIPAL não abre o escopo).
      expect(await visibleProcessIds("civel1", "DEPARTMENT")).toEqual(before);
      const afterGeral = await visibleProcessIds("geral1", "DEPARTMENT");
      expect(afterGeral).toEqual(beforeGeral);
      expect(afterGeral).not.toContain(legacyOrphan.id);
      // Responsável preservado.
      expect(byId.get(legacyWithResp.id)?.responsibleLawyerId).toBe(
        users.trab1,
      );

      const second = await backfillTenantResponsibility(prisma, A);
      expect(second.processes).toEqual({ responsavel: 0, principal: 0 });
      expect(second.clients).toEqual({ responsavel: 0, principal: 0 });
      const report = await validateTenantResponsibility(prisma, A);
      expect(report).toMatchObject({
        primaryDepartments: 1,
        processesWithoutDepartment: 0,
        clientsWithoutDepartment: 0,
        crossTenantLinks: 0,
        ok: true,
      });
      // O backfill do escritório A não toca o B.
      expect(
        await prisma.department.count({
          where: { tenantId: B, isPrimary: true },
        }),
      ).toBe(0);
    });

    it("exportação: só o que a pessoa vê, inclusive quando a tela manda ids", async () => {
      const civil = await process(A, {
        clientId: clientA,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      const trab = await process(A, {
        clientId: clientA,
        departmentId: depts.trab,
        departmentSource: "MANUAL",
      });
      const ctx = await scopeContextFor(users.civel1, "DEPARTMENT", A);
      const where = processScopeWhere("DEPARTMENT", ctx);
      const all = await findProcessIdsForExport({}, A, where);
      expect(all).toContain(civil.id);
      expect(all).not.toContain(trab.id);
      const picked = await findProcessIdsForExport(
        { ids: [civil.id, trab.id] },
        A,
        where,
      );
      expect(picked).toEqual([civil.id]);
    });

    it("A5: aviso de publicação segue o escopo de departamento do processo", async () => {
      const civil = await process(A, {
        clientId: clientA,
        departmentId: depts.civel,
        departmentSource: "MANUAL",
      });
      const pub = await prisma.courtPublication.create({
        data: {
          tenantId: A,
          provider: "SIJ",
          externalId: `a51-${suffix}`,
          processId: civil.id,
          status: "VINCULADA",
          availableAt: new Date(),
          text: "Comunicação sintética.",
          textHash: `h-${suffix}`,
          payload: {},
          category: "INTIMACAO",
        },
      });
      for (const key of ["civel1", "trab1"]) {
        await prisma.legalNotification.create({
          data: {
            tenantId: A,
            userId: users[key],
            category: "PUBLICACOES",
            type: "PUBLICACAO_NOVA",
            sourceKey: `publication:${pub.id}`,
            title: "Nova publicação",
            body: "x",
            processId: civil.id,
            publicationId: pub.id,
          },
        });
      }
      const viewer = (key: string) => ({
        tenantId: A,
        userId: users[key],
        role: "LAWYER",
        modules: null,
      });
      expect(await listLegalNotifications(viewer("civel1"))).toHaveLength(1);
      expect(await listLegalNotifications(viewer("trab1"))).toHaveLength(0);
      await prisma.courtPublication.delete({ where: { id: pub.id } });
    });
  },
);
