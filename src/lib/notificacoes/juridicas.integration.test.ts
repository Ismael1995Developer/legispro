/**
 * Etapa 3C (A5) — notificações jurídicas contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 * Cobre: deduplicação e concorrência, isolamento entre escritórios e pessoas,
 * preferências, permissão revogada, sigilo, retroativo e comunicação antiga
 * sem aviso, integração com a A4 (ignorar/restaurar), leitura persistente,
 * monitoramento ativado e falha, e falha do aviso sem derrubar a ingestão.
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
import { addDaysToDateKey, saoPauloDateKey } from "@/lib/datas";
import { processPage, type SyncCounters } from "@/lib/publicacoes/sync";
import { normalizeOab } from "@/lib/sij/oab";
import {
  discoverForTenant,
  ignoreDiscovery,
  refreshDiscoveriesDetailed,
  restoreDiscovery,
} from "@/lib/processos/discovery";
import { applyPlatformOabAction } from "@/lib/sij/monitored-oab";
import { closeActivation } from "@/lib/sij/activation";
import {
  countUnreadLegal,
  getLegalPreferences,
  listLegalNotifications,
  markAllLegalRead,
  notifyDiscoveredProcesses,
  notifyMonitoringFailure,
  notifyNewPublication,
  setLegalPreference,
  updateLegalNotification,
  type LegalViewer,
} from "./juridicas";

// CNJs sintéticos com dígito verificador correto.
const CNJ_P = "00012340320268260100"; // cadastrado (responsável: advogado)
const CNJ_Q = "10001233820255040011"; // não cadastrado (A4)
const CNJ_S = "50001232720254047100"; // não cadastrado, sigiloso
const CNJ_R = "07108026720248130024"; // só pela varredura da lista
const OAB = { uf: "RS", num: "137760" };

const emptyCounters = (): SyncCounters => ({
  fetched: 0,
  created: 0,
  updated: 0,
  skipped: 0,
  linked: 0,
  suggested: 0,
  applied: 0,
});

describe.skipIf(!isLocalDb)(
  "Etapa 3C — notificações jurídicas (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `e3c-a-${suffix}`;
    const B = `e3c-b-${suffix}`;
    const today = saoPauloDateKey(new Date());
    const tenantOabs = new Set([normalizeOab(OAB.uf, OAB.num)!]);
    const users: Record<string, number> = {};
    let processP = 0;
    let roleSelf = 0;
    let roleAll = 0;
    let permView = 0;

    const viewer = (key: string, tenantId = A): LegalViewer => ({
      tenantId,
      userId: users[key],
      role: key.startsWith("admin") ? "ADMIN" : "LAWYER",
      modules: null,
    });

    const item = (
      processNumber: string,
      day: string,
      over: Record<string, unknown> = {},
    ) => ({
      id: randomUUID(),
      numeroProcesso: processNumber,
      dataDisponibilizacao: day,
      meio: "D",
      nomeClasse: "PROCEDIMENTO COMUM CÍVEL",
      nomeOrgao: "1ª Vara Sintética",
      siglaTribunal: "TJSP",
      texto: "Fica V. Sa. intimado para tomar ciência do despacho sintético.",
      tipoComunicacao: "Intimação",
      tipoDocumento: "Notificação",
      link: null,
      visualizado: false,
      advogados: [
        {
          nome: "Adv",
          inscricoesOab: {
            principal: { ufOab: OAB.uf, numeroOab: OAB.num },
            suplementares: [],
          },
        },
      ],
      ...over,
    });

    const ingest = (tenantId: string, items: unknown[], historical = false) => {
      const counters = emptyCounters();
      return processPage(
        items,
        counters,
        [],
        prisma,
        tenantId,
        tenantOabs,
        undefined,
        { historical },
      ).then(() => counters);
    };

    // O CNJ não vai mais no texto do aviso: acha pelo processo identificado.
    const discoveryIdOf = async (processNumber: string) =>
      (
        await prisma.processDiscovery.findFirst({
          where: { tenantId: A, processNumber },
          select: { id: true },
        })
      )?.id ?? -1;
    const rows = (where: Record<string, unknown> = {}) =>
      prisma.legalNotification.findMany({
        where: { tenantId: A, ...where },
        orderBy: { createdAt: "asc" },
      });

    // PR 1B: papel e cargo valem pelo vínculo do escritório.
    const rbac: Record<string, { legacyRole: string; roleId: number | null }> =
      {};
    const membership = (tenantId: string, key: string) => ({
      tenantId,
      userId: users[key],
      active: true,
      rbacStatus: "ACTIVE",
      ...rbac[key],
    });

    async function user(key: string, role: string, roleId?: number) {
      rbac[key] = { legacyRole: role, roleId: roleId ?? null };
      users[key] = (
        await prisma.user.create({
          data: {
            name: key,
            email: `${key}-${suffix}@exemplo.com`,
            passwordHash: "x",
            role,
            status: "ACTIVE",
            active: true,
            roleId: roleId ?? null,
          },
        })
      ).id;
    }

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: { id, slug: id, name: `Escritório ${id}` },
        });
      }
      permView = (
        await prisma.permission.upsert({
          where: { resource_action: { resource: "processes", action: "VIEW" } },
          create: { resource: "processes", action: "VIEW" },
          update: {},
        })
      ).id;
      roleSelf = (
        await prisma.role.create({
          data: {
            tenantId: A,
            name: `Advogado ${suffix}`,
            permissions: { create: { permissionId: permView, scope: "SELF" } },
          },
        })
      ).id;
      roleAll = (
        await prisma.role.create({
          data: {
            tenantId: A,
            name: `Coordenação ${suffix}`,
            permissions: { create: { permissionId: permView, scope: "ALL" } },
          },
        })
      ).id;
      await user("adminA", "ADMIN");
      await user("lawyerA", "LAWYER", roleSelf);
      await user("coordA", "LAWYER", roleAll);
      await user("assistA", "AUTHOR");
      await user("adminB", "ADMIN");
      for (const key of ["adminA", "lawyerA", "coordA", "assistA"]) {
        await prisma.tenantMembership.create({ data: membership(A, key) });
      }
      await prisma.tenantMembership.create({ data: membership(B, "adminB") });
      const client = await prisma.client.create({
        data: { type: "PF", name: "Cliente sintético", tenantId: A },
      });
      processP = (
        await prisma.process.create({
          data: {
            clientId: client.id,
            tenantId: A,
            area: "civil",
            processNumber: CNJ_P,
            responsibleLawyerId: users.lawyerA,
          },
        })
      ).id;
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.legalNotification.deleteMany({ where: { tenantId: id } });
        await prisma.legalNotificationPreference.deleteMany({
          where: { tenantId: id },
        });
        await prisma.sijActivationRequest.deleteMany({
          where: { tenantId: id },
        });
        await prisma.monitoredOab.deleteMany({ where: { tenantId: id } });
        await prisma.processDiscovery.deleteMany({ where: { tenantId: id } });
        await prisma.publicationSuggestion.deleteMany({
          where: { tenantId: id },
        });
        await prisma.processValue.deleteMany({ where: { tenantId: id } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: id } });
        await prisma.entityReminder.deleteMany({ where: { tenantId: id } });
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
      }
      await prisma.userPermissionOverride.deleteMany({
        where: { userId: { in: Object.values(users) } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: Object.values(users) } },
      });
      await prisma.role.deleteMany({
        where: { id: { in: [roleSelf, roleAll] } },
      });
      for (const id of [A, B]) {
        // A5.1B: a ingestão garante o departamento principal (fallback da
        // OAB), com auditoria da criação.
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.department.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.$disconnect();
    });

    it("publicação nova avisa só o responsável, sem texto e sem lembrete; reprocessar não duplica", async () => {
      const it1 = item(CNJ_P, today);
      await ingest(A, [it1]);
      await ingest(A, [it1]);
      const list = await rows({ type: "PUBLICACAO_NOVA" });
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({
        userId: users.lawyerA,
        category: "PUBLICACOES",
        processId: processP,
        sensitive: false,
      });
      expect(list[0].body).not.toMatch(/intimado|Vara/);
      expect(
        await prisma.entityReminder.count({ where: { tenantId: A } }),
      ).toBe(0);
      expect(supplier.calls).toBe(0);
    });

    it("comunicações diferentes com o mesmo texto são avisos diferentes", async () => {
      const before = (await rows({ type: "PUBLICACAO_NOVA" })).length;
      await ingest(A, [item(CNJ_P, today), item(CNJ_P, today)]);
      expect(await rows({ type: "PUBLICACAO_NOVA" })).toHaveLength(before + 2);
    });

    it("concorrência: avisos simultâneos da mesma origem geram uma linha", async () => {
      const pub = await prisma.courtPublication.findFirstOrThrow({
        where: { tenantId: A, processId: processP },
        orderBy: { id: "desc" },
      });
      await prisma.legalNotification.deleteMany({
        where: { tenantId: A, publicationId: pub.id },
      });
      const results = await Promise.all(
        Array.from({ length: 6 }, () =>
          notifyNewPublication({ ...pub, category: pub.category }),
        ),
      );
      expect(results.reduce((a, b) => a + b, 0)).toBe(1);
      expect(await rows({ publicationId: pub.id })).toHaveLength(1);

      // A mesma comunicação gravada por 5 ingestões paralelas: um aviso.
      const shared = item(CNJ_P, today);
      const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        await Promise.all(Array.from({ length: 5 }, () => ingest(A, [shared])));
      } finally {
        quiet.mockRestore();
      }
      const created = await prisma.courtPublication.findFirstOrThrow({
        where: { tenantId: A, externalId: shared.id },
      });
      expect(await rows({ publicationId: created.id })).toHaveLength(1);
    });

    it("retroativo e comunicação antiga não avisam (nem publicação, nem processo identificado)", async () => {
      const before = (await rows()).length;
      await ingest(A, [item(CNJ_P, today)], true);
      await ingest(A, [item(CNJ_P, addDaysToDateKey(today, -30))]);
      await ingest(A, [item(CNJ_Q, addDaysToDateKey(today, -30))]);
      expect(await rows()).toHaveLength(before);
      // A sugestão antiga existe (A4), só não avisou.
      expect(
        await prisma.processDiscovery.count({
          where: { tenantId: A, processNumber: CNJ_Q },
        }),
      ).toBe(1);
      await prisma.processDiscovery.deleteMany({
        where: { tenantId: A, processNumber: CNJ_Q },
      });
      await prisma.courtPublication.deleteMany({
        where: { tenantId: A, processNumber: CNJ_Q },
      });
    });

    it("A4 ao vivo: processo identificado avisa quem vê todos os processos; ignorar e restaurar não avisam de novo", async () => {
      await ingest(A, [item(CNJ_Q, today)]);
      const list = await rows({ type: "PROCESSO_IDENTIFICADO" });
      expect(list.map((r) => r.userId).sort()).toEqual(
        [users.adminA, users.coordA].sort(),
      );
      // O CNJ sai do texto: a tela o mostra pela identificação (copiável).
      expect(list[0].body).not.toContain("1000123-38");
      expect(
        await prisma.legalNotification.count({ where: { tenantId: B } }),
      ).toBe(0);

      const d = await prisma.processDiscovery.findUniqueOrThrow({
        where: {
          tenantId_processNumber: { tenantId: A, processNumber: CNJ_Q },
        },
      });
      await ignoreDiscovery(d.id, A, users.adminA);
      await ingest(A, [item(CNJ_Q, today)]);
      await restoreDiscovery(d.id, A, users.adminA);
      await ingest(A, [item(CNJ_Q, today)]);
      expect(await rows({ type: "PROCESSO_IDENTIFICADO" })).toHaveLength(2);
    });

    it("A4: concorrência na descoberta avisa uma vez; a varredura da lista (backfill) não avisa", async () => {
      await prisma.courtPublication.create({
        data: {
          tenantId: A,
          provider: "SIJ",
          externalId: `bf-${suffix}`,
          processNumber: CNJ_R,
          status: "NOVA",
          availableAt: new Date(`${today}T15:00:00.000Z`),
          text: "Comunicação sintética.",
          textHash: `h-${suffix}`,
          payload: { sintetico: true },
          category: "INTIMACAO",
        },
      });
      await discoverForTenant(A);
      expect(
        await rows({
          type: "PROCESSO_IDENTIFICADO",
          discoveryId: await discoveryIdOf(CNJ_R),
        }),
      ).toHaveLength(0);

      await prisma.processDiscovery.deleteMany({
        where: { tenantId: A, processNumber: CNJ_R },
      });
      const runs = await Promise.all(
        Array.from({ length: 5 }, () =>
          refreshDiscoveriesDetailed(A, [CNJ_R]).then(({ created }) =>
            notifyDiscoveredProcesses(A, created),
          ),
        ),
      );
      expect(runs.reduce((a, b) => a + b, 0)).toBe(2); // admin + coordenação
      expect(
        await rows({
          type: "PROCESSO_IDENTIFICADO",
          discoveryId: await discoveryIdOf(CNJ_R),
        }),
      ).toHaveLength(2);
    });

    it("sigilo: comunicação sigilosa não expõe tribunal, órgão, classe nem texto", async () => {
      await ingest(A, [
        item(CNJ_S, today, {
          texto: "Processo sigiloso. Trecho reservado sintético.",
          siglaTribunal: "TRF4",
          nomeOrgao: "Vara reservada",
          nomeClasse: "Classe reservada",
        }),
      ]);
      const pub = await prisma.courtPublication.findFirstOrThrow({
        where: { tenantId: A, processNumber: CNJ_S },
      });
      expect(pub.category).toBe("SIGILOSO");
      const sig = await rows({ discoveryId: await discoveryIdOf(CNJ_S) });
      expect(sig.length).toBe(2); // admin + coordenação
      for (const r of sig) {
        expect(r.sensitive).toBe(true);
        expect(r.body).not.toMatch(/reservad|sigiloso\.|TRF4|Vara/i);
      }

      // Publicação sigilosa de processo cadastrado: só o aviso.
      const n = await notifyNewPublication({
        id: pub.id,
        tenantId: A,
        processId: processP,
        availableAt: pub.availableAt,
        category: "SIGILOSO",
      });
      expect(n).toBe(1);
      const [secret] = await rows({
        type: "PUBLICACAO_NOVA",
        publicationId: pub.id,
      });
      expect(secret.sensitive).toBe(true);
      expect(secret.title).toContain("sigilosa");
    });

    it("preferência individual: desligar impede os próximos avisos só daquela pessoa", async () => {
      await setLegalPreference(viewer("lawyerA"), "PUBLICACOES", false);
      const prefs = await getLegalPreferences(viewer("lawyerA"));
      expect(prefs.find((p) => p.category === "PUBLICACOES")?.enabled).toBe(
        false,
      );
      const before = (await rows({ type: "PUBLICACAO_NOVA" })).length;
      await ingest(A, [item(CNJ_P, today)]);
      expect(await rows({ type: "PUBLICACAO_NOVA" })).toHaveLength(before);
      // A preferência de A não muda nada para outra pessoa.
      expect(
        (await getLegalPreferences(viewer("coordA"))).every((p) => p.enabled),
      ).toBe(true);
      await setLegalPreference(viewer("lawyerA"), "PUBLICACOES", true);
      await ingest(A, [item(CNJ_P, today)]);
      expect(await rows({ type: "PUBLICACAO_NOVA" })).toHaveLength(before + 1);
    });

    it("identidade: cliente vinculado e CNJ vêm da leitura; processo identificado é 'sem cliente'", async () => {
      const lawyer = await listLegalNotifications(viewer("lawyerA"));
      const pub = lawyer.find((n) => n.category === "PUBLICACOES");
      // O papel do teste só tem processes:VIEW (sem clients:VIEW): o cliente
      // existe, mas o nome NÃO sai do servidor.
      expect(pub?.identity).toEqual({
        clientName: null,
        clientAccess: "restricted",
        processNumber: CNJ_P,
      });
      expect(JSON.stringify(pub)).not.toContain("Cliente sintético");
      expect(pub?.title).not.toContain("0001234");

      const admin = await listLegalNotifications(viewer("adminA"));
      const found = admin.find((n) => n.category === "PROCESSOS");
      expect(found?.identity?.clientName).toBeNull();
      expect(found?.identity?.clientAccess).toBe("unlinked");
      expect(found?.identity?.processNumber).toBeTruthy();
      // Outro escritório nunca recebe identidade de A.
      expect(await listLegalNotifications(viewer("adminB", B))).toHaveLength(0);
    });

    it("isolamento: cada pessoa vê só os próprios avisos, no próprio escritório", async () => {
      const lawyer = await listLegalNotifications(viewer("lawyerA"));
      expect(lawyer.length).toBeGreaterThan(0);
      expect(lawyer.every((n) => n.category === "PUBLICACOES")).toBe(true);
      expect(await listLegalNotifications(viewer("assistA"))).toHaveLength(0);
      // Administrador do escritório B não vê nem marca avisos de A.
      expect(await listLegalNotifications(viewer("adminB", B))).toHaveLength(0);
      expect(
        await updateLegalNotification(viewer("adminB", B), lawyer[0].id, "ler"),
      ).toBe(false);
      // Outra pessoa do MESMO escritório também não.
      expect(
        await updateLegalNotification(viewer("coordA"), lawyer[0].id, "ler"),
      ).toBe(false);
      // A pessoa certa, mas com o escritório B ativo: nada.
      expect(
        await listLegalNotifications({ ...viewer("lawyerA"), tenantId: B }),
      ).toHaveLength(0);
    });

    it("revogação: perder a permissão ou o processo esconde o que já foi notificado", async () => {
      const v = viewer("lawyerA");
      const visible = (await listLegalNotifications(v)).length;
      expect(visible).toBeGreaterThan(0);

      // PR 1B: override sem vínculo (cadastro global legado) não vale.
      const legacy = await prisma.userPermissionOverride.create({
        data: { userId: users.lawyerA, permissionId: permView, effect: "DENY" },
      });
      expect(await listLegalNotifications(v)).toHaveLength(visible);
      await prisma.userPermissionOverride.delete({ where: { id: legacy.id } });

      // O override do vínculo deste escritório revoga na hora.
      const { id: membershipId } =
        await prisma.tenantMembership.findUniqueOrThrow({
          where: { tenantId_userId: { tenantId: A, userId: users.lawyerA } },
          select: { id: true },
        });
      const deny = await prisma.userPermissionOverride.create({
        data: {
          userId: users.lawyerA,
          membershipId,
          permissionId: permView,
          effect: "DENY",
        },
      });
      expect(await listLegalNotifications(v)).toHaveLength(0);
      expect(await countUnreadLegal(v)).toBe(0);
      await prisma.userPermissionOverride.delete({ where: { id: deny.id } });
      expect(await listLegalNotifications(v)).toHaveLength(visible);

      // Processo passou para outra pessoa: escopo SELF não alcança mais.
      await prisma.process.update({
        where: { id: processP },
        data: { responsibleLawyerId: users.coordA },
      });
      expect(await listLegalNotifications(v)).toHaveLength(0);
      await prisma.process.update({
        where: { id: processP },
        data: { responsibleLawyerId: users.lawyerA },
      });

      // Processo identificado: só quem vê todos os processos.
      const coord = viewer("coordA");
      expect(
        (await listLegalNotifications(coord, { category: "PROCESSOS" })).length,
      ).toBeGreaterThan(0);
      await prisma.rolePermission.updateMany({
        where: { roleId: roleAll },
        data: { scope: "SELF" },
      });
      expect(
        await listLegalNotifications(coord, { category: "PROCESSOS" }),
      ).toHaveLength(0);
      await prisma.rolePermission.updateMany({
        where: { roleId: roleAll },
        data: { scope: "ALL" },
      });
    });

    it("leitura persistente: marcar como lida, marcar todas e arquivar", async () => {
      const v = viewer("adminA");
      const unread = await countUnreadLegal(v);
      expect(unread).toBeGreaterThan(1);
      const [first] = await listLegalNotifications(v);
      expect(await updateLegalNotification(v, first.id, "ler")).toBe(true);
      expect(await countUnreadLegal(v)).toBe(unread - 1);
      const again = (await listLegalNotifications(v)).find(
        (n) => n.id === first.id,
      );
      expect(again?.readAt).not.toBeNull();

      expect(await updateLegalNotification(v, first.id, "arquivar")).toBe(true);
      expect(
        (await listLegalNotifications(v)).some((n) => n.id === first.id),
      ).toBe(false);
      expect(
        (await listLegalNotifications(v, { archived: true })).some(
          (n) => n.id === first.id,
        ),
      ).toBe(true);

      await markAllLegalRead(v);
      expect(await countUnreadLegal(v)).toBe(0);
      // Outra pessoa continua com os próprios avisos não lidos.
      expect(await countUnreadLegal(viewer("coordA"))).toBeGreaterThan(0);
    });

    it("monitoramento ativado avisa os administradores uma vez; não administrador não vê", async () => {
      const oab = await prisma.monitoredOab.create({
        data: {
          tenantId: A,
          uf: "RS",
          number: "990001",
          source: "MANUAL",
          sijStatus: "REQUESTED",
        },
      });
      await applyPlatformOabAction(oab.id, {
        action: "activate",
        actor: "teste",
        confirmVendorActive: true,
      });
      await expect(
        applyPlatformOabAction(oab.id, {
          action: "activate",
          actor: "teste",
          confirmVendorActive: true,
        }),
      ).rejects.toMatchObject({ code: "ALREADY_ACTIVE" });
      const list = await rows({ type: "MONITORAMENTO_ATIVADO" });
      expect(list.map((r) => r.userId)).toEqual([users.adminA]);
      expect(list[0].body).toContain("RS 990001");
      expect(list[0].body).not.toMatch(/SIJ/);
      // Mesmo que um aviso de monitoramento chegasse a quem não é admin, a
      // leitura não o mostraria.
      await prisma.legalNotification.create({
        data: {
          tenantId: A,
          userId: users.coordA,
          category: "MONITORAMENTO",
          type: "MONITORAMENTO_ATIVADO",
          sourceKey: `manual:${suffix}`,
          title: "x",
          body: "x",
        },
      });
      expect(
        await listLegalNotifications(viewer("coordA"), {
          category: "MONITORAMENTO",
        }),
      ).toHaveLength(0);
    });

    it("falha operacional: ativação recusada avisa uma vez, sem criar prazo nem urgência", async () => {
      const oab = await prisma.monitoredOab.create({
        data: {
          tenantId: A,
          uf: "RS",
          number: "990002",
          source: "MANUAL",
          sijStatus: "REQUESTED",
        },
      });
      const request = await prisma.sijActivationRequest.create({
        data: {
          tenantId: A,
          monitoredOabId: oab.id,
          idempotencyKey: `e3c-${suffix}`,
          slaDueAt: new Date(Date.now() + 86_400_000),
        },
      });
      const deadlinesBefore = await prisma.deadline.count({
        where: { process: { tenantId: A } },
      });
      await closeActivation(request.id, {
        action: "failure",
        actor: "teste",
        code: "VENDOR_REJECTED",
      });
      await closeActivation(request.id, {
        action: "failure",
        actor: "teste",
        code: "VENDOR_REJECTED",
      });
      await notifyMonitoringFailure({
        tenantId: A,
        sourceKey: `activation-failed:${request.id}`,
        title: "repetido",
        body: "repetido",
      });
      const list = await rows({ type: "MONITORAMENTO_FALHA" });
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ userId: users.adminA });
      expect(list[0].body).not.toContain("VENDOR_REJECTED");
      const view = (
        await listLegalNotifications(viewer("adminA"), {
          category: "MONITORAMENTO",
        })
      ).find((n) => n.title.includes("ativar"));
      expect(view?.critical).toBe(false);
      expect(
        await prisma.deadline.count({ where: { process: { tenantId: A } } }),
      ).toBe(deadlinesBefore);
    });

    it("falha ao gravar o aviso não interrompe a ingestão jurídica", async () => {
      const spy = vi
        .spyOn(prisma.legalNotification, "createMany")
        .mockRejectedValue(new Error("falha simulada"));
      const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const it1 = item(CNJ_P, today);
        const counters = await ingest(A, [
          it1,
          item("40001232720264047100", today),
        ]);
        expect(counters.created).toBe(2);
        expect(
          await prisma.courtPublication.count({
            where: { tenantId: A, externalId: it1.id },
          }),
        ).toBe(1);
      } finally {
        spy.mockRestore();
        quiet.mockRestore();
      }
    });
  },
);
