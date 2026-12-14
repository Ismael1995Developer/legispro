/**
 * Sócios, pró-labore e distribuição (Fase 6) — serviço com banco.
 * Toda leitura e escrita filtra por `tenantId`; sócio de outro escritório é
 * 404. Pró-labore e distribuição são idempotentes por `requestKey` e geram
 * títulos ABERTOS no Financeiro (a baixa segue pelas liquidações).
 * AuditLog obrigatório em toda escrita.
 */
import { HUMAN_ONLY } from "@/lib/permissions/agent-policy";
import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { dateOnlyKey, saoPauloDateKey, startOfDateOnlyDay } from "@/lib/datas";
import { parseBrazilDate } from "@/lib/acordos/status";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import { getFinanceOverview } from "@/lib/financeiro/overview-repository";
import {
  aggregateDistributions,
  availableProfitCents,
  computeProLabore,
  defaultGuideDueDate,
  distributionAlert,
  fromCents,
  PartnerRuleError,
  planForCompetence,
  simulateWithdrawal,
  taxReserveCents,
  toCents,
  type DistributionAlert,
} from "./rules";
import type {
  CreateDistributionInput,
  CreatePartnerInput,
  CreatePlanInput,
  CreateProLaboreEventInput,
  UpdatePartnerInput,
  UpdateSettingsInput,
} from "./validation";

type Tx = Prisma.TransactionClient;
const day = (key: string) => startOfDateOnlyDay(key.slice(0, 10));
const keyOf = (value: Date | null | undefined) =>
  value ? dateOnlyKey(value) : null;
const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

async function findPartner(
  db: Tx | PrismaClient,
  tenantId: string,
  partnerId: number,
) {
  const partner = await db.officePartner.findFirst({
    where: { id: partnerId, tenantId },
  });
  if (!partner) throw new PartnerRuleError("Sócio não encontrado", 404);
  return partner;
}

/* -------------------------------- sócios -------------------------------- */

export async function listPartners(tenantId: string) {
  const [partners, settings] = await Promise.all([
    prisma.officePartner.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      include: { proLaborePlans: { orderBy: { validFrom: "desc" } } },
    }),
    prisma.partnerFinanceSettings.findUnique({ where: { tenantId } }),
  ]);
  return {
    partners: partners.map((p) => ({
      id: p.id,
      name: p.name,
      userId: p.userId,
      sharePercent: decimalToNumber(p.sharePercent),
      startDate: keyOf(p.startDate),
      endDate: keyOf(p.endDate),
      plans: p.proLaborePlans.map((plan) => ({
        id: plan.id,
        mode: plan.mode,
        amount: decimalToNumberOrNull(plan.amount),
        referencePercent: decimalToNumberOrNull(plan.referencePercent),
        referenceLabel: plan.referenceLabel,
        inssRate: decimalToNumber(plan.inssRate),
        employerRate: decimalToNumber(plan.employerRate),
        validFrom: keyOf(plan.validFrom)!,
        validTo: keyOf(plan.validTo),
      })),
    })),
    settings: settingsDTO(settings),
  };
}

function settingsDTO(
  row: Awaited<ReturnType<typeof prisma.partnerFinanceSettings.findUnique>>,
) {
  return {
    structure: row?.structure ?? "individual",
    operationalReserveAmount: decimalToNumber(
      row?.operationalReserveAmount ?? 0,
    ),
    taxReservePercent: decimalToNumber(row?.taxReservePercent ?? 0),
    marginTargetPercent: decimalToNumberOrNull(row?.marginTargetPercent),
    inssCeiling: decimalToNumberOrNull(row?.inssCeiling),
  };
}

async function assertUserInTenant(tenantId: string, userId: number) {
  const member = await prisma.tenantMembership.findFirst({
    where: { tenantId, userId, active: true, user: HUMAN_ONLY },
    select: { id: true },
  });
  if (!member)
    throw new PartnerRuleError("Usuário não pertence a este escritório", 404);
}

export async function createPartner(
  tenantId: string,
  input: CreatePartnerInput,
  actorId: number,
) {
  if (input.userId) await assertUserInTenant(tenantId, input.userId);
  if (input.endDate && input.endDate < input.startDate)
    throw new PartnerRuleError("Fim da vigência antes do início");
  const row = await prisma.officePartner.create({
    data: {
      tenantId,
      name: input.name,
      userId: input.userId ?? null,
      sharePercent: input.sharePercent,
      startDate: day(input.startDate),
      endDate: input.endDate ? day(input.endDate) : null,
    },
  });
  await recordAudit({
    actorId,
    tenantId,
    action: "CREATE",
    entityType: "OfficePartner",
    entityId: row.id,
    changes: input,
  });
  return { id: row.id };
}

export async function updatePartner(
  tenantId: string,
  partnerId: number,
  input: UpdatePartnerInput,
  actorId: number,
) {
  const partner = await findPartner(prisma, tenantId, partnerId);
  if (input.userId) await assertUserInTenant(tenantId, input.userId);
  if (input.endDate && input.endDate < keyOf(partner.startDate)!)
    throw new PartnerRuleError("Fim da vigência antes do início");
  await prisma.officePartner.update({
    where: { id: partner.id },
    data: {
      name: input.name,
      userId: input.userId === undefined ? undefined : input.userId,
      sharePercent: input.sharePercent,
      endDate:
        input.endDate === undefined
          ? undefined
          : input.endDate
            ? day(input.endDate)
            : null,
    },
  });
  await recordAudit({
    actorId,
    tenantId,
    action: "UPDATE",
    entityType: "OfficePartner",
    entityId: partnerId,
    changes: input,
  });
}

/** Novo plano encerra o vigente na véspera — planos não são editados. */
export async function createPlan(
  tenantId: string,
  partnerId: number,
  input: CreatePlanInput,
  actorId: number,
) {
  return prisma.$transaction(async (tx) => {
    await findPartner(tx, tenantId, partnerId);
    const open = await tx.proLaborePlan.findFirst({
      where: { tenantId, partnerId, validTo: null },
      orderBy: { validFrom: "desc" },
    });
    if (open) {
      if (keyOf(open.validFrom)! >= input.validFrom)
        throw new PartnerRuleError(
          "O novo plano precisa começar depois do plano vigente.",
          409,
        );
      const eve = new Date(day(input.validFrom).getTime() - 86_400_000);
      await tx.proLaborePlan.update({
        where: { id: open.id },
        data: { validTo: eve },
      });
    }
    const plan = await tx.proLaborePlan.create({
      data: {
        tenantId,
        partnerId,
        mode: input.mode,
        amount: input.mode === "fixo" ? input.amount : null,
        referencePercent:
          input.mode === "percentual_referencia"
            ? input.referencePercent
            : null,
        referenceLabel:
          input.mode === "percentual_referencia" ? input.referenceLabel : null,
        inssRate: input.inssRate,
        employerRate: input.employerRate,
        validFrom: day(input.validFrom),
        createdById: actorId,
      },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "CREATE",
        entityType: "ProLaborePlan",
        entityId: plan.id,
        changes: { ...input, closedPlanId: open?.id ?? null },
      },
      tx,
    );
    return { id: plan.id };
  });
}

/* ------------------------------ pró-labore ------------------------------ */

function monthLabel(competence: string) {
  return `${competence.slice(5, 7)}/${competence.slice(0, 4)}`;
}

export async function createProLaboreEvent(
  tenantId: string,
  input: CreateProLaboreEventInput,
  actorId: number,
) {
  const requestKey = input.requestKey!;
  const replay = await prisma.proLaboreEvent.findFirst({
    where: { tenantId, requestKey },
  });
  if (replay) return { event: { id: replay.id }, replayed: true };

  const partner = await findPartner(prisma, tenantId, input.partnerId);
  const [plans, settings] = await Promise.all([
    prisma.proLaborePlan.findMany({
      where: { tenantId, partnerId: partner.id },
    }),
    prisma.partnerFinanceSettings.findUnique({ where: { tenantId } }),
  ]);
  const plan = planForCompetence(
    plans.map((p) => ({
      ...p,
      validFrom: keyOf(p.validFrom)!,
      validTo: keyOf(p.validTo),
    })),
    input.competenceMonth,
  );
  const breakdown = computeProLabore({
    grossCents: toCents(input.grossAmount),
    irrfCents: toCents(input.irrfWithheld ?? 0),
    inssRate: input.inssRate ?? (plan ? decimalToNumber(plan.inssRate) : 11),
    employerRate:
      input.employerRate ?? (plan ? decimalToNumber(plan.employerRate) : 20),
    inssCeilingCents: settings?.inssCeiling
      ? toCents(decimalToNumber(settings.inssCeiling))
      : null,
  });

  const competence = day(`${input.competenceMonth}-01`);
  const guideDue =
    input.guideDueDate ?? defaultGuideDueDate(input.competenceMonth);
  const label = `${monthLabel(input.competenceMonth)} — ${partner.name}`;

  try {
    return await prisma.$transaction(async (tx) => {
      const duplicate = await tx.proLaboreEvent.findFirst({
        where: { tenantId, partnerId: partner.id, competenceMonth: competence },
        select: { id: true },
      });
      if (duplicate)
        throw new PartnerRuleError(
          "Já existe pró-labore deste sócio nesta competência.",
          409,
        );

      const entry = (
        description: string,
        cents: number,
        nature: string,
        dueDate: string,
      ) =>
        cents > 0
          ? tx.financialEntry.create({
              data: {
                tenantId,
                type: "despesa",
                description,
                amount: fromCents(cents),
                dueDate: parseBrazilDate(dueDate),
                category: "pro_labore",
                nature,
                competenceMonth: competence,
                createdById: actorId,
              },
              select: { id: true },
            })
          : null;

      const net = await entry(
        `Pró-labore ${label} (líquido)`,
        breakdown.netCents,
        "pro_labore",
        input.paymentDate,
      );
      const inss = await entry(
        `INSS retido do pró-labore ${label}`,
        breakdown.inssCents,
        "pro_labore",
        guideDue,
      );
      const irrf = await entry(
        `IRRF retido do pró-labore ${label}`,
        breakdown.irrfCents,
        "pro_labore",
        guideDue,
      );
      const employer = await entry(
        `INSS patronal do pró-labore ${label}`,
        breakdown.employerCents,
        "encargo_patronal",
        guideDue,
      );

      const event = await tx.proLaboreEvent.create({
        data: {
          tenantId,
          partnerId: partner.id,
          planId: plan?.id ?? null,
          competenceMonth: competence,
          paymentDate: day(input.paymentDate),
          grossAmount: fromCents(breakdown.grossCents),
          inssWithheld: fromCents(breakdown.inssCents),
          irrfWithheld: fromCents(breakdown.irrfCents),
          employerCharge: fromCents(breakdown.employerCents),
          netAmount: fromCents(breakdown.netCents),
          netEntryId: net?.id ?? null,
          inssEntryId: inss?.id ?? null,
          irrfEntryId: irrf?.id ?? null,
          employerEntryId: employer?.id ?? null,
          requestKey,
          createdById: actorId,
        },
      });
      await recordAudit(
        {
          actorId,
          tenantId,
          action: "CREATE",
          entityType: "ProLaboreEvent",
          entityId: event.id,
          changes: {
            partnerId: partner.id,
            competenceMonth: input.competenceMonth,
            ...breakdown,
          },
        },
        tx,
      );
      return { event: { id: event.id, ...breakdown }, replayed: false };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const winner = await prisma.proLaboreEvent.findFirst({
      where: { tenantId, requestKey },
    });
    if (!winner) throw error;
    return { event: { id: winner.id }, replayed: true };
  }
}

/* ----------------------------- distribuição ----------------------------- */

async function yearDistributions(
  db: Tx | PrismaClient,
  tenantId: string,
  year: string,
) {
  const rows = await db.profitDistribution.findMany({
    where: {
      tenantId,
      distributionDate: {
        gte: day(`${year}-01-01`),
        lte: day(`${year}-12-31`),
      },
      financialEntry: { canceledAt: null },
    },
    select: { partnerId: true, amount: true, distributionDate: true },
  });
  return rows.map((r) => ({
    partnerId: r.partnerId,
    date: keyOf(r.distributionDate)!,
    amountCents: toCents(decimalToNumber(r.amount)),
  }));
}

export class DistributionAboveProfitError extends PartnerRuleError {
  constructor(public availableCents: number) {
    super(
      "Distribuição acima do lucro apurado no ano. Confirme explicitamente e informe o motivo.",
      409,
    );
  }
}

export async function createDistribution(
  tenantId: string,
  input: CreateDistributionInput,
  actorId: number,
): Promise<{
  distribution: { id: number };
  alert: DistributionAlert | null;
  replayed: boolean;
}> {
  const requestKey = input.requestKey!;
  const replay = await prisma.profitDistribution.findFirst({
    where: { tenantId, requestKey },
  });
  if (replay)
    return { distribution: { id: replay.id }, alert: null, replayed: true };

  const partner = await findPartner(prisma, tenantId, input.partnerId);
  const year = input.distributionDate.slice(0, 4);
  const month = input.distributionDate.slice(0, 7);
  const amountCents = toCents(input.amount);

  const overview = await getFinanceOverview(prisma, {
    tenantId,
    from: `${year}-01-01`,
    to: input.distributionDate.slice(0, 10),
  });
  const existing = await yearDistributions(prisma, tenantId, year);
  const distributedCents = existing.reduce((sum, r) => sum + r.amountCents, 0);
  const available = availableProfitCents(
    toCents(overview.dre.yearToDate.managementProfit),
    distributedCents,
  );
  const above = amountCents > available;
  if (above && !input.aboveProfitConfirmed)
    throw new DistributionAboveProfitError(available);

  const mine = existing.filter((r) => r.partnerId === partner.id);
  const alert = distributionAlert({
    monthTotalBeforeCents: mine
      .filter((r) => r.date.startsWith(month))
      .reduce((s, r) => s + r.amountCents, 0),
    yearTotalBeforeCents: mine.reduce((s, r) => s + r.amountCents, 0),
    amountCents,
  });

  try {
    const distribution = await prisma.$transaction(async (tx) => {
      const entry = await tx.financialEntry.create({
        data: {
          tenantId,
          type: "despesa",
          description: `Distribuição de lucros — ${partner.name}`,
          amount: input.amount,
          dueDate: parseBrazilDate(input.distributionDate),
          nature: "distribuicao_lucro",
          notes: input.notes ?? null,
          createdById: actorId,
        },
        select: { id: true },
      });
      const row = await tx.profitDistribution.create({
        data: {
          tenantId,
          partnerId: partner.id,
          financialEntryId: entry.id,
          amount: input.amount,
          distributionDate: day(input.distributionDate),
          aboveProfitConfirmed: above,
          aboveProfitReason: above ? input.aboveProfitReason : null,
          notes: input.notes ?? null,
          requestKey,
          createdById: actorId,
        },
      });
      await recordAudit(
        {
          actorId,
          tenantId,
          action: "CREATE",
          entityType: "ProfitDistribution",
          entityId: row.id,
          changes: {
            partnerId: partner.id,
            amount: input.amount,
            distributionDate: input.distributionDate,
            aboveProfit: above,
            availableProfit: fromCents(available),
            reason: above ? input.aboveProfitReason : undefined,
          },
        },
        tx,
      );
      return { id: row.id };
    });
    return { distribution, alert, replayed: false };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const winner = await prisma.profitDistribution.findFirst({
      where: { tenantId, requestKey },
    });
    if (!winner) throw error;
    return { distribution: { id: winner.id }, alert: null, replayed: true };
  }
}

/* ------------------------- resumo e configuração ------------------------- */

export async function partnersSummary(
  tenantId: string,
  year: string,
  now = new Date(),
) {
  const today = saoPauloDateKey(now);
  const to = today.startsWith(year) ? today : `${year}-12-31`;
  const [events, distributions, settings, overview] = await Promise.all([
    prisma.proLaboreEvent.findMany({
      where: {
        tenantId,
        competenceMonth: {
          gte: day(`${year}-01-01`),
          lte: day(`${year}-12-01`),
        },
      },
      select: {
        partnerId: true,
        competenceMonth: true,
        grossAmount: true,
        employerCharge: true,
        netAmount: true,
      },
    }),
    yearDistributions(prisma, tenantId, year),
    prisma.partnerFinanceSettings.findUnique({ where: { tenantId } }),
    getFinanceOverview(prisma, { tenantId, from: `${year}-01-01`, to }),
  ]);
  const cfg = settingsDTO(settings);
  const ownRevenueCents = toCents(overview.dre.yearToDate.ownRevenue);
  const profitCents = toCents(overview.dre.yearToDate.managementProfit);
  const distributedCents = distributions.reduce((s, r) => s + r.amountCents, 0);

  return {
    year,
    proLabore: events.map((e) => ({
      partnerId: e.partnerId,
      competenceMonth: keyOf(e.competenceMonth)!.slice(0, 7),
      gross: decimalToNumber(e.grossAmount),
      employerCharge: decimalToNumber(e.employerCharge),
      net: decimalToNumber(e.netAmount),
    })),
    distributions: aggregateDistributions(distributions).map((d) => ({
      partnerId: d.partnerId,
      month: d.month,
      amount: fromCents(d.amountCents),
      exceedsMonthly: d.alert.exceedsMonthly,
      retention: fromCents(d.alert.retentionCents),
      yearTotal: fromCents(d.alert.yearTotalCents),
      exceedsAnnual: d.alert.exceedsAnnual,
    })),
    profit: {
      ytdProfit: fromCents(profitCents),
      distributed: fromCents(distributedCents),
      available: fromCents(availableProfitCents(profitCents, distributedCents)),
      margin: overview.dre.margin,
      marginTarget: cfg.marginTargetPercent,
    },
    withdrawal: (() => {
      const sim = simulateWithdrawal({
        cashCents: toCents(overview.accumulated.registeredResult),
        futureCommitmentsCents: toCents(overview.portfolio.payable),
        taxReserveCents: taxReserveCents(
          ownRevenueCents,
          cfg.taxReservePercent,
        ),
        operationalReserveCents: toCents(cfg.operationalReserveAmount),
      });
      return {
        cash: fromCents(sim.cashCents),
        futureCommitments: fromCents(sim.futureCommitmentsCents),
        taxReserve: fromCents(sim.taxReserveCents),
        operationalReserve: fromCents(sim.operationalReserveCents),
        available: fromCents(sim.availableCents),
      };
    })(),
  };
}

export async function updateSettings(
  tenantId: string,
  input: UpdateSettingsInput,
  actorId: number,
) {
  const data = {
    structure: input.structure,
    operationalReserveAmount: input.operationalReserveAmount,
    taxReservePercent: input.taxReservePercent,
    marginTargetPercent: input.marginTargetPercent,
    inssCeiling: input.inssCeiling,
    updatedById: actorId,
  };
  const row = await prisma.partnerFinanceSettings.upsert({
    where: { tenantId },
    create: { tenantId, ...data },
    update: data,
  });
  await recordAudit({
    actorId,
    tenantId,
    action: "UPDATE",
    entityType: "PartnerFinanceSettings",
    entityId: tenantId,
    changes: input,
  });
  return settingsDTO(row);
}
