/**
 * Dashboard — "Acompanhamento processual". Definições em
 * docs/legispro/DASHBOARD_ACOMPANHAMENTO_PROCESSUAL.md.
 * ESTOQUE = situação agora (ignora o período); ATIVIDADE = ocorrido dentro
 * do período selecionado.
 *
 * Todo número é do escritório (`tenantId`) e do escopo da pessoa. `null` =
 * não se aplica (sem permissão no recurso, ou sem o monitoramento avançado
 * no plano): a tela esconde o cartão em vez de mostrar um zero enganoso.
 *
 * Área (opcional): processos, publicações e acordos pela `Process.area`;
 * sugestões e movimentos pela área do FLUXO da ação.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { openBalanceWhere } from "@/lib/financeiro/payment-where";
import { publicationScopeWhere } from "@/lib/permissions/scope-filters";
import { dashboardWhere, type DashboardAccess } from "./access";
import { addDays, dashboardPeriods, toDateOnlyRange } from "./date";
import type { DashboardPeriodRange } from "./period";

export const STALE_PROCESS_DAYS = 90;

export interface ProcessTracking {
  /** O plano tem o monitoramento avançado (SIJ), única fonte que grava
   * publicações. O DJEN é consultado na hora e não entra nestes números. */
  monitoring: boolean;
  /** ESTOQUE — processos "em andamento". */
  processosAtivos: number | null;
  /** ATIVIDADE — publicações importadas no período. */
  novasPublicacoes: number | null;
  /** ESTOQUE — publicações ainda na caixa (sem processo ou vinculadas). */
  publicacoesAbertas: number | null;
  /** ESTOQUE — sugestões de etapa aguardando decisão. */
  sugestoesPendentes: number | null;
  /** ATIVIDADE — ações movidas por regra automática e não desfeitas. */
  movidasAutomaticamente: number | null;
  /** ESTOQUE — acordos com parcela em aberto. */
  acordosAtivos: number | null;
  /** ESTOQUE — parcelas em aberto que vencem em 30 dias (hoje incluso). */
  parcelasAVencer: number | null;
  /** ESTOQUE — processos em andamento, cadastrados há mais de 90 dias, sem
   * publicação nesse prazo. Nulo enquanto nenhuma sincronização concluiu. */
  processosSemAtualizacao: number | null;
  lastSync: { status: string; startedAt: string } | null;
}

/** Áreas que contam juntas (mesmo critério dos fluxos de Ações). */
export function areaSlugs(area: string | null | undefined): string[] | null {
  const slug = (area ?? "").trim();
  if (!slug) return null;
  if (slug === "criminal" || slug === "penal") return ["criminal", "penal"];
  if (slug === "civil" || slug === "consumidor") return ["civil", "consumidor"];
  return [slug];
}

export async function computeProcessTracking({
  range,
  tenantId,
  access,
  monitoring,
  area,
  now = new Date(),
}: {
  range: DashboardPeriodRange;
  tenantId: string;
  access: DashboardAccess;
  monitoring: boolean;
  area?: string | null;
  now?: Date;
}): Promise<ProcessTracking> {
  const scoped = dashboardWhere(access);
  const slugs = areaSlugs(area);
  const byProcessArea = slugs ? { process: { area: { in: slugs } } } : {};
  const inPeriod = { gte: range.start, lt: range.end };
  const periods = dashboardPeriods(now);
  const staleCutoff = addDays(now, -STALE_PROCESS_DAYS);

  const activeProcess = scoped.process({
    tenantId,
    status: "em_andamento",
    ...(slugs ? { area: { in: slugs } } : {}),
  });
  const agreement = scoped.agreement({ tenantId, ...byProcessArea });

  // Publicações: a permissão é a de processos, no mesmo escopo da caixa.
  const grant = monitoring ? access.processes : null;
  const publicationScope = grant
    ? (publicationScopeWhere(grant.scope, grant.ctx) ?? {})
    : {};
  const publications = (
    base: Prisma.CourtPublicationWhereInput,
  ): Promise<number> | null =>
    grant
      ? prisma.courtPublication.count({
          where: {
            AND: [{ tenantId, ...byProcessArea, ...base }, publicationScope],
          },
        })
      : null;

  // Sugestões: a ação E a publicação precisam estar no escopo da pessoa.
  const action = scoped.action({
    tenantId,
    ...(slugs ? { stage: { pipeline: { area: { in: slugs } } } } : {}),
  });
  const suggestions = (
    base: Prisma.PublicationSuggestionWhereInput,
  ): Promise<number> | null =>
    grant && action
      ? prisma.publicationSuggestion.count({
          where: { tenantId, ...base, action, publication: publicationScope },
        })
      : null;

  const [
    processosAtivos,
    novasPublicacoes,
    publicacoesAbertas,
    sugestoesPendentes,
    movidasAutomaticamente,
    acordosAtivos,
    parcelasAVencer,
    semPublicacao,
    lastSync,
    concluded,
  ] = await Promise.all([
    activeProcess && prisma.process.count({ where: activeProcess }),
    publications({ firstSeenAt: inPeriod }),
    publications({ status: { in: ["NOVA", "VINCULADA"] } }),
    suggestions({ status: "PENDENTE" }),
    suggestions({ status: "APLICADA", appliedAt: inPeriod }),
    agreement &&
      prisma.agreement.count({
        where: {
          AND: [
            agreement,
            {
              installments: {
                some: {
                  financialEntry: { canceledAt: null, ...openBalanceWhere() },
                },
              },
            },
          ],
        },
      }),
    agreement &&
      prisma.agreementInstallment.count({
        where: {
          agreement,
          financialEntry: {
            canceledAt: null,
            dueDate: toDateOnlyRange({
              gte: periods.todayStart,
              lt: periods.next30Start,
            }),
            ...openBalanceWhere(),
          },
        },
      }),
    grant && activeProcess
      ? prisma.process.count({
          where: {
            AND: [
              activeProcess,
              {
                createdAt: { lt: staleCutoff },
                courtPublications: {
                  none: { tenantId, availableAt: { gte: staleCutoff } },
                },
              },
            ],
          },
        })
      : null,
    grant
      ? prisma.integrationSyncRun.findFirst({
          where: { tenantId, provider: "SIJ" },
          orderBy: { startedAt: "desc" },
          select: { status: true, startedAt: true },
        })
      : null,
    grant
      ? prisma.integrationSyncRun.findFirst({
          where: {
            tenantId,
            provider: "SIJ",
            status: { in: ["OK", "PARTIAL"] },
          },
          select: { id: true },
        })
      : null,
  ]);

  return {
    monitoring,
    processosAtivos,
    novasPublicacoes,
    publicacoesAbertas,
    sugestoesPendentes,
    movidasAutomaticamente,
    acordosAtivos,
    parcelasAVencer,
    processosSemAtualizacao: concluded ? semPublicacao : null,
    lastSync: lastSync && {
      status: lastSync.status,
      startedAt: lastSync.startedAt.toISOString(),
    },
  };
}
