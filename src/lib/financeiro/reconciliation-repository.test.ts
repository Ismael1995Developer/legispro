import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  collectReconciliation,
  type SchemaState,
} from "./reconciliation-repository";

function fakeDb() {
  const fn = () => vi.fn().mockResolvedValue([]);
  return {
    financialEntry: { findMany: fn() },
    agreementInstallment: { findMany: fn() },
    agreement: { findMany: fn() },
    financialSettlement: { groupBy: fn(), findMany: fn() },
    proLaboreEvent: { findMany: fn() },
    profitDistribution: { findMany: fn() },
    taxPeriodAssessment: { findMany: fn() },
  };
}

const before: SchemaState = {
  tables: new Set(["FinancialEntry"]),
  entryColumns: new Set(["id", "amount"]),
};
const after: SchemaState = {
  tables: new Set([
    "FinancialEntry",
    "FinancialSettlement",
    "ProLaboreEvent",
    "ProfitDistribution",
    "TaxPeriodAssessment",
  ]),
  entryColumns: new Set(["id", "amount", "nature"]),
};

describe("collectReconciliation", () => {
  it("antes da migration: não consulta tabelas nem colunas que ainda não existem", async () => {
    const db = fakeDb();
    const report = await collectReconciliation(
      db as unknown as PrismaClient,
      "t1",
      before,
    );
    expect(db.financialSettlement.groupBy).not.toHaveBeenCalled();
    expect(db.proLaboreEvent.findMany).not.toHaveBeenCalled();
    expect(db.taxPeriodAssessment.findMany).not.toHaveBeenCalled();
    expect(db.financialEntry.findMany.mock.calls[0]![0].select.nature).toBe(
      false,
    );
    expect(report.schema).toEqual({
      missingTables: [
        "FinancialSettlement",
        "ProLaboreEvent",
        "ProfitDistribution",
        "TaxPeriodAssessment",
      ],
      natureColumn: false,
    });
  });

  it("depois: confere vínculos com lançamento de outro escritório, tudo filtrado pelo tenant", async () => {
    const db = fakeDb();
    db.financialSettlement.findMany.mockResolvedValue([{ id: 9 }]);
    const report = await collectReconciliation(
      db as unknown as PrismaClient,
      "t1",
      after,
    );
    expect(report.anomalies.crossTenantLinks).toEqual(["liquidacao:9"]);
    expect(report.schema.missingTables).toEqual([]);
    const wheres = [
      db.financialEntry.findMany,
      db.financialSettlement.findMany,
      db.proLaboreEvent.findMany,
      db.profitDistribution.findMany,
      db.taxPeriodAssessment.findMany,
    ].flatMap((m) => m.mock.calls.map((c) => c[0].where));
    expect(wheres.every((w) => w.tenantId === "t1")).toBe(true);
  });
});
