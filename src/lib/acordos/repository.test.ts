import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const agreementInstallment = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { agreementInstallment },
}));

import { listAgreements } from "./repository";
import { agreementFiltersSchema } from "./validation";

function filters(overrides: Record<string, unknown> = {}) {
  return agreementFiltersSchema.parse({ page: "1", ...overrides });
}

/** As duas chamadas a `findMany` (linhas paginadas x totais do período) só se
 * distinguem pelo shape do `select`/`include` — o cálculo de indicadores usa
 * `select: { financialEntry: true }`. */
function totalsWhereFromCalls() {
  const call = agreementInstallment.findMany.mock.calls.find(
    ([args]) => args?.select?.financialEntry === true,
  );
  return call?.[0].where;
}

describe("listAgreements — período global dos indicadores", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    agreementInstallment.count.mockResolvedValue(0);
    agreementInstallment.findMany.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sem período informado, usa o mês corrente (São Paulo)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-15T12:00:00-03:00"));

    const result = await listAgreements(filters());

    expect(result.period).toEqual({ month: 8, year: 2026 });
    expect(totalsWhereFromCalls()).toEqual({
      agreement: {},
      financialEntry: {
        dueDate: {
          gte: new Date("2026-08-01T00:00:00-03:00"),
          lt: new Date("2026-09-01T00:00:00-03:00"),
        },
      },
    });
  });

  it("com periodYear e sem periodMonth, usa o ano inteiro", async () => {
    const result = await listAgreements(filters({ periodYear: "2025" }));

    expect(result.period).toEqual({ month: null, year: 2025 });
    expect(totalsWhereFromCalls()).toEqual({
      agreement: {},
      financialEntry: {
        dueDate: {
          gte: new Date("2025-01-01T00:00:00-03:00"),
          lt: new Date("2026-01-01T00:00:00-03:00"),
        },
      },
    });
  });

  it("ignora status/busca/vencimento da tabela ao calcular os indicadores — só clientId/processId escopam", async () => {
    await listAgreements(
      filters({
        status: "atrasado",
        q: "joão",
        from: "2026-01-01",
        to: "2026-01-31",
        clientId: "42",
        periodMonth: "3",
        periodYear: "2026",
      }),
    );

    expect(totalsWhereFromCalls()).toEqual({
      agreement: { clientId: 42 },
      financialEntry: {
        dueDate: {
          gte: new Date("2026-03-01T00:00:00-03:00"),
          lt: new Date("2026-04-01T00:00:00-03:00"),
        },
      },
    });
  });

  it("ordena por cliente A-Z por padrão", async () => {
    await listAgreements(filters());

    const rowsCall = agreementInstallment.findMany.mock.calls.find(
      ([args]) => args?.include,
    );
    expect(rowsCall?.[0].orderBy).toEqual([
      { agreement: { client: { name: "asc" } } },
    ]);
  });

  it("ordena por número do acordo quando solicitado", async () => {
    await listAgreements(
      filters({ sort: "agreementNumber", direction: "desc" }),
    );

    const rowsCall = agreementInstallment.findMany.mock.calls.find(
      ([args]) => args?.include,
    );
    expect(rowsCall?.[0].orderBy).toEqual([
      { agreement: { agreementNumber: "desc" } },
    ]);
  });
});
