/**
 * Coleta somente leitura para a reconciliação financeira de um escritório.
 * Usada pelo script `scripts/financeiro-reconciliar.ts` antes e depois de
 * cada migration do financeiro.
 *
 * Roda nos dois lados da migration: confere no banco quais tabelas e
 * colunas novas já existem e só consulta o que existe (antes da migration
 * não há `nature`, liquidações, sócios nem apuração).
 */
import type { PrismaClient } from "@prisma/client";
import { decimalToNumber, decimalToNumberOrNull } from "@/lib/money";
import {
  buildReconciliationReport,
  toCents,
  type ReconReport,
} from "./reconciliation";

/** Tabelas criadas pelas migrations do financeiro 2027. */
export const FINANCE_2027_TABLES = [
  "FinancialSettlement",
  "ProLaboreEvent",
  "ProfitDistribution",
  "TaxPeriodAssessment",
] as const;

export interface SchemaState {
  tables: ReadonlySet<string>;
  entryColumns: ReadonlySet<string>;
}

export async function readSchemaState(db: PrismaClient): Promise<SchemaState> {
  const [tables, columns] = await Promise.all([
    db.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = current_schema()`,
    db.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'FinancialEntry'`,
  ]);
  return {
    tables: new Set(tables.map((t) => t.table_name)),
    entryColumns: new Set(columns.map((c) => c.column_name)),
  };
}

export type ReconciliationReport = ReconReport & {
  schema: { missingTables: string[]; natureColumn: boolean };
};

export async function collectReconciliation(
  db: PrismaClient,
  tenantId: string,
  schema?: SchemaState,
): Promise<ReconciliationReport> {
  const state = schema ?? (await readSchemaState(db));
  const has = (table: (typeof FINANCE_2027_TABLES)[number]) =>
    state.tables.has(table);
  const natureColumn = state.entryColumns.has("nature");
  const when = <T>(ok: boolean, run: () => Promise<T[]>): Promise<T[]> =>
    ok ? run() : Promise.resolve([]);

  const entryAmount = { select: { amount: true } } as const;
  // Vínculo com lançamento de outro escritório (ou sem escritório).
  const foreign = { OR: [{ tenantId: null }, { NOT: { tenantId } }] };

  const [
    entries,
    installments,
    orphanAgreements,
    settlements,
    proLaboreEvents,
    distributions,
    foreignSettlements,
    foreignProLabore,
    foreignDistributions,
    foreignTaxPayments,
  ] = await Promise.all([
    db.financialEntry.findMany({
      where: { tenantId },
      select: {
        id: true,
        tenantId: true,
        type: true,
        nature: natureColumn,
        category: true,
        amount: true,
        paidAmount: true,
        paidAt: true,
        canceledAt: true,
        partnerLawyerId: true,
        partnerPayoutInstallmentId: true,
      },
    }),
    db.agreementInstallment.findMany({
      where: { agreement: { tenantId } },
      select: {
        financialEntryId: true,
        baseAmount: true,
        adjustmentAmount: true,
        discountAmount: true,
        financialEntry: { select: { amount: true } },
      },
    }),
    db.agreement.findMany({
      where: { tenantId, installments: { none: {} } },
      select: { id: true },
    }),
    has("FinancialSettlement")
      ? db.financialSettlement.groupBy({
          by: ["financialEntryId"],
          where: { tenantId, reversedAt: null, kind: "pagamento" },
          _sum: { amount: true },
        })
      : Promise.resolve(null),
    when(has("ProLaboreEvent"), () =>
      db.proLaboreEvent.findMany({
        where: { tenantId },
        select: {
          id: true,
          grossAmount: true,
          netAmount: true,
          inssWithheld: true,
          irrfWithheld: true,
          employerCharge: true,
          netEntry: entryAmount,
          inssEntry: entryAmount,
          irrfEntry: entryAmount,
          employerEntry: entryAmount,
        },
      }),
    ),
    when(has("ProfitDistribution"), () =>
      db.profitDistribution.findMany({
        where: { tenantId },
        select: {
          id: true,
          amount: true,
          financialEntry: { select: { amount: true, nature: true } },
        },
      }),
    ),
    when(has("FinancialSettlement"), () =>
      db.financialSettlement.findMany({
        where: { tenantId, financialEntry: foreign },
        select: { id: true },
      }),
    ),
    when(has("ProLaboreEvent"), () =>
      db.proLaboreEvent.findMany({
        where: {
          tenantId,
          OR: [
            { netEntry: foreign },
            { inssEntry: foreign },
            { irrfEntry: foreign },
            { employerEntry: foreign },
          ],
        },
        select: { id: true },
      }),
    ),
    when(has("ProfitDistribution"), () =>
      db.profitDistribution.findMany({
        where: { tenantId, financialEntry: foreign },
        select: { id: true },
      }),
    ),
    when(has("TaxPeriodAssessment"), () =>
      db.taxPeriodAssessment.findMany({
        where: { tenantId, paymentEntry: foreign },
        select: { id: true },
      }),
    ),
  ]);

  const cents = (value: Parameters<typeof decimalToNumber>[0]) =>
    toCents(decimalToNumber(value));
  const entryCents = (
    entry: { amount: Parameters<typeof decimalToNumber>[0] } | null,
  ) => (entry ? cents(entry.amount) : null);

  // Sem a tabela de liquidações (antes da Fase 4) não há o que conferir;
  // com a tabela, título pago sem liquidação é divergência (backfill pendente).
  const settledCentsByEntry = settlements
    ? new Map(
        settlements.map((s) => [s.financialEntryId, cents(s._sum.amount)]),
      )
    : undefined;

  const report = buildReconciliationReport({
    entries: entries.map((e) => ({
      ...e,
      nature: "nature" in e ? (e.nature as string | null) : null,
      amount: decimalToNumber(e.amount),
      paidAmount: decimalToNumberOrNull(e.paidAmount),
    })),
    installments: installments.map((i) => ({
      financialEntryId: i.financialEntryId,
      baseAmount: decimalToNumber(i.baseAmount),
      adjustmentAmount: decimalToNumber(i.adjustmentAmount),
      discountAmount: decimalToNumber(i.discountAmount),
      entryAmount: decimalToNumber(i.financialEntry.amount),
    })),
    agreementIdsWithoutInstallments: orphanAgreements.map((a) => a.id),
    settledCentsByEntry,
    proLaboreEvents: proLaboreEvents.map((e) => ({
      id: e.id,
      grossCents: cents(e.grossAmount),
      netCents: cents(e.netAmount),
      inssCents: cents(e.inssWithheld),
      irrfCents: cents(e.irrfWithheld),
      employerCents: cents(e.employerCharge),
      entries: {
        net: entryCents(e.netEntry),
        inss: entryCents(e.inssEntry),
        irrf: entryCents(e.irrfEntry),
        employer: entryCents(e.employerEntry),
      },
    })),
    distributions: distributions.map((d) => ({
      id: d.id,
      amountCents: cents(d.amount),
      entryAmountCents: cents(d.financialEntry.amount),
      entryNature: d.financialEntry.nature,
    })),
    crossTenantLinks: [
      ...foreignSettlements.map((s) => `liquidacao:${s.id}`),
      ...foreignProLabore.map((e) => `prolabore:${e.id}`),
      ...foreignDistributions.map((d) => `distribuicao:${d.id}`),
      ...foreignTaxPayments.map((t) => `apuracao:${t.id}`),
    ],
  });

  return {
    ...report,
    schema: {
      missingTables: FINANCE_2027_TABLES.filter((t) => !has(t)),
      natureColumn,
    },
  };
}
