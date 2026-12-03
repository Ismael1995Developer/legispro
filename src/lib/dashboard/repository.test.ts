import { beforeEach, describe, expect, it, vi } from "vitest";
import { dashboardPeriods, toDateOnlyRange } from "./date";

const TENANT = "karine";

const financialEntry = vi.hoisted(() => ({
  aggregate: vi.fn(),
  findMany: vi.fn(),
  // `openBalanceWhere()` compara `paidAmount` com a coluna `amount`.
  fields: { amount: { __field: "amount" } },
}));
const dashboardModels = vi.hoisted(() => ({
  client: { count: vi.fn() },
  process: { count: vi.fn() },
  deadline: { count: vi.fn(), findMany: vi.fn() },
  hearing: { count: vi.fn(), findMany: vi.fn() },
  lead: { count: vi.fn(), findMany: vi.fn() },
  booking: { count: vi.fn(), findMany: vi.fn() },
  attendance: { count: vi.fn() },
  legalAction: { count: vi.fn() },
  agreement: { count: vi.fn() },
  entityReminder: { count: vi.fn() },
  agendaEvent: { findMany: vi.fn(), count: vi.fn() },
  // Audiências a confirmar: lidas das comunicações já gravadas.
  courtPublication: { findMany: vi.fn().mockResolvedValue([]) },
}));
const refreshGoogle = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: { financialEntry, ...dashboardModels },
}));
// A leitura do Google tem teste próprio (google-pull); aqui só se confere
// que o Dashboard pede a atualização do escritório certo.
vi.mock("@/lib/agenda/google-pull", () => ({
  refreshGoogleShadowsIfStale: (...args: unknown[]) => refreshGoogle(...args),
}));

import {
  computeDashboardFinance,
  countAgendaEvents,
  getDashboard,
} from "./repository";
import { FULL_ACCESS } from "./access";

describe("computeDashboardFinance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // padrão: nenhum saldo parcial em aberto
    financialEntry.aggregate.mockResolvedValue({
      _sum: { amount: 0, paidAmount: 0 },
    });
  });

  it("separa carteira aberta, pagos no mês, saldo e recebíveis vencidos", async () => {
    financialEntry.findMany
      .mockResolvedValueOnce([{ amount: 1_000, agreementInstallment: null }]) // receitasAbertas (aReceber)
      .mockResolvedValueOnce([
        { amount: 300, paidAmount: 280, agreementInstallment: null },
        { amount: 120, paidAmount: null, agreementInstallment: null },
      ]) // receitasPagas (recebido)
      .mockResolvedValueOnce([{ amount: 90, paidAmount: 80 }]) // despesasPagas
      .mockResolvedValueOnce([{ amount: 250, agreementInstallment: null }]); // vencidas
    financialEntry.aggregate.mockResolvedValueOnce({
      _sum: { amount: 400 },
    }); // aPagar

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    await expect(computeDashboardFinance(periods, TENANT)).resolves.toEqual({
      aReceber: 1_000,
      recebido: 400,
      aPagar: 400,
      saldo: 320,
      vencido: 250,
    });

    expect(financialEntry.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: TENANT,
          type: "receita",
          // Feature-031.3: `paidAt` é dia civil (date-only) — recorte pelo
          // dia, não pela meia-noite de São Paulo.
          paidAt: toDateOnlyRange({
            gte: periods.monthStart,
            lt: periods.nextMonthStart,
          }),
        }),
      }),
    );
    expect(financialEntry.findMany).toHaveBeenNthCalledWith(
      4,
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: TENANT,
          type: "receita",
          dueDate: { lt: periods.todayStart },
        }),
      }),
    );
  });

  it("Fase 1.2C: toda query (findMany + aggregate) é filtrada por tenantId", async () => {
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate.mockResolvedValueOnce({ _sum: { amount: 0 } });

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    await computeDashboardFinance(periods, TENANT);

    for (const call of financialEntry.findMany.mock.calls) {
      expect(call[0].where).toMatchObject({ tenantId: TENANT });
    }
    expect(financialEntry.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: TENANT }),
      }),
    );
  });

  it("parcela de acordo com repasse ao cliente conta só honorários+sucumbência como receita, nunca o valor bruto", async () => {
    financialEntry.findMany
      .mockResolvedValueOnce([
        // aReceber: acordo de R$30.000 com R$9.000 de honorários — receita
        // real é R$9.000, nunca os R$30.000 brutos.
        {
          amount: 30_000,
          agreementInstallment: { feeAmount: 9_000, succumbencyFeeAmount: 0 },
        },
      ])
      .mockResolvedValueOnce([
        // recebido: mesma regra, agora com sucumbência também.
        {
          amount: 30_000,
          paidAmount: 30_000,
          agreementInstallment: {
            feeAmount: 9_000,
            succumbencyFeeAmount: 1_000,
          },
        },
      ])
      .mockResolvedValueOnce([]) // despesasPagas
      .mockResolvedValueOnce([]); // vencidas
    financialEntry.aggregate.mockResolvedValueOnce({ _sum: { amount: 0 } });

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    await expect(computeDashboardFinance(periods, TENANT)).resolves.toEqual({
      aReceber: 9_000,
      recebido: 10_000,
      aPagar: 0,
      saldo: 10_000,
      vencido: 0,
    });
  });
});

describe("getDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    financialEntry.findMany.mockResolvedValue([]);
    dashboardModels.deadline.findMany.mockResolvedValue([]);
    dashboardModels.hearing.findMany.mockResolvedValue([]);
    dashboardModels.lead.findMany.mockResolvedValue([]);
    dashboardModels.booking.findMany.mockResolvedValue([]);
  });

  it("usa as mesmas regras dos módulos e limita hoje/mês nos dois lados", async () => {
    dashboardModels.client.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(4);
    dashboardModels.process.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(18)
      .mockResolvedValueOnce(5);
    dashboardModels.entityReminder.count.mockResolvedValueOnce(19);
    dashboardModels.deadline.count
      .mockResolvedValueOnce(7)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(6);
    dashboardModels.hearing.count
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(9);
    dashboardModels.lead.count.mockResolvedValue(10);
    dashboardModels.booking.count
      .mockResolvedValueOnce(11)
      .mockResolvedValueOnce(12);
    dashboardModels.attendance.count
      .mockResolvedValueOnce(13)
      .mockResolvedValueOnce(14);
    dashboardModels.legalAction.count
      .mockResolvedValueOnce(15)
      .mockResolvedValueOnce(16);
    dashboardModels.agreement.count.mockResolvedValue(17);
    dashboardModels.agendaEvent.findMany.mockResolvedValue([]);
    dashboardModels.agendaEvent.count.mockResolvedValue(0);
    refreshGoogle.mockResolvedValue(true);

    const now = new Date("2026-08-05T15:00:00.000Z");
    const periods = dashboardPeriods(now);
    // Um compromisso (Google) hoje e um prazo vindo do Google daqui a 3 dias.
    dashboardModels.agendaEvent.findMany.mockResolvedValueOnce([
      {
        category: "REUNIAO",
        start: new Date(periods.todayStart.getTime() + 3_600_000),
      },
      {
        category: "PRAZO",
        start: new Date(periods.todayStart.getTime() + 3 * 86_400_000),
      },
    ]);
    const result = await getDashboard(TENANT, now);
    expect(refreshGoogle).toHaveBeenCalledWith(TENANT);
    expect(dashboardModels.agendaEvent.findMany).toHaveBeenCalledWith({
      where: {
        tenantId: TENANT,
        status: { notIn: ["CONCLUIDO", "CANCELADO"] },
        start: { gte: periods.todayStart, lt: periods.next30Start },
      },
      select: { category: true, start: true },
    });

    expect(result.kpis).toEqual({
      clientesAtivos: 3,
      processosAtivos: 2,
      prazos7dias: 8,
      prazosVencidos: 1,
      audienciasProximas: 8,
      leadsQuentes: 10,
      agendamentosNovos: 11,
    });
    expect(result.foco).toEqual({
      prazos: 6,
      audiencias: 9,
      atendimentos: 13,
      agendamentos: 12,
      compromissos: 1,
      acoes: 15,
      protocolosPendentes: 18,
      lembretesVencidos: 19,
    });
    expect(result.mes).toMatchObject({
      novosClientes: 4,
      atendimentos: 14,
      processos: 5,
      acoes: 16,
      acordos: 17,
    });
    expect(dashboardModels.deadline.count).toHaveBeenNthCalledWith(1, {
      where: {
        process: { tenantId: TENANT },
        completedAt: null,
        dueDate: { gte: periods.todayStart, lt: periods.next7Start },
      },
    });
    expect(dashboardModels.attendance.count).toHaveBeenNthCalledWith(1, {
      where: {
        tenantId: TENANT,
        createdAt: { gte: periods.todayStart, lt: periods.tomorrowStart },
      },
    });
    expect(dashboardModels.lead.count).toHaveBeenCalledWith({
      where: { tenantId: TENANT, temperature: "hot", isBot: false },
    });
  });
});

describe("getDashboard — audiências a confirmar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    financialEntry.findMany.mockResolvedValue([]);
    for (const model of Object.values(dashboardModels)) {
      for (const fn of Object.values(model)) fn.mockResolvedValue(0);
    }
    for (const model of [
      dashboardModels.deadline,
      dashboardModels.hearing,
      dashboardModels.lead,
      dashboardModels.booking,
      dashboardModels.agendaEvent,
      dashboardModels.courtPublication,
    ]) {
      model.findMany.mockResolvedValue([]);
    }
  });

  it("lê as comunicações do escritório e devolve a lista separada", async () => {
    const result = await getDashboard(TENANT, new Date());
    expect(result.audienciasAConfirmar).toEqual({ items: [], total: 0 });
    const [args] = dashboardModels.courtPublication.findMany.mock.lastCall!;
    expect(args.where).toMatchObject({
      tenantId: TENANT,
      status: { in: ["NOVA", "VINCULADA"] },
      hearing: { is: null },
    });
  });

  it("sem ver audiências (ou processos), não lê comunicações", async () => {
    await getDashboard(TENANT, new Date(), { ...FULL_ACCESS, hearings: null });
    await getDashboard(TENANT, new Date(), { ...FULL_ACCESS, processes: null });
    expect(dashboardModels.courtPublication.findMany).not.toHaveBeenCalled();
  });

  it("falha na lista não derruba o Dashboard", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    dashboardModels.courtPublication.findMany.mockRejectedValueOnce(
      new Error("falha simulada"),
    );
    const result = await getDashboard(TENANT, new Date());
    expect(result.audienciasAConfirmar).toEqual({ items: [], total: 0 });
    error.mockRestore();
  });
});

describe("getDashboard — BUG-013: prazos de ação vencidos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    financialEntry.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    financialEntry.findMany.mockResolvedValue([]);
    for (const model of Object.values(dashboardModels)) {
      for (const fn of Object.values(model)) {
        const mock = fn as unknown as {
          mockResolvedValue: (v: unknown) => void;
        };
        mock.mockResolvedValue(0);
      }
    }
    dashboardModels.deadline.findMany.mockResolvedValue([]);
    dashboardModels.hearing.findMany.mockResolvedValue([]);
    dashboardModels.lead.findMany.mockResolvedValue([]);
    dashboardModels.booking.findMany.mockResolvedValue([]);
    dashboardModels.agendaEvent.findMany.mockResolvedValue([]);
    dashboardModels.courtPublication.findMany.mockResolvedValue([]);
    refreshGoogle.mockResolvedValue(true);
  });

  it("conta só eventos ESPELHO de ação (manuais e do Google ficam de fora)", async () => {
    const now = new Date("2026-08-05T15:00:00.000Z");
    const periods = dashboardPeriods(now);
    await getDashboard(TENANT, now);

    expect(dashboardModels.agendaEvent.count).toHaveBeenCalledWith({
      where: {
        tenantId: TENANT,
        legalActionId: { not: null },
        category: "PRAZO",
        status: { notIn: ["CONCLUIDO", "CANCELADO"] },
        start: { lt: periods.todayStart },
      },
    });
  });
});

describe("countAgendaEvents", () => {
  it("separa por categoria e janela e ignora o que já passou", () => {
    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    const at = (days: number) =>
      new Date(periods.todayStart.getTime() + days * 86_400_000 + 3_600_000);
    expect(
      countAgendaEvents(
        [
          { category: "PRAZO", start: at(0) },
          { category: "AUDIENCIA", start: at(10) },
          { category: "AGENDAMENTO", start: at(0) },
          { category: "PERICIA", start: at(0) },
          { category: "OUTRO", start: at(2) },
          { category: "PRAZO", start: at(-1) },
        ],
        periods,
      ),
    ).toEqual({
      prazosHoje: 1,
      audienciasHoje: 0,
      agendamentosHoje: 1,
      compromissosHoje: 1,
      prazos7dias: 1,
      audiencias30dias: 1,
    });
  });
});

describe("computeDashboardFinance — pagamento parcial (Feature-031.4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    financialEntry.aggregate.mockResolvedValue({
      _sum: { amount: 0, paidAmount: 0 },
    });
  });

  it("parcela de R$ 1.000 com R$ 400 pagos entra como R$ 600 a receber e R$ 600 vencidos", async () => {
    const parcial = {
      amount: 1_000,
      paidAt: new Date("2026-08-01T12:00:00.000Z"),
      paidAmount: 400,
      agreementInstallment: null,
    };
    financialEntry.findMany
      .mockResolvedValueOnce([parcial]) // receitasAbertas
      .mockResolvedValueOnce([]) // receitasPagas
      .mockResolvedValueOnce([]) // despesasPagas
      .mockResolvedValueOnce([parcial]); // vencidas

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    const result = await computeDashboardFinance(periods, TENANT);

    expect(result.aReceber).toBe(600);
    expect(result.vencido).toBe(600);
  });

  it("a consulta de em aberto inclui baixa parcial (não só `paidAt: null`) e o a pagar usa o saldo", async () => {
    financialEntry.findMany.mockResolvedValue([]);
    financialEntry.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 300 } }) // despesas sem baixa
      .mockResolvedValueOnce({ _sum: { amount: 500, paidAmount: 200 } }); // parcial

    const periods = dashboardPeriods(new Date("2026-08-05T15:00:00.000Z"));
    const result = await computeDashboardFinance(periods, TENANT);

    expect(financialEntry.findMany.mock.calls[0][0].where).toHaveProperty("OR");
    expect(result.aPagar).toBe(600); // 300 + (500 - 200)
  });
});
