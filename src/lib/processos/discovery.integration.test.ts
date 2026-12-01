/**
 * Etapa 3B (A4) — "Processos identificados" contra PostgreSQL REAL
 * (TEST_DATABASE_URL, banco descartável; sem a variável a suíte é pulada).
 * Cobre: descoberta, sigilo, isolamento, idempotência, lotes, concorrência,
 * gancho no `processPage` (sem fornecedor), ignorar/restaurar, vínculo a
 * processo existente, integração com o cadastro (A3) e nenhum prazo criado.
 */
import { randomUUID, createHash } from "node:crypto";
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
import {
  claimDiscoveryForProcess,
  discoverForTenant,
  ignoreDiscovery,
  listDiscoveries,
  refreshDiscoveries,
  restoreDiscovery,
} from "./discovery";
import {
  linkReceivedCommunications,
  lookupProcessByCnj,
  resolveFieldSources,
} from "./cnj-lookup";
import { createProcess } from "./process-repository";
import { processPage, type SyncCounters } from "@/lib/publicacoes/sync";
import { normalizeOab } from "@/lib/sij/oab";

// CNJs sintéticos com dígito verificador correto.
const CNJ_X = "10001233820255040011"; // TRT4
const CNJ_Y = "00012340320268260100"; // TJSP (já cadastrado)
const CNJ_Z = "07108026720248130024"; // TJMG (só comunicação já vinculada)
const CNJ_W = "50001232720254047100"; // TRF4
const CNJ_BAD = "10001233920255040011"; // dígito verificador errado

describe.skipIf(!isLocalDb)(
  "Etapa 3B — processos identificados (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `e3b-a-${suffix}`;
    const B = `e3b-b-${suffix}`;
    let userA = 0;
    let clientA = 0;
    let processY = 0;
    let seq = 0;

    async function publication(
      tenantId: string,
      data: {
        processNumber: string;
        day: string;
        tribunal?: string | null;
        orgao?: string | null;
        classe?: string | null;
        category?: string;
        processId?: number | null;
        text?: string;
      },
    ) {
      const text = data.text ?? "Fica a parte intimada do despacho.";
      return prisma.courtPublication.create({
        data: {
          tenantId,
          provider: "SIJ",
          externalId: `pub-${suffix}-${++seq}`,
          processNumber: data.processNumber,
          processId: data.processId ?? null,
          status: data.processId ? "VINCULADA" : "NOVA",
          availableAt: new Date(`${data.day}T15:00:00.000Z`),
          tribunal: data.tribunal ?? null,
          orgao: data.orgao ?? null,
          classe: data.classe ?? null,
          tipoComunicacao: "Intimação",
          text,
          textHash: createHash("sha256").update(text).digest("hex"),
          payload: { sintetico: true },
          category: data.category ?? "INTIMACAO",
        },
      });
    }

    const discovery = (tenantId: string, processNumber: string) =>
      prisma.processDiscovery.findUnique({
        where: { tenantId_processNumber: { tenantId, processNumber } },
      });

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: { id, slug: id, name: `Escritório ${id}` },
        });
      }
      userA = (
        await prisma.user.create({
          data: {
            name: "Advogada A",
            email: `e3b-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: "ADMIN",
            status: "ACTIVE",
            active: true,
            tenantMemberships: {
              create: { tenantId: A, role: "owner", active: true },
            },
          },
        })
      ).id;
      clientA = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente A", tenantId: A },
        })
      ).id;
      processY = (
        await prisma.process.create({
          data: {
            clientId: clientA,
            tenantId: A,
            area: "civil",
            processNumber: CNJ_Y,
          },
        })
      ).id;

      await publication(A, {
        processNumber: CNJ_X,
        day: "2026-11-03",
        tribunal: "trt4",
        orgao: "1ª Vara do Trabalho de Porto Alegre",
        classe: "AÇÃO TRABALHISTA - RITO ORDINÁRIO",
      });
      await publication(A, {
        processNumber: CNJ_X,
        day: "2026-11-10",
        tribunal: "TRT4",
        orgao: "Vara reservada",
        classe: "Classe reservada",
        category: "SIGILOSO",
        text: "Processo sigiloso. Trecho reservado sintético.",
      });
      await publication(A, { processNumber: CNJ_Y, day: "2026-11-04" });
      await publication(A, {
        processNumber: CNJ_Z,
        day: "2026-11-05",
        processId: processY,
      });
      await publication(A, { processNumber: CNJ_BAD, day: "2026-11-06" });
      // Escritório B tem o mesmo CNJ_X: nunca conta para A.
      await publication(B, {
        processNumber: CNJ_X,
        day: "2026-11-20",
        classe: "Classe do escritório B",
      });
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.processDiscovery.deleteMany({ where: { tenantId: id } });
        await prisma.publicationSuggestion.deleteMany({
          where: { tenantId: id },
        });
        await prisma.processValue.deleteMany({ where: { tenantId: id } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: id } });
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.deadline.deleteMany({
          where: { process: { tenantId: id } },
        });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
        // A5.1A: cadastros garantem o departamento principal do escritório
        // (com auditoria da criação).
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.department.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.auditLog.deleteMany({ where: { actorId: userA } });
      await prisma.user.deleteMany({ where: { id: userA } });
      await prisma.$disconnect();
    });

    it("identifica só CNJ válido, sem processo e com comunicação sem vínculo", async () => {
      const result = await discoverForTenant(A);
      expect(result.scanned).toBe(1);
      const rows = await prisma.processDiscovery.findMany({
        where: { tenantId: A },
      });
      expect(rows.map((r) => r.processNumber)).toEqual([CNJ_X]);
      expect(rows[0]).toMatchObject({
        status: "PENDENTE",
        source: "MONITORAMENTO",
        provider: "SIJ",
        communications: 2,
        hasSigilosa: true,
        // A comunicação sigilosa é a mais recente, mas não fornece dados.
        tribunal: "TRT4",
        classe: "AÇÃO TRABALHISTA - RITO ORDINÁRIO",
      });
      expect(rows[0].lastAvailableAt?.toISOString().slice(0, 10)).toBe(
        "2026-11-10",
      );
    });

    it("lista sem conteúdo sigiloso e sem dado de outro escritório", async () => {
      const listA = await listDiscoveries(A);
      expect(listA.counts).toEqual({ PENDENTE: 1, CADASTRADO: 0, IGNORADO: 0 });
      expect(JSON.stringify(listA)).not.toMatch(
        /Vara reservada|Classe reservada|Trecho reservado|escritório B/,
      );
      // B ainda não foi varrido: não vê nada de A.
      expect((await listDiscoveries(B)).items).toEqual([]);
      await discoverForTenant(B);
      const listB = await listDiscoveries(B);
      expect(listB.items).toHaveLength(1);
      expect(listB.items[0]).toMatchObject({
        processNumber: CNJ_X,
        communications: 1,
        classe: "Classe do escritório B",
        tribunal: "TRT4",
        tribunalFromNumber: true,
      });
    });

    it("repetir não duplica nem muda a data da última atualização", async () => {
      const before = await discovery(A, CNJ_X);
      await refreshDiscoveries(A, [CNJ_X, CNJ_X]);
      await discoverForTenant(A);
      const after = await discovery(A, CNJ_X);
      expect(after?.id).toBe(before?.id);
      expect(after?.lastSeenAt.getTime()).toBe(before?.lastSeenAt.getTime());
      expect(
        await prisma.processDiscovery.count({ where: { tenantId: A } }),
      ).toBe(1);
    });

    it("comunicação nova atualiza contagem e data, sem mudar a primeira identificação", async () => {
      const before = await discovery(A, CNJ_X);
      await publication(A, { processNumber: CNJ_X, day: "2026-11-15" });
      await refreshDiscoveries(A, [CNJ_X]);
      const after = await discovery(A, CNJ_X);
      expect(after?.communications).toBe(3);
      expect(after?.firstSeenAt.getTime()).toBe(before?.firstSeenAt.getTime());
      expect(after!.lastSeenAt.getTime()).toBeGreaterThan(
        before!.lastSeenAt.getTime(),
      );
    });

    it("execuções concorrentes geram uma linha por CNJ, sem erro", async () => {
      await publication(A, { processNumber: CNJ_W, day: "2026-11-07" });
      const results = await Promise.allSettled([
        refreshDiscoveries(A, [CNJ_W]),
        refreshDiscoveries(A, [CNJ_W, CNJ_X]),
        discoverForTenant(A),
        discoverForTenant(A),
        refreshDiscoveries(A, [CNJ_W]),
      ]);
      expect(results.filter((r) => r.status === "rejected")).toEqual([]);
      expect(
        await prisma.processDiscovery.count({
          where: { tenantId: A, processNumber: CNJ_W },
        }),
      ).toBe(1);
    });

    it("varredura em lotes limitados continua de onde parou", async () => {
      const T = `e3b-lote-${suffix}`;
      await prisma.tenant.create({ data: { id: T, slug: T, name: T } });
      try {
        for (const cnj of [CNJ_X, CNJ_Y, CNJ_Z]) {
          await publication(T, { processNumber: cnj, day: "2026-11-01" });
        }
        const runs = [];
        for (let i = 0; i < 4; i++)
          runs.push((await discoverForTenant(T, prisma, 1)).scanned);
        expect(runs).toEqual([1, 1, 1, 0]);
        expect(
          await prisma.processDiscovery.count({ where: { tenantId: T } }),
        ).toBe(3);
      } finally {
        await prisma.processDiscovery.deleteMany({ where: { tenantId: T } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: T } });
        // A5.1A: cadastros garantem o departamento principal do escritório
        // (com auditoria da criação).
        await prisma.auditLog.deleteMany({ where: { tenantId: T } });
        await prisma.department.deleteMany({ where: { tenantId: T } });
        await prisma.tenant.delete({ where: { id: T } });
      }
    });

    it("sincronização grava a comunicação e identifica o processo sem chamar fornecedor", async () => {
      const T = `e3b-sync-${suffix}`;
      await prisma.tenant.create({ data: { id: T, slug: T, name: T } });
      const oab = { uf: "RS", num: "137760" };
      try {
        const counters: SyncCounters = {
          fetched: 0,
          created: 0,
          updated: 0,
          skipped: 0,
          linked: 0,
          suggested: 0,
          applied: 0,
        };
        const item = {
          id: randomUUID(),
          numeroProcesso: CNJ_W,
          dataDisponibilizacao: "2026-11-06",
          meio: "D",
          nomeClasse: "PROCEDIMENTO COMUM CÍVEL",
          nomeOrgao: "1ª Vara Federal",
          siglaTribunal: "TRF4",
          texto: "Fica V. Sa. intimado para tomar ciência do despacho.",
          tipoComunicacao: "Intimação",
          tipoDocumento: "Notificação",
          link: null,
          visualizado: false,
          advogados: [
            {
              nome: "Adv",
              inscricoesOab: {
                principal: { ufOab: oab.uf, numeroOab: oab.num },
                suplementares: [],
              },
            },
          ],
        };
        await processPage(
          [item],
          counters,
          [],
          prisma,
          T,
          new Set([normalizeOab(oab.uf, oab.num)!]),
        );
        await processPage(
          [item],
          counters,
          [],
          prisma,
          T,
          new Set([normalizeOab(oab.uf, oab.num)!]),
        );
        const rows = await prisma.processDiscovery.findMany({
          where: { tenantId: T },
        });
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          processNumber: CNJ_W,
          communications: 1,
          tribunal: "TRF4",
          classe: "PROCEDIMENTO COMUM CÍVEL",
        });
        expect(supplier.calls).toBe(0);
      } finally {
        await prisma.processDiscovery.deleteMany({ where: { tenantId: T } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: T } });
        // A5.1A: cadastros garantem o departamento principal do escritório
        // (com auditoria da criação).
        await prisma.auditLog.deleteMany({ where: { tenantId: T } });
        await prisma.department.deleteMany({ where: { tenantId: T } });
        await prisma.tenant.delete({ where: { id: T } });
      }
    });

    it("ignorada não reaparece; restaurar devolve para pendente", async () => {
      const d = (await discovery(A, CNJ_W))!;
      await ignoreDiscovery(d.id, A, userA);
      await expect(ignoreDiscovery(d.id, A, userA)).rejects.toMatchObject({
        status: 409,
      });
      await publication(A, { processNumber: CNJ_W, day: "2026-11-21" });
      await refreshDiscoveries(A, [CNJ_W]);
      await discoverForTenant(A);
      expect(await discovery(A, CNJ_W)).toMatchObject({
        status: "IGNORADO",
        communications: 2,
        decidedById: userA,
      });
      expect(
        (await listDiscoveries(A)).items.map((i) => i.processNumber),
      ).not.toContain(CNJ_W);
      await restoreDiscovery(d.id, A, userA);
      expect((await discovery(A, CNJ_W))?.status).toBe("PENDENTE");
      expect(
        await prisma.auditLog.count({
          where: {
            tenantId: A,
            entityType: "ProcessDiscovery",
            entityId: String(d.id),
          },
        }),
      ).toBe(2);
    });

    it("outro escritório não decide a sugestão", async () => {
      const d = (await discovery(A, CNJ_W))!;
      await expect(ignoreDiscovery(d.id, B, userA)).rejects.toMatchObject({
        status: 404,
      });
      const foreign = await prisma.process.create({
        data: {
          clientId: (
            await prisma.client.create({
              data: { type: "PF", name: "B", tenantId: B },
            })
          ).id,
          tenantId: B,
          area: "civil",
        },
      });
      await expect(
        claimDiscoveryForProcess(d.id, A, foreign.id, userA),
      ).rejects.toMatchObject({ status: 404 });
      expect((await discovery(A, CNJ_W))?.status).toBe("PENDENTE");
    });

    it("vincular a processo existente liga as comunicações abertas e não cria prazo", async () => {
      const d = (await discovery(A, CNJ_W))!;
      const pre = await prisma.process.create({
        data: {
          clientId: clientA,
          tenantId: A,
          area: "civil",
          status: "pre_protocolo",
        },
      });
      const { processNumber } = await claimDiscoveryForProcess(
        d.id,
        A,
        pre.id,
        userA,
      );
      const linked = await linkReceivedCommunications(
        A,
        pre.id,
        processNumber,
        userA,
      );
      expect(linked).toBe(2);
      expect(await discovery(A, CNJ_W)).toMatchObject({
        status: "CADASTRADO",
        processId: pre.id,
      });
      // O processo não ganha o CNJ por conta própria.
      expect(
        (await prisma.process.findUnique({ where: { id: pre.id } }))
          ?.processNumber,
      ).toBeNull();
      expect(
        await prisma.deadline.count({ where: { processId: pre.id } }),
      ).toBe(0);
      // Reconciliar depois não desfaz o vínculo.
      await discoverForTenant(A);
      expect((await discovery(A, CNJ_W))?.status).toBe("CADASTRADO");
    });

    it("integração com A3: cadastrar pelo formulário marca a sugestão como cadastrada", async () => {
      const lookup = await lookupProcessByCnj(A, CNJ_X, undefined);
      expect(lookup.existing).toBeNull();
      expect(lookup.suggestions.court?.value).toBe(
        "1ª Vara do Trabalho de Porto Alegre",
      );
      const fieldSources = await resolveFieldSources(
        A,
        CNJ_X,
        { court: "1ª Vara do Trabalho de Porto Alegre", tribunal: "TRT4" },
        ["court", "tribunal"],
      );
      const created = await createProcess(
        {
          clientId: clientA,
          area: "trabalhista",
          processNumber: CNJ_X,
          court: "1ª Vara do Trabalho de Porto Alegre",
          tribunal: "TRT4",
          fieldSources: fieldSources ?? undefined,
        } as never,
        A,
        userA,
      );
      await discoverForTenant(A);
      expect(await discovery(A, CNJ_X)).toMatchObject({
        status: "CADASTRADO",
        processId: created.id,
      });
      // Ignorada e depois cadastrada à mão também vira cadastrada.
      const list = await listDiscoveries(A, { status: "CADASTRADO" });
      expect(list.items.map((i) => i.processNumber).sort()).toEqual(
        [CNJ_W, CNJ_X].sort(),
      );
    });

    it("processo excluído devolve a sugestão para pendente", async () => {
      const T = `e3b-del-${suffix}`;
      await prisma.tenant.create({ data: { id: T, slug: T, name: T } });
      try {
        const client = await prisma.client.create({
          data: { type: "PF", name: "C", tenantId: T },
        });
        await publication(T, { processNumber: CNJ_Y, day: "2026-11-02" });
        await discoverForTenant(T);
        const p = await prisma.process.create({
          data: {
            clientId: client.id,
            tenantId: T,
            area: "civil",
            processNumber: CNJ_Y,
          },
        });
        await discoverForTenant(T);
        expect((await discovery(T, CNJ_Y))?.status).toBe("CADASTRADO");
        await prisma.process.delete({ where: { id: p.id } });
        await discoverForTenant(T);
        expect(await discovery(T, CNJ_Y)).toMatchObject({
          status: "PENDENTE",
          processId: null,
        });
      } finally {
        await prisma.processDiscovery.deleteMany({ where: { tenantId: T } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: T } });
        await prisma.process.deleteMany({ where: { tenantId: T } });
        await prisma.client.deleteMany({ where: { tenantId: T } });
        // A5.1A: cadastros garantem o departamento principal do escritório
        // (com auditoria da criação).
        await prisma.auditLog.deleteMany({ where: { tenantId: T } });
        await prisma.department.deleteMany({ where: { tenantId: T } });
        await prisma.tenant.delete({ where: { id: T } });
      }
    });

    it("nada disto cria prazo nem processo sozinho", async () => {
      expect(
        await prisma.deadline.count({ where: { process: { tenantId: A } } }),
      ).toBe(0);
      // Processos de A: Y (semente), o pré-processo vinculado e o X cadastrado à mão.
      expect(await prisma.process.count({ where: { tenantId: A } })).toBe(3);
    });
  },
);
