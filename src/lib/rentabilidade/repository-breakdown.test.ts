import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  financialEntry: { findMany: vi.fn() },
  process: { findMany: vi.fn() },
  client: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { getProfitabilityBreakdown } from "./repository";
import { resolveRentabilidadePeriod } from "./period";

const range = resolveRentabilidadePeriod({ kind: "year", year: 2027 });
const TENANT = "tenant-teste";
const PAID_AT = new Date("2027-03-10T15:00:00.000Z");

const row = (over: Record<string, unknown>) => ({
  amount: 1000,
  paidAmount: null,
  paidAt: PAID_AT,
  category: null,
  clientId: null,
  processId: null,
  nature: null,
  partnerLawyerId: null,
  partnerPayoutInstallmentId: null,
  agreementInstallment: null,
  ...over,
});

const receitas = [
  row({
    amount: 6000,
    category: "honorarios_contratuais",
    clientId: 1,
    processId: 10,
  }),
  row({ amount: 2000, category: "consulta", clientId: 2 }),
  row({ amount: 2000, category: "honorarios_contratuais" }),
  // aporte do sócio: fora do resultado, nunca é receita
  row({ amount: 50000, nature: "aporte_socio" }),
];
const despesas = [
  row({
    amount: 1000,
    category: "custas_processuais",
    clientId: 1,
    processId: 10,
  }),
  row({ amount: 3000, category: "aluguel" }),
  row({ amount: 1000, nature: "pro_labore" }),
  // distribuição de lucro: fora do resultado, nunca é custo nem pool
  row({ amount: 9000, nature: "distribuicao_lucro" }),
];

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.financialEntry.findMany.mockImplementation(
    async ({ where }: { where: { type: string } }) =>
      where.type === "receita" ? receitas : despesas,
  );
  prismaMock.process.findMany.mockResolvedValue([
    {
      id: 10,
      processNumber: null,
      internalNumber: "INT-1",
      area: "trabalhista",
      contractId: 3,
      clientId: 1,
      responsibleLawyerId: 5,
      responsibleLawyer: { name: "Dra. Teste" },
    },
  ]);
  prismaMock.client.findMany.mockResolvedValue([
    { id: 1, name: "Cliente A" },
    { id: 2, name: "Cliente B" },
  ]);
});

describe("getProfitabilityBreakdown", () => {
  it("margem direta por cliente, ignorando aporte e distribuição", async () => {
    const b = await getProfitabilityBreakdown(
      range,
      {},
      TENANT,
      "cliente",
      false,
    );
    expect(b.rows.find((r) => r.key === "c1")).toMatchObject({
      revenue: 6000,
      directCost: 1000,
      directMargin: 5000,
    });
    expect(b.rows.find((r) => r.key === "c2")).toMatchObject({
      revenue: 2000,
      directCost: 0,
    });
    expect(b.totals.revenue).toBe(10000);
    expect(b.allocation).toBeNull();
  });

  it("rateio: pool só com despesas do resultado sem vínculo, base = receita total", async () => {
    const b = await getProfitabilityBreakdown(
      range,
      {},
      TENANT,
      "tipo_servico",
      true,
    );
    expect(b.allocation).toMatchObject({
      basis: 10000,
      pool: 4000,
      poolByBucket: { operating_expense: 3000, pro_labore: 1000 },
    });
    const contencioso = b.rows.find((r) => r.key === "contencioso")!;
    expect(contencioso.allocated).toBe(2400);
    expect(contencioso.resultAfterAllocation).toBe(2600);
  });

  it("com filtro, pool e base vêm do escritório inteiro", async () => {
    await getProfitabilityBreakdown(
      range,
      { clientId: 1 },
      TENANT,
      "area",
      true,
    );
    const calls = prismaMock.financialEntry.findMany.mock.calls.map(
      (c) => c[0].where,
    );
    expect(calls.some((w) => w.clientId === 1)).toBe(true);
    expect(
      calls.some((w) => w.clientId === undefined && w.process === undefined),
    ).toBe(true);
    expect(calls.every((w) => w.tenantId === TENANT)).toBe(true);
  });

  it("processos e clientes buscados só no tenant", async () => {
    await getProfitabilityBreakdown(range, {}, TENANT, "responsavel", false);
    expect(prismaMock.process.findMany.mock.calls[0]![0].where.tenantId).toBe(
      TENANT,
    );
    expect(prismaMock.client.findMany.mock.calls[0]![0].where.tenantId).toBe(
      TENANT,
    );
  });
});
