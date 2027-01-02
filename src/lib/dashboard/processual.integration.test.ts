/**
 * "Acompanhamento processual" contra PostgreSQL REAL (TEST_DATABASE_URL,
 * banco descartável; sem a variável a suíte é pulada). Cobre os números,
 * o isolamento por escritório, o escopo da pessoa, a área, o período e o
 * plano sem o monitoramento avançado.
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
import { FULL_ACCESS, type DashboardAccess } from "./access";
import { resolveDashboardPeriod } from "./period";
import { computeProcessTracking } from "./processual-repository";

const NOW = new Date("2026-12-02T15:00:00.000Z");
const day = (key: string) => new Date(`${key}T15:00:00.000Z`);

describe.skipIf(!isLocalDb)(
  "Acompanhamento processual (PostgreSQL)",
  DB_TEST_OPTIONS,
  () => {
    const suffix = randomUUID().slice(0, 8);
    const A = `proc-a-${suffix}`;
    const B = `proc-b-${suffix}`;
    let owner = 0;
    let seq = 0;

    const compute = (
      extra: Partial<Parameters<typeof computeProcessTracking>[0]> = {},
      month = 12,
    ) =>
      computeProcessTracking({
        range: resolveDashboardPeriod({ kind: "month", year: 2026, month }),
        tenantId: A,
        access: FULL_ACCESS,
        monitoring: true,
        now: NOW,
        ...extra,
      });

    async function seed(tenantId: string, responsibleId: number | null) {
      const client = await prisma.client.create({
        data: { type: "PF", name: "Cliente", tenantId },
      });
      const process = (data: {
        area: string;
        createdAt: string;
        status?: string;
        responsibleLawyerId?: number | null;
      }) =>
        prisma.process.create({
          data: {
            clientId: client.id,
            tenantId,
            status: "em_andamento",
            ...data,
            createdAt: day(data.createdAt),
          },
        });
      const publication = (data: {
        processId: number | null;
        status: string;
        availableAt?: string;
      }) =>
        prisma.courtPublication.create({
          data: {
            tenantId,
            provider: "SIJ",
            externalId: `proc-${suffix}-${++seq}`,
            processId: data.processId,
            status: data.status,
            availableAt: day(data.availableAt ?? "2026-12-01"),
            firstSeenAt: day(data.availableAt ?? "2026-12-01"),
            text: "Texto sintético",
            textHash: String(seq),
            payload: {},
            category: "INTIMACAO",
          },
        });

      // Ativo com publicação recente; ativo antigo parado; ativo recém
      // cadastrado (ainda não conta como parado); arquivado (fora).
      const recent = await process({
        area: "trabalhista",
        createdAt: "2026-01-10",
        responsibleLawyerId: responsibleId,
      });
      const stale = await process({ area: "civil", createdAt: "2026-01-10" });
      await process({ area: "consumidor", createdAt: "2026-11-30" });
      await process({
        area: "trabalhista",
        createdAt: "2026-01-10",
        status: "arquivado",
      });

      const linked = await publication({
        processId: recent.id,
        status: "VINCULADA",
      });
      const treated = await publication({
        processId: recent.id,
        status: "TRATADA",
      });
      await publication({ processId: null, status: "NOVA" });
      await publication({
        processId: stale.id,
        status: "TRATADA",
        availableAt: "2026-03-01",
      });

      const pipeline = await prisma.legalActionPipeline.create({
        data: {
          tenantId,
          key: `P-${suffix}`,
          name: "Trabalhista",
          area: "trabalhista",
        },
      });
      const stage = (key: string) =>
        prisma.legalActionStage.create({
          data: { tenantId, key, name: key, pipelineId: pipeline.id },
        });
      const from = await stage(`DE-${suffix}`);
      const to = await stage(`PARA-${suffix}`);
      const action = await prisma.legalAction.create({
        data: {
          tenantId,
          title: "Ação",
          actionType: "Reclamação",
          clientId: client.id,
          processId: recent.id,
          stageId: from.id,
          responsibleId,
        },
      });
      const suggestion = {
        tenantId,
        actionId: action.id,
        fromStageId: from.id,
        toStageId: to.id,
        ruleKey: "INTIMACAO",
      };
      await prisma.publicationSuggestion.create({
        data: { ...suggestion, publicationId: linked.id },
      });
      await prisma.publicationSuggestion.create({
        data: {
          ...suggestion,
          publicationId: treated.id,
          status: "APLICADA",
          appliedAt: day("2026-12-01"),
        },
      });

      // Acordo com uma parcela paga, uma a vencer e uma fora dos 30 dias.
      const agreement = await prisma.agreement.create({
        data: {
          tenantId,
          agreementNumber: `ACD-${suffix}`,
          type: "receita",
          clientId: client.id,
          processId: recent.id,
          responsibleId,
        },
      });
      const installments: Array<[string, string | null]> = [
        ["2026-11-10", "2026-11-10"],
        ["2026-12-20", null],
        ["2027-03-20", null],
      ];
      for (const [index, [due, paid]] of installments.entries()) {
        const entry = await prisma.financialEntry.create({
          data: {
            tenantId,
            type: "receita",
            description: "Parcela",
            amount: 100,
            dueDate: day(due),
            paidAt: paid ? day(paid) : null,
            paidAmount: paid ? 100 : null,
          },
        });
        await prisma.agreementInstallment.create({
          data: {
            agreementId: agreement.id,
            financialEntryId: entry.id,
            installmentNumber: index + 1,
            baseAmount: 100,
          },
        });
      }
    }

    beforeAll(async () => {
      for (const id of [A, B]) {
        await prisma.tenant.create({
          data: { id, slug: id, name: `Escritório ${id}` },
        });
      }
      owner = (
        await prisma.user.create({
          data: {
            name: "Dona",
            email: `dona-${suffix}@exemplo.com`,
            passwordHash: "x",
            role: "LAWYER",
            status: "ACTIVE",
            active: true,
            tenantMemberships: {
              create: { tenantId: A, role: "member", active: true },
            },
          },
        })
      ).id;
      await seed(A, owner);
      await seed(B, null);
    });

    afterAll(async () => {
      for (const tenantId of [A, B]) {
        await prisma.integrationSyncRun.deleteMany({ where: { tenantId } });
        await prisma.publicationSuggestion.deleteMany({ where: { tenantId } });
        await prisma.courtPublication.deleteMany({ where: { tenantId } });
        await prisma.agreementInstallment.deleteMany({
          where: { agreement: { tenantId } },
        });
        await prisma.agreement.deleteMany({ where: { tenantId } });
        await prisma.financialEntry.deleteMany({ where: { tenantId } });
        await prisma.legalAction.deleteMany({ where: { tenantId } });
        await prisma.legalActionStage.deleteMany({ where: { tenantId } });
        await prisma.legalActionPipeline.deleteMany({ where: { tenantId } });
        await prisma.process.deleteMany({ where: { tenantId } });
        await prisma.client.deleteMany({ where: { tenantId } });
        await prisma.tenantMembership.deleteMany({ where: { tenantId } });
      }
      await prisma.user.deleteMany({ where: { id: owner } });
      await prisma.tenant.deleteMany({ where: { id: { in: [A, B] } } });
      await prisma.$disconnect();
    });

    it("sem sincronização concluída, não acusa processo parado", async () => {
      await prisma.integrationSyncRun.create({
        data: {
          tenantId: A,
          provider: "SIJ",
          trigger: "CRON",
          status: "FAILED",
          startedAt: day("2026-11-01"),
        },
      });
      const data = await compute();
      expect(data.processosSemAtualizacao).toBeNull();
      expect(data.lastSync?.status).toBe("FAILED");
    });

    it("conta só o escritório, e só o que vale em cada cartão", async () => {
      await prisma.integrationSyncRun.create({
        data: {
          tenantId: A,
          provider: "SIJ",
          trigger: "CRON",
          status: "OK",
          startedAt: day("2026-12-01"),
        },
      });
      expect(await compute()).toEqual({
        monitoring: true,
        processosAtivos: 3,
        novasPublicacoes: 3,
        publicacoesAbertas: 2,
        sugestoesPendentes: 1,
        movidasAutomaticamente: 1,
        acordosAtivos: 1,
        parcelasAVencer: 1,
        processosSemAtualizacao: 1,
        lastSync: { status: "OK", startedAt: "2026-12-01T15:00:00.000Z" },
      });
    });

    it("período passado muda a atividade, não o estoque", async () => {
      const data = await compute({}, 6);
      expect(data).toMatchObject({
        novasPublicacoes: 0,
        movidasAutomaticamente: 0,
        processosAtivos: 3,
        publicacoesAbertas: 2,
        sugestoesPendentes: 1,
      });
    });

    it("filtra por área; cível e consumidor contam juntos", async () => {
      expect(await compute({ area: "trabalhista" })).toMatchObject({
        processosAtivos: 1,
        publicacoesAbertas: 1,
        sugestoesPendentes: 1,
        acordosAtivos: 1,
        processosSemAtualizacao: 0,
      });
      expect(await compute({ area: "civil" })).toMatchObject({
        processosAtivos: 2,
        publicacoesAbertas: 0,
        sugestoesPendentes: 0,
        acordosAtivos: 0,
        processosSemAtualizacao: 1,
      });
    });

    it("escopo próprio: só os registros da pessoa", async () => {
      const grant = {
        scope: "SELF" as const,
        ctx: { userId: owner, departmentPeerIds: [] },
      };
      const access: DashboardAccess = {
        ...FULL_ACCESS,
        processes: grant,
        actions: grant,
        agreements: grant,
      };
      expect(await compute({ access })).toMatchObject({
        processosAtivos: 1,
        publicacoesAbertas: 1,
        sugestoesPendentes: 1,
        acordosAtivos: 1,
        processosSemAtualizacao: 0,
      });
      const stranger = { ...grant, ctx: { ...grant.ctx, userId: -1 } };
      expect(
        await compute({
          access: {
            ...access,
            processes: stranger,
            actions: stranger,
            agreements: stranger,
          },
        }),
      ).toMatchObject({
        processosAtivos: 0,
        novasPublicacoes: 0,
        publicacoesAbertas: 0,
        sugestoesPendentes: 0,
        movidasAutomaticamente: 0,
        acordosAtivos: 0,
        parcelasAVencer: 0,
      });
    });

    it("sem permissão ou sem o SIJ no plano, vem nulo e não zero", async () => {
      expect(
        await compute({ access: { ...FULL_ACCESS, processes: null } }),
      ).toMatchObject({
        processosAtivos: null,
        publicacoesAbertas: null,
        sugestoesPendentes: null,
        processosSemAtualizacao: null,
        lastSync: null,
        acordosAtivos: 1,
      });
      expect(await compute({ monitoring: false })).toMatchObject({
        processosAtivos: 3,
        novasPublicacoes: null,
        publicacoesAbertas: null,
        movidasAutomaticamente: null,
        processosSemAtualizacao: null,
        lastSync: null,
        acordosAtivos: 1,
      });
    });
  },
);
