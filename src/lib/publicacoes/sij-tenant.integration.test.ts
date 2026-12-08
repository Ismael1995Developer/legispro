/**
 * Feature-025.4 — SIJ por escritório contra PostgreSQL REAL (TEST_DATABASE_URL,
 * banco descartável; sem a variável a suíte é pulada). Foco: isolamento entre
 * escritórios, trava/filtro de OAB, uma execução por vez POR escritório e o
 * token cifrado por escritório. `fetchSijCases` é simulado (sem rede).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const sijMock = vi.hoisted(() => ({ cases: [] as unknown[] }));
vi.mock("@/lib/sij/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/sij/client")>();
  return {
    ...original,
    fetchSijCases: vi.fn(async () => ({
      officeName: "Escritório de teste",
      pagination: {
        page: 1,
        pageSize: 500,
        total: sijMock.cases.length,
        hasMore: false,
      },
      cases: sijMock.cases,
    })),
  };
});
// `@/lib/prisma` aponta para o banco de teste (nunca para o .env).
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
vi.mock("@/lib/jwt-secret", () => ({
  getJwtSecret: () => "segredo-de-teste-da-sessao-sij",
}));

import { prisma } from "@/lib/prisma";
import { DB_TEST_OPTIONS, isLocalDb } from "@/lib/test-support/db";
import { getSijConfig } from "@/lib/sij/config";
import { getTenantOabSummary, normalizeOab, parseOabText } from "@/lib/sij/oab";
import { syncSijPublications } from "./sync";
import {
  getPublication,
  linkPublication,
  listPublications,
  acceptSuggestion,
} from "./repository";

const OAB_A = { uf: "RS", num: "137760" };
const OAB_B = { uf: "SP", num: "98765" };

function item(id: string, process: string, oab: { uf: string; num: string }) {
  return {
    id,
    numeroProcesso: process,
    dataDisponibilizacao: "2026-11-06",
    meio: "D",
    nomeClasse: "AÇÃO TRABALHISTA",
    nomeOrgao: "1ª Vara",
    siglaTribunal: "TRT4",
    texto: "Fica V. Sa. intimado para tomar ciência do Despacho.",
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
}

describe.skipIf(!isLocalDb)(
  "SIJ por escritório (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `sij-a-${suffix}`;
    const B = `sij-b-${suffix}`;
    const SHARED_EXTERNAL = `00000000-0000-4000-8000-${suffix.padEnd(12, "0")}`;
    const NUMBER_A = "00000000020268210001";
    let userA = 0;
    let processA = 0;
    let processB = 0;
    let clientA = 0;
    let clientB = 0;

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
            email: `adv-a-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: "LAWYER",
            status: "ACTIVE",
            active: true,
            oabNumber: OAB_A.num,
            oabState: OAB_A.uf,
            tenantMemberships: {
              // PR 1B: advogada pelo vínculo deste escritório.
              create: {
                tenantId: A,
                role: "member",
                active: true,
                rbacStatus: "ACTIVE",
                legacyRole: "LAWYER",
              },
            },
          },
        })
      ).id;
      clientA = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente A", tenantId: A },
        })
      ).id;
      clientB = (
        await prisma.client.create({
          data: { type: "PF", name: "Cliente B", tenantId: B },
        })
      ).id;
      processA = (
        await prisma.process.create({
          data: {
            clientId: clientA,
            tenantId: A,
            area: "trabalhista",
            processNumber: NUMBER_A,
          } as never,
        })
      ).id;
      processB = (
        await prisma.process.create({
          data: {
            clientId: clientB,
            tenantId: B,
            area: "trabalhista",
            processNumber: "00000000020268210002",
          } as never,
        })
      ).id;
    });

    afterAll(async () => {
      for (const id of [A, B]) {
        await prisma.publicationSuggestion.deleteMany({
          where: { tenantId: id },
        });
        await prisma.processValue.deleteMany({ where: { tenantId: id } });
        await prisma.courtPublication.deleteMany({ where: { tenantId: id } });
        await prisma.integrationSyncRun.deleteMany({ where: { tenantId: id } });
        await prisma.auditLog.deleteMany({ where: { tenantId: id } });
        await prisma.setting.deleteMany({ where: { tenantId: id } });
        await prisma.process.deleteMany({ where: { tenantId: id } });
        await prisma.client.deleteMany({ where: { tenantId: id } });
        await prisma.lawyer.deleteMany({ where: { tenantId: id } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId: id } });
        await prisma.tenant.delete({ where: { id } });
      }
      await prisma.user.deleteMany({ where: { id: userA } });
      await prisma.$disconnect();
    });

    const oabsA = new Set([normalizeOab(OAB_A.uf, OAB_A.num)!]);
    const oabsB = new Set([normalizeOab(OAB_B.uf, OAB_B.num)!]);
    const fakeConfig = { token: "token-falso", baseUrl: "https://sij.exemplo" };

    it("normaliza OAB de formatos diferentes para a mesma chave", () => {
      expect(parseOabText("OAB/RS 137.760")).toBe("RS:137760");
      expect(parseOabText("137760/RS")).toBe("RS:137760");
      expect(normalizeOab("rs", "0137760")).toBe("RS:137760");
      expect(normalizeOab("RS", "")).toBeNull();
    });

    it("sem OAB cadastrada a sincronização não roda (NO_OAB) e nada é gravado", async () => {
      sijMock.cases = [item(SHARED_EXTERNAL, NUMBER_A, OAB_A)];
      const result = await syncSijPublications({
        tenantId: B,
        trigger: "MANUAL",
        config: fakeConfig,
        oabs: new Set(),
      });
      expect(result).toMatchObject({
        status: "SKIPPED",
        skippedReason: "NO_OAB",
      });
      expect(
        await prisma.courtPublication.count({ where: { tenantId: B } }),
      ).toBe(0);
      expect(
        await prisma.integrationSyncRun.count({ where: { tenantId: B } }),
      ).toBe(0);
    });

    it("lê a OAB dos usuários e advogados DO escritório e lista quem está sem", async () => {
      await prisma.lawyer.create({
        data: { tenantId: A, name: "Parceira sem OAB", active: true },
      });
      const summary = await getTenantOabSummary(prisma, A);
      expect([...summary.oabs]).toEqual(["RS:137760"]);
      expect(summary.missing.map((m) => m.name)).toContain("Parceira sem OAB");
      const other = await getTenantOabSummary(prisma, B);
      expect(other.oabs.size).toBe(0);
    });

    it("só grava publicação que cita a OAB de um advogado do escritório", async () => {
      sijMock.cases = [
        item(SHARED_EXTERNAL, NUMBER_A, OAB_A), // do escritório A
        item(`${SHARED_EXTERNAL.slice(0, -1)}9`, NUMBER_A, OAB_B), // de outra OAB
        { ...item("sem-oab", NUMBER_A, OAB_A), advogados: [] }, // sem OAB: ignora
      ];
      const result = await syncSijPublications({
        tenantId: A,
        trigger: "MANUAL",
        config: fakeConfig,
        oabs: oabsA,
      });
      expect(result.status).toBe("OK");
      expect(result.counters).toMatchObject({
        fetched: 3,
        created: 1,
        skipped: 2,
      });
      const rows = await prisma.courtPublication.findMany({
        where: { tenantId: A },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.externalId).toBe(SHARED_EXTERNAL);
      // CNJ casa com o processo do próprio escritório.
      expect(rows[0]!.processId).toBe(processA);
    });

    it("o mesmo id do SIJ em outro escritório vira OUTRA publicação, ligada só aos processos dele", async () => {
      sijMock.cases = [item(SHARED_EXTERNAL, "00000000020268210002", OAB_B)];
      const result = await syncSijPublications({
        tenantId: B,
        trigger: "MANUAL",
        config: fakeConfig,
        oabs: oabsB,
      });
      expect(result.status).toBe("OK");
      const rowB = await prisma.courtPublication.findFirstOrThrow({
        where: { tenantId: B },
      });
      expect(rowB.externalId).toBe(SHARED_EXTERNAL);
      expect(rowB.processId).toBe(processB);
      expect(
        await prisma.courtPublication.count({ where: { tenantId: A } }),
      ).toBe(1);
    });

    it("um escritório nunca lê, vincula nem decide a publicação do outro", async () => {
      const pubA = await prisma.courtPublication.findFirstOrThrow({
        where: { tenantId: A },
      });
      expect(await getPublication(pubA.id, B)).toBeNull();
      const listB = await listPublications(B);
      expect(listB.items.some((p) => p.id === pubA.id)).toBe(false);
      await expect(
        linkPublication(pubA.id, processB, B, userA),
      ).rejects.toMatchObject({
        status: 404,
      });
      // Vincular a publicação de A a um processo de B (dentro de A) também falha.
      await expect(
        linkPublication(pubA.id, processB, A, userA),
      ).rejects.toMatchObject({
        status: 404,
      });
      await expect(acceptSuggestion(999999, B, userA)).rejects.toMatchObject({
        status: 404,
      });
    });

    it("execução simultânea é barrada só dentro do MESMO escritório", async () => {
      await prisma.integrationSyncRun.create({
        data: {
          tenantId: A,
          provider: "SIJ",
          trigger: "CRON",
          status: "RUNNING",
        },
      });
      sijMock.cases = [];
      const sameTenant = await syncSijPublications({
        tenantId: A,
        trigger: "MANUAL",
        config: fakeConfig,
        oabs: oabsA,
      });
      expect(sameTenant).toMatchObject({
        status: "SKIPPED",
        skippedReason: "RUNNING",
      });
      const otherTenant = await syncSijPublications({
        tenantId: B,
        trigger: "MANUAL",
        config: fakeConfig,
        oabs: oabsB,
      });
      expect(otherTenant.status).toBe("OK");
    });

    it("o token do SIJ é da PLATAFORMA (ambiente) e igual para todos os escritórios", async () => {
      delete process.env.SIJ_API_TOKEN;
      expect(await getSijConfig(A)).toBeNull();
      process.env.SIJ_API_TOKEN = "token-da-plataforma";
      expect((await getSijConfig(A))?.token).toBe("token-da-plataforma");
      expect((await getSijConfig(B))?.token).toBe("token-da-plataforma");
      delete process.env.SIJ_API_TOKEN;
    });
  },
);
