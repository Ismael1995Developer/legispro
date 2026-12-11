/**
 * Reconciliação financeira por escritório (somente leitura). Gera totais em
 * centavos por natureza e uma lista de anomalias para comparar antes e depois
 * de cada migration do financeiro. Não devolve nome, descrição nem documento:
 * só ids, contagens e valores.
 */
import { resolveEntryNature, type EntryNature } from "./nature";

export interface ReconEntry {
  id: number;
  tenantId: string | null;
  type: string;
  nature?: string | null;
  category: string | null;
  amount: number;
  paidAmount: number | null;
  paidAt: Date | null;
  canceledAt: Date | null;
  partnerLawyerId: number | null;
  partnerPayoutInstallmentId: number | null;
}

export interface ReconInstallment {
  financialEntryId: number;
  baseAmount: number;
  adjustmentAmount: number;
  discountAmount: number;
  entryAmount: number;
}

/** Evento de pró-labore com os valores (centavos) dos títulos gerados;
 * `null` = título inexistente. */
export interface ReconProLabore {
  id: number;
  grossCents: number;
  netCents: number;
  inssCents: number;
  irrfCents: number;
  employerCents: number;
  entries: {
    net: number | null;
    inss: number | null;
    irrf: number | null;
    employer: number | null;
  };
}

export interface ReconDistribution {
  id: number;
  amountCents: number;
  entryAmountCents: number;
  entryNature: string | null;
}

export interface ReconInput {
  entries: readonly ReconEntry[];
  installments: readonly ReconInstallment[];
  agreementIdsWithoutInstallments: readonly number[];
  /** Soma das liquidações por lançamento (centavos), quando já existirem. */
  settledCentsByEntry?: ReadonlyMap<number, number>;
  proLaboreEvents?: readonly ReconProLabore[];
  distributions?: readonly ReconDistribution[];
  /** Vínculos que apontam para lançamento de outro escritório ("tipo:id"). */
  crossTenantLinks?: readonly string[];
}

export interface NatureTotals {
  count: number;
  amountCents: number;
  paidCents: number;
}

export interface ReconReport {
  entries: number;
  canceled: number;
  byNature: Partial<Record<EntryNature, NatureTotals>>;
  paidRevenueCents: number;
  paidExpenseCents: number;
  anomalies: {
    entriesWithoutTenant: number[];
    agreementsWithoutInstallments: number[];
    installmentAmountMismatch: number[];
    paidAboveAmount: number[];
    paidWithoutDate: number[];
    settlementMismatch: number[];
    proLaboreMismatch: number[];
    distributionMismatch: number[];
    crossTenantLinks: string[];
  };
}

/** Bruto = líquido + INSS + IRRF, e cada título com o valor do evento
 * (retenção zero não gera título). */
function proLaboreConsistent(e: ReconProLabore): boolean {
  if (e.grossCents !== e.netCents + e.inssCents + e.irrfCents) return false;
  const matches = (expected: number, entry: number | null) =>
    expected === 0 ? entry === null || entry === 0 : entry === expected;
  return (
    matches(e.netCents, e.entries.net) &&
    matches(e.inssCents, e.entries.inss) &&
    matches(e.irrfCents, e.entries.irrf) &&
    matches(e.employerCents, e.entries.employer)
  );
}

export function toCents(value: number): number {
  return Math.round(value * 100);
}

function paidValue(entry: ReconEntry): number {
  if (!entry.paidAt) return 0;
  return entry.paidAmount ?? entry.amount;
}

export function buildReconciliationReport(input: ReconInput): ReconReport {
  const report: ReconReport = {
    entries: input.entries.length,
    canceled: 0,
    byNature: {},
    paidRevenueCents: 0,
    paidExpenseCents: 0,
    anomalies: {
      entriesWithoutTenant: [],
      agreementsWithoutInstallments: [...input.agreementIdsWithoutInstallments],
      installmentAmountMismatch: [],
      paidAboveAmount: [],
      paidWithoutDate: [],
      settlementMismatch: [],
      proLaboreMismatch: (input.proLaboreEvents ?? [])
        .filter((e) => !proLaboreConsistent(e))
        .map((e) => e.id),
      distributionMismatch: (input.distributions ?? [])
        .filter(
          (d) =>
            d.amountCents !== d.entryAmountCents ||
            d.entryNature !== "distribuicao_lucro",
        )
        .map((d) => d.id),
      crossTenantLinks: [...(input.crossTenantLinks ?? [])],
    },
  };

  for (const entry of input.entries) {
    if (!entry.tenantId) report.anomalies.entriesWithoutTenant.push(entry.id);
    if (entry.canceledAt) {
      report.canceled += 1;
      continue;
    }
    const nature = resolveEntryNature(entry);
    const totals = (report.byNature[nature] ??= {
      count: 0,
      amountCents: 0,
      paidCents: 0,
    });
    const paidCents = toCents(paidValue(entry));
    totals.count += 1;
    totals.amountCents += toCents(entry.amount);
    totals.paidCents += paidCents;
    if (entry.type === "receita") report.paidRevenueCents += paidCents;
    else report.paidExpenseCents += paidCents;

    if (entry.paidAmount != null && !entry.paidAt) {
      report.anomalies.paidWithoutDate.push(entry.id);
    }
    if (paidCents > toCents(entry.amount)) {
      report.anomalies.paidAboveAmount.push(entry.id);
    }
    const settled = input.settledCentsByEntry?.get(entry.id);
    if (input.settledCentsByEntry && (settled ?? 0) !== paidCents) {
      report.anomalies.settlementMismatch.push(entry.id);
    }
  }

  for (const inst of input.installments) {
    const expected =
      toCents(inst.baseAmount) +
      toCents(inst.adjustmentAmount) -
      toCents(inst.discountAmount);
    if (expected !== toCents(inst.entryAmount)) {
      report.anomalies.installmentAmountMismatch.push(inst.financialEntryId);
    }
  }

  return report;
}

/** Diferenças entre dois relatórios (antes x depois de uma migration). */
export function diffReconciliation(
  before: ReconReport,
  after: ReconReport,
): string[] {
  const diffs: string[] = [];
  if (before.entries !== after.entries) {
    diffs.push(`lançamentos: ${before.entries} -> ${after.entries}`);
  }
  if (before.paidRevenueCents !== after.paidRevenueCents) {
    diffs.push(
      `receita paga (centavos): ${before.paidRevenueCents} -> ${after.paidRevenueCents}`,
    );
  }
  if (before.paidExpenseCents !== after.paidExpenseCents) {
    diffs.push(
      `despesa paga (centavos): ${before.paidExpenseCents} -> ${after.paidExpenseCents}`,
    );
  }
  const natures = new Set([
    ...Object.keys(before.byNature),
    ...Object.keys(after.byNature),
  ]) as Set<EntryNature>;
  for (const nature of [...natures].sort()) {
    const b = before.byNature[nature] ?? {
      count: 0,
      amountCents: 0,
      paidCents: 0,
    };
    const a = after.byNature[nature] ?? {
      count: 0,
      amountCents: 0,
      paidCents: 0,
    };
    if (
      b.count !== a.count ||
      b.amountCents !== a.amountCents ||
      b.paidCents !== a.paidCents
    )
      diffs.push(
        `natureza ${nature}: ${b.count}/${b.amountCents}/${b.paidCents} -> ${a.count}/${a.amountCents}/${a.paidCents} (qtd/valor/pago)`,
      );
  }
  const anomalyKeys = Object.keys(
    after.anomalies,
  ) as (keyof ReconReport["anomalies"])[];
  for (const key of anomalyKeys) {
    const b = before.anomalies[key]?.length ?? 0;
    const a = after.anomalies[key].length;
    if (a > b) diffs.push(`anomalia ${key}: ${b} -> ${a}`);
  }
  return diffs;
}

/** Diferenças por escritório entre duas saídas do script (antes/depois). */
export function diffReconciliationRuns(
  before: { tenants: Record<string, ReconReport> },
  after: { tenants: Record<string, ReconReport> },
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const ids = new Set([
    ...Object.keys(before.tenants),
    ...Object.keys(after.tenants),
  ]);
  for (const id of [...ids].sort()) {
    const b = before.tenants[id];
    const a = after.tenants[id];
    const diffs = !b
      ? ["escritório novo na saída depois"]
      : !a
        ? ["escritório ausente na saída depois"]
        : diffReconciliation(b, a);
    if (diffs.length) out[id] = diffs;
  }
  return out;
}
