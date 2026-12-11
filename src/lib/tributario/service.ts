/**
 * Apuração tributária mensal (Fase 7) — serviço com banco.
 * - Perfil versionado por vigência; novo perfil encerra o anterior.
 * - Cálculo usa só regra PUBLICADA; o resultado vai para um snapshot.
 * - Apuração FECHADA não recalcula; reabrir é ação auditada.
 * - Marcar `tributado_anteriormente` é ação explícita, em lote, com
 *   confirmação do contador — nada é alterado automaticamente.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import {
  addMonthsToDateKey,
  dateOnlyKey,
  saoPauloDateKey,
  startOfDateOnlyDay,
} from "@/lib/datas";
import { parseBrazilDate } from "@/lib/acordos/status";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import { defaultGuideDueDate } from "@/lib/socios/rules";
import {
  COMPETENCE_START,
  fiscalCompetenceKey,
  monthlyFiscalBase,
  type FiscalEntry,
} from "./base";
import {
  estimateIbsCbs,
  estimateSimplesAnexoIV,
  parseBrackets,
  rbt12Window,
  reserveEstimate,
  ruleForPeriod,
  TaxRuleError,
  type TaxRuleLike,
} from "./simples";
import type {
  CloseAssessmentInput,
  CreateTaxProfileInput,
  MarkPreviouslyTaxedInput,
  SaveAssessmentInput,
} from "./validation";

export const SIMPLES_RULE_CODE = "simples_anexo_iv";

const day = (key: string) => startOfDateOnlyDay(key.slice(0, 10));
const keyOf = (value: Date | null | undefined) =>
  value ? dateOnlyKey(value) : null;
/** Colunas instante (pagamento, liquidação, vencimento): dia civil em São Paulo. */
const instantKey = (value: Date | null | undefined) =>
  value ? saoPauloDateKey(value) : null;
const cents = (value: Prisma.Decimal | number | null | undefined) =>
  value == null ? null : Math.round(decimalToNumber(value) * 100);

/* -------------------------------- perfil -------------------------------- */

export async function activeProfile(tenantId: string, periodMonth: string) {
  const first = day(`${periodMonth}-01`);
  return prisma.tenantTaxProfile.findFirst({
    where: {
      tenantId,
      validFrom: { lte: first },
      OR: [{ validTo: null }, { validTo: { gte: first } }],
    },
    orderBy: { validFrom: "desc" },
  });
}

function profileDTO(p: NonNullable<Awaited<ReturnType<typeof activeProfile>>>) {
  return {
    id: p.id,
    regime: p.regime,
    mode: p.mode,
    uf: p.uf,
    municipality: p.municipality,
    ibsCbsCollection: p.ibsCbsCollection,
    ibsCbsRatePercent: decimalToNumberOrNull(p.ibsCbsRatePercent),
    reservePercent: decimalToNumberOrNull(p.reservePercent),
    art127Eligible: p.art127Eligible,
    art127ConfirmedAt: keyOf(p.art127ConfirmedAt),
    art127ValidFrom: keyOf(p.art127ValidFrom),
    art127ValidTo: keyOf(p.art127ValidTo),
    openedAt: keyOf(p.openedAt),
    priorMonthlyRevenue: (p.priorMonthlyRevenue ?? null) as Record<
      string,
      number
    > | null,
    validFrom: keyOf(p.validFrom)!,
    validTo: keyOf(p.validTo),
  };
}
export type TaxProfileDTO = ReturnType<typeof profileDTO>;

export async function listProfiles(tenantId: string): Promise<TaxProfileDTO[]> {
  const rows = await prisma.tenantTaxProfile.findMany({
    where: { tenantId },
    orderBy: { validFrom: "desc" },
  });
  return rows.map(profileDTO);
}

export async function createProfile(
  tenantId: string,
  input: CreateTaxProfileInput,
  actorId: number,
) {
  return prisma.$transaction(async (tx) => {
    const open = await tx.tenantTaxProfile.findFirst({
      where: { tenantId, validTo: null },
      orderBy: { validFrom: "desc" },
    });
    if (open) {
      if (keyOf(open.validFrom)! >= input.validFrom)
        throw new TaxRuleError(
          "O novo perfil precisa começar depois do perfil vigente.",
          409,
        );
      await tx.tenantTaxProfile.update({
        where: { id: open.id },
        data: { validTo: day(addDays(input.validFrom, -1)) },
      });
    }
    const row = await tx.tenantTaxProfile.create({
      data: {
        tenantId,
        regime: input.regime,
        mode: input.mode,
        uf: input.uf ?? null,
        municipality: input.municipality ?? null,
        ibsCbsCollection: input.ibsCbsCollection,
        ibsCbsRatePercent: input.ibsCbsRatePercent ?? null,
        reservePercent: input.reservePercent ?? null,
        art127Eligible: input.art127Eligible,
        art127ConfirmedAt: input.art127ConfirmedAt
          ? day(input.art127ConfirmedAt)
          : null,
        art127ValidFrom: input.art127ValidFrom
          ? day(input.art127ValidFrom)
          : null,
        art127ValidTo: input.art127ValidTo ? day(input.art127ValidTo) : null,
        openedAt: input.openedAt ? day(input.openedAt) : null,
        priorMonthlyRevenue: input.priorMonthlyRevenue ?? Prisma.DbNull,
        validFrom: day(input.validFrom),
        createdById: actorId,
      },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "CREATE",
        entityType: "TenantTaxProfile",
        entityId: row.id,
        changes: { ...input, closedProfileId: open?.id ?? null },
      },
      tx,
    );
    return profileDTO(row);
  });
}

function addDays(key: string, days: number) {
  const d = new Date(`${key.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* ------------------------------ base fiscal ------------------------------ */

const fiscalSelect = {
  id: true,
  type: true,
  nature: true,
  category: true,
  partnerLawyerId: true,
  partnerPayoutInstallmentId: true,
  amount: true,
  originalAmount: true,
  fiscalStatus: true,
  fiscalCompetenceMonth: true,
  invoiceIssuedAt: true,
  serviceDate: true,
  competenceMonth: true,
  dueDate: true,
  paidAt: true,
  paidAmount: true,
  canceledAt: true,
  agreementInstallment: {
    select: { feeAmount: true, succumbencyFeeAmount: true },
  },
  settlements: {
    where: { kind: "pagamento", reversedAt: null },
    select: { amount: true, settledAt: true },
  },
} satisfies Prisma.FinancialEntrySelect;

type FiscalRow = Prisma.FinancialEntryGetPayload<{
  select: typeof fiscalSelect;
}>;

export function toFiscalEntry(row: FiscalRow): FiscalEntry {
  const amountCents = cents(row.amount)!;
  return {
    id: row.id,
    type: row.type,
    nature: row.nature,
    category: row.category,
    partnerLawyerId: row.partnerLawyerId,
    partnerPayoutInstallmentId: row.partnerPayoutInstallmentId,
    amountCents,
    originalAmountCents: cents(row.originalAmount),
    agreementFeeCents: row.agreementInstallment
      ? cents(row.agreementInstallment.feeAmount)! +
        cents(row.agreementInstallment.succumbencyFeeAmount)!
      : null,
    fiscalStatus: row.fiscalStatus,
    fiscalCompetenceMonth: keyOf(row.fiscalCompetenceMonth),
    invoiceIssuedAt: keyOf(row.invoiceIssuedAt),
    serviceDate: keyOf(row.serviceDate),
    competenceMonth: keyOf(row.competenceMonth),
    dueDate: instantKey(row.dueDate)!,
    canceled: row.canceledAt != null,
    payments: row.settlements.map((s) => ({
      date: instantKey(s.settledAt)!,
      amountCents: cents(s.amount)!,
    })),
    legacyPaid: row.paidAt
      ? {
          date: instantKey(row.paidAt)!,
          amountCents: cents(row.paidAmount) ?? amountCents,
        }
      : null,
  };
}

async function loadFiscalEntries(
  tenantId: string,
  fromMonth: string,
  toMonth: string,
) {
  // Folga de 1 dia nas pontas: instantes perto da meia-noite em São Paulo;
  // o recorte exato por mês é feito em monthlyFiscalBase.
  const range = {
    gte: day(addDays(`${fromMonth}-01`, -1)),
    lt: day(addDays(addMonthsToDateKey(`${toMonth}-01`, 1), 1)),
  };
  const rows = await prisma.financialEntry.findMany({
    where: {
      tenantId,
      type: "receita",
      canceledAt: null,
      OR: [
        { settlements: { some: { settledAt: range } } },
        { paidAt: range },
        { fiscalCompetenceMonth: range },
        { invoiceIssuedAt: range },
        { serviceDate: range },
        { competenceMonth: range },
        { dueDate: range },
      ],
    },
    select: fiscalSelect,
  });
  return rows.map(toFiscalEntry);
}

/* -------------------------------- cálculo -------------------------------- */

export async function computePeriod(tenantId: string, periodMonth: string) {
  const profile = await activeProfile(tenantId, periodMonth);
  if (!profile)
    return {
      status: "sem_perfil" as const,
      periodMonth,
      reason: "Cadastre o perfil tributário do escritório.",
    };

  const window = rbt12Window(periodMonth);
  const entries = await loadFiscalEntries(tenantId, window[0]!, periodMonth);
  const base = monthlyFiscalBase(entries, [...window, periodMonth]);
  const prior = (profile.priorMonthlyRevenue ?? {}) as Record<string, number>;
  const monthly: Record<string, number> = { ...base.byMonth };
  const overridden: string[] = [];
  for (const m of window)
    if (typeof prior[m] === "number") {
      monthly[m] = Math.round(prior[m]! * 100);
      overridden.push(m);
    }
  const revenueCents = monthly[periodMonth] ?? 0;

  let rule: (TaxRuleLike & { id: number }) | null = null;
  let estimatedCents: number | null = null;
  let effectiveRate: number | null = null;
  let rbt12Cents: number | null = null;
  const reasons: string[] = [];
  const details: Record<string, unknown> = {};

  if (profile.mode === "reserva_percentual") {
    estimatedCents = reserveEstimate(
      revenueCents,
      decimalToNumber(profile.reservePercent ?? 0),
    );
  } else if (profile.mode === "estimativa") {
    const rules = await prisma.taxRuleSet.findMany({
      where: { code: SIMPLES_RULE_CODE, status: "publicado" },
    });
    const candidates = rules.map((r) => ({
      id: r.id,
      code: r.code,
      version: r.version,
      status: r.status,
      validFrom: keyOf(r.validFrom)!,
      validTo: keyOf(r.validTo),
      brackets: parseBrackets(r.brackets),
    }));
    rule = ruleForPeriod(candidates, SIMPLES_RULE_CODE, periodMonth);
    const das = estimateSimplesAnexoIV({
      rule,
      periodMonth,
      openedAt: keyOf(profile.openedAt),
      monthlyRevenueCents: monthly,
      revenueCents,
    });
    details.das = das;
    if (das.status === "ok") {
      estimatedCents = das.estimatedCents;
      effectiveRate = das.effectiveRate;
      rbt12Cents = das.rbt12Cents;
    } else reasons.push(das.reason);

    if (
      profile.regime === "simples_iv_ibs_cbs_fora" &&
      profile.ibsCbsCollection === "fora"
    ) {
      const ibsCbs = estimateIbsCbs({
        revenueCents,
        ratePercent: decimalToNumberOrNull(profile.ibsCbsRatePercent),
        art127: {
          eligible: profile.art127Eligible,
          validFrom: keyOf(profile.art127ValidFrom),
          validTo: keyOf(profile.art127ValidTo),
        },
        periodMonth,
      });
      details.ibsCbs = ibsCbs;
      if (ibsCbs.status === "ok" && estimatedCents != null)
        estimatedCents += ibsCbs.estimatedCents;
      else if (ibsCbs.status !== "ok") reasons.push(ibsCbs.reason);
    }
  } else {
    reasons.push("Modo apurado pelo contador: informe o valor apurado.");
  }

  const snapshot = {
    computedAt: new Date().toISOString(),
    profile: profileDTO(profile),
    rule: rule
      ? {
          id: rule.id,
          code: rule.code,
          version: rule.version,
          brackets: rule.brackets,
        }
      : null,
    monthlyBaseCents: monthly,
    overriddenMonths: overridden,
    transitionEntryIds: base.transitionEntryIds,
    revenueCents,
    details,
    reasons,
  };

  return {
    status: "ok" as const,
    periodMonth,
    profileId: profile.id,
    ruleSetId: rule?.id ?? null,
    mode: profile.mode,
    regime: profile.regime,
    revenue: revenueCents / 100,
    rbt12: rbt12Cents == null ? null : rbt12Cents / 100,
    effectiveRate,
    estimated: estimatedCents == null ? null : estimatedCents / 100,
    reasons,
    transitionEntryIds: base.transitionEntryIds,
    snapshot,
  };
}

/* ------------------------------- apuração ------------------------------- */

function assessmentDTO(row: Prisma.TaxPeriodAssessmentGetPayload<object>) {
  return {
    id: row.id,
    periodMonth: keyOf(row.periodMonth)!.slice(0, 7),
    mode: row.mode,
    status: row.status,
    revenueBase: decimalToNumber(row.revenueBase),
    rbt12: decimalToNumberOrNull(row.rbt12),
    effectiveRate: decimalToNumberOrNull(row.effectiveRate),
    estimatedAmount: decimalToNumberOrNull(row.estimatedAmount),
    assessedAmount: decimalToNumberOrNull(row.assessedAmount),
    dueDate: keyOf(row.dueDate),
    paymentEntryId: row.paymentEntryId,
    closedAt: row.closedAt?.toISOString() ?? null,
    reopenReason: row.reopenReason,
    reasons: ((row.snapshot as { reasons?: string[] } | null)?.reasons ??
      []) as string[],
  };
}
export type AssessmentDTO = ReturnType<typeof assessmentDTO>;

async function findAssessment(tenantId: string, periodMonth: string) {
  return prisma.taxPeriodAssessment.findUnique({
    where: {
      tenantId_periodMonth: { tenantId, periodMonth: day(`${periodMonth}-01`) },
    },
  });
}

/** Apuração do mês com `FOR UPDATE` (null se ainda não gravada). */
async function lockAssessment(
  tx: Prisma.TransactionClient,
  tenantId: string,
  periodMonth: string,
) {
  const [locked] = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM "TaxPeriodAssessment"
    WHERE "tenantId" = ${tenantId} AND "periodMonth" = ${day(`${periodMonth}-01`)}
    FOR UPDATE`;
  return locked
    ? tx.taxPeriodAssessment.findUniqueOrThrow({ where: { id: locked.id } })
    : null;
}

export async function getAssessment(
  tenantId: string,
  periodMonth: string,
): Promise<AssessmentDTO | null> {
  const row = await findAssessment(tenantId, periodMonth);
  return row ? assessmentDTO(row) : null;
}

/** Prévia para a tela: sem o snapshot completo (fica só na apuração gravada). */
export async function previewPeriod(tenantId: string, periodMonth: string) {
  const result = await computePeriod(tenantId, periodMonth);
  if (result.status !== "ok") return result;
  const { snapshot: _snapshot, ...preview } = result;
  return preview;
}
export type PeriodPreview = Awaited<ReturnType<typeof previewPeriod>>;

export async function listAssessments(
  tenantId: string,
  year: string,
): Promise<AssessmentDTO[]> {
  const rows = await prisma.taxPeriodAssessment.findMany({
    where: {
      tenantId,
      periodMonth: { gte: day(`${year}-01-01`), lte: day(`${year}-12-01`) },
    },
    orderBy: { periodMonth: "asc" },
  });
  return rows.map(assessmentDTO);
}

/** Recalcula e grava (só aberta). Fechada: 409, nada muda. */
export async function saveAssessment(
  tenantId: string,
  periodMonth: string,
  input: SaveAssessmentInput,
  actorId: number,
): Promise<AssessmentDTO> {
  const existing = await findAssessment(tenantId, periodMonth);
  if (existing?.status === "fechado")
    throw new TaxRuleError(
      "Apuração fechada não é recalculada. Reabra para alterar.",
      409,
    );
  const computed = await computePeriod(tenantId, periodMonth);
  if (computed.status !== "ok") throw new TaxRuleError(computed.reason, 409);

  const data = {
    profileId: computed.profileId,
    ruleSetId: computed.ruleSetId,
    mode: computed.mode,
    snapshot: computed.snapshot as unknown as Prisma.InputJsonValue,
    revenueBase: computed.revenue,
    rbt12: computed.rbt12,
    effectiveRate: computed.effectiveRate,
    estimatedAmount: computed.estimated,
    assessedAmount:
      input.assessedAmount === undefined
        ? (existing?.assessedAmount ?? null)
        : input.assessedAmount,
    dueDate:
      input.dueDate === undefined
        ? (existing?.dueDate ?? null)
        : input.dueDate
          ? day(input.dueDate)
          : null,
  };
  return prisma.$transaction(async (tx) => {
    // Relê sob lock: um fechamento concorrente não pode ser sobrescrito.
    const locked = await lockAssessment(tx, tenantId, periodMonth);
    if (locked?.status === "fechado")
      throw new TaxRuleError(
        "Apuração fechada não é recalculada. Reabra para alterar.",
        409,
      );
    const row = await tx.taxPeriodAssessment.upsert({
      where: {
        tenantId_periodMonth: {
          tenantId,
          periodMonth: day(`${periodMonth}-01`),
        },
      },
      create: { tenantId, periodMonth: day(`${periodMonth}-01`), ...data },
      update: data,
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: existing ? "UPDATE" : "CREATE",
        entityType: "TaxPeriodAssessment",
        entityId: row.id,
        changes: {
          periodMonth,
          estimated: computed.estimated,
          assessedAmount:
            data.assessedAmount == null
              ? null
              : decimalToNumber(data.assessedAmount),
          ruleSetId: computed.ruleSetId,
        },
      },
      tx,
    );
    return assessmentDTO(row);
  });
}

/** Fecha a apuração; opcionalmente gera o título de pagamento (`imposto`)
 * com o valor apurado ou, sem ele, o estimado. */
export async function closeAssessment(
  tenantId: string,
  periodMonth: string,
  input: CloseAssessmentInput,
  actorId: number,
): Promise<AssessmentDTO> {
  return prisma.$transaction(async (tx) => {
    const row = await lockAssessment(tx, tenantId, periodMonth);
    if (!row)
      throw new TaxRuleError(
        "Calcule e salve a apuração antes de fechar.",
        404,
      );
    if (row.status === "fechado")
      throw new TaxRuleError("Apuração já fechada.", 409);

    const amount =
      decimalToNumberOrNull(row.assessedAmount) ??
      decimalToNumberOrNull(row.estimatedAmount);
    const dueKey =
      input.dueDate ?? keyOf(row.dueDate) ?? defaultGuideDueDate(periodMonth);
    let paymentEntryId = row.paymentEntryId;
    if (input.createPaymentEntry && !paymentEntryId) {
      if (!amount || amount <= 0)
        throw new TaxRuleError(
          "Sem valor apurado ou estimado para gerar o título.",
        );
      const entry = await tx.financialEntry.create({
        data: {
          tenantId,
          type: "despesa",
          description: `Impostos ${periodMonth.slice(5, 7)}/${periodMonth.slice(0, 4)}${row.assessedAmount != null ? "" : " (estimado)"}`,
          amount,
          dueDate: parseBrazilDate(dueKey),
          category: "impostos",
          nature: "imposto",
          competenceMonth: day(`${periodMonth}-01`),
          createdById: actorId,
        },
        select: { id: true },
      });
      paymentEntryId = entry.id;
    }
    const updated = await tx.taxPeriodAssessment.update({
      where: { id: row.id },
      data: {
        status: "fechado",
        closedAt: new Date(),
        closedById: actorId,
        dueDate: day(dueKey),
        paymentEntryId,
      },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "UPDATE",
        entityType: "TaxPeriodAssessment",
        entityId: row.id,
        changes: { action: "fechar", periodMonth, amount, paymentEntryId },
      },
      tx,
    );
    return assessmentDTO(updated);
  });
}

export async function reopenAssessment(
  tenantId: string,
  periodMonth: string,
  reason: string,
  actorId: number,
): Promise<AssessmentDTO> {
  return prisma.$transaction(async (tx) => {
    const row = await lockAssessment(tx, tenantId, periodMonth);
    if (!row) throw new TaxRuleError("Apuração não encontrada.", 404);
    if (row.status !== "fechado")
      throw new TaxRuleError("Apuração já está aberta.", 409);
    const updated = await tx.taxPeriodAssessment.update({
      where: { id: row.id },
      data: {
        status: "aberto",
        closedAt: null,
        closedById: null,
        reopenReason: reason,
      },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "UPDATE",
        entityType: "TaxPeriodAssessment",
        entityId: row.id,
        changes: {
          action: "reabrir",
          periodMonth,
          reason,
          closedAt: row.closedAt?.toISOString() ?? null,
        },
      },
      tx,
    );
    return assessmentDTO(updated);
  });
}

/* ------------------------- transição 2026 → 2027 ------------------------- */

export async function transitionCandidates(tenantId: string) {
  const rows = await prisma.financialEntry.findMany({
    where: {
      tenantId,
      type: "receita",
      canceledAt: null,
      dueDate: { lt: day("2028-01-01") },
      OR: [
        { paidAt: null },
        { paidAt: { gte: day(`${COMPETENCE_START}-01`) } },
        { fiscalStatus: "tributado_anteriormente" },
      ],
    },
    select: { ...fiscalSelect, description: true },
    orderBy: { dueDate: "asc" },
    take: 1000,
  });
  return rows
    .map((row) => ({ row, fiscal: toFiscalEntry(row) }))
    .filter(
      ({ fiscal }) =>
        fiscal.fiscalStatus !== "nao_aplicavel" &&
        fiscalCompetenceKey(fiscal) < COMPETENCE_START,
    )
    .map(({ row, fiscal }) => ({
      id: row.id,
      description: row.description,
      dueDate: fiscal.dueDate,
      competence: fiscalCompetenceKey(fiscal),
      amount: decimalToNumber(row.amount),
      officeAmount:
        (fiscal.agreementFeeCents ??
          fiscal.originalAmountCents ??
          fiscal.amountCents) / 100,
      previouslyTaxed: fiscal.fiscalStatus === "tributado_anteriormente",
    }));
}

export async function markPreviouslyTaxed(
  tenantId: string,
  input: MarkPreviouslyTaxedInput,
  actorId: number,
) {
  const ids = [...new Set(input.entryIds)];
  return prisma.$transaction(async (tx) => {
    const found = await tx.financialEntry.findMany({
      where: { id: { in: ids }, tenantId, type: "receita", canceledAt: null },
      select: { id: true, fiscalStatus: true },
    });
    if (found.length !== ids.length)
      throw new TaxRuleError(
        "Algum lançamento não foi encontrado neste escritório.",
        404,
      );
    const result = await tx.financialEntry.updateMany({
      where: {
        id: { in: ids },
        tenantId,
        ...(input.undo ? { fiscalStatus: "tributado_anteriormente" } : {}),
      },
      data: { fiscalStatus: input.undo ? null : "tributado_anteriormente" },
    });
    await recordAudit(
      {
        actorId,
        tenantId,
        action: "UPDATE",
        entityType: "FinancialEntry",
        entityId: "lote-tributado-anteriormente",
        changes: {
          action: input.undo
            ? "desmarcar_tributado_anteriormente"
            : "marcar_tributado_anteriormente",
          entryIds: ids,
          before: found.map((f) => ({
            id: f.id,
            fiscalStatus: f.fiscalStatus,
          })),
          accountantConfirmation: true,
        },
      },
      tx,
    );
    return { updated: result.count };
  });
}
