import { describe, expect, it } from "vitest";
import {
  SettlementRuleError,
  createSettlementSchema,
  planReversal,
  planSettlement,
  settlementCache,
  type ActiveSettlement,
  type SettlementEntryState,
} from "./settlement-rules";

const receivable: SettlementEntryState = {
  type: "receita",
  amountCents: 200000,
  originalAmountCents: null,
  canceled: false,
  isAgreementInstallment: false,
};
const pay = (
  amountCents: number,
  settledAt = "2027-01-10",
): ActiveSettlement => ({
  kind: "pagamento",
  amountCents,
  settledAt,
});

describe("planSettlement", () => {
  it("pagamento integral e parcial não mexem no valor", () => {
    expect(
      planSettlement(receivable, [], {
        kind: "pagamento",
        amountCents: 200000,
      }),
    ).toEqual({
      amountCents: 200000,
      originalAmountCents: null,
      companion: null,
    });
    expect(
      planSettlement(receivable, [pay(50000)], {
        kind: "pagamento",
        amountCents: 150000,
      }).amountCents,
    ).toBe(200000);
  });

  it("pagamento acima do saldo é recusado (diferença a maior tem kind próprio)", () => {
    expect(() =>
      planSettlement(receivable, [pay(150000)], {
        kind: "pagamento",
        amountCents: 60000,
      }),
    ).toThrow(/maior que o saldo/);
  });

  it("título quitado não recebe novo pagamento", () => {
    expect(() =>
      planSettlement(receivable, [pay(200000)], {
        kind: "pagamento",
        amountCents: 1,
      }),
    ).toThrow(/quitado/);
  });

  it("desconto reduz o valor e guarda o original; não passa do saldo", () => {
    const plan = planSettlement(receivable, [pay(180000)], {
      kind: "desconto",
      amountCents: 20000,
    });
    expect(plan).toEqual({
      amountCents: 180000,
      originalAmountCents: 200000,
      companion: null,
    });
    expect(() =>
      planSettlement(receivable, [pay(180000)], {
        kind: "perda",
        amountCents: 20001,
      }),
    ).toThrow(/saldo/);
  });

  it("segundo abatimento mantém o original da primeira redução", () => {
    const plan = planSettlement(
      { ...receivable, amountCents: 180000, originalAmountCents: 200000 },
      [],
      { kind: "perda", amountCents: 30000 },
    );
    expect(plan.originalAmountCents).toBe(200000);
    expect(plan.amountCents).toBe(150000);
  });

  it("parcela de acordo não aceita abatimento por liquidação", () => {
    expect(() =>
      planSettlement({ ...receivable, isAgreementInstallment: true }, [], {
        kind: "desconto",
        amountCents: 100,
      }),
    ).toThrow(/edição da parcela/);
  });

  it("juros e multa viram receita financeira, nunca honorário", () => {
    expect(
      planSettlement(receivable, [], { kind: "juros", amountCents: 500 })
        .companion,
    ).toEqual({
      type: "receita",
      nature: "receita_financeira",
    });
    expect(
      planSettlement(receivable, [], { kind: "multa", amountCents: 500 })
        .companion?.nature,
    ).toBe("receita_financeira");
    expect(
      planSettlement(receivable, [], { kind: "adiantamento", amountCents: 500 })
        .companion?.nature,
    ).toBe("receita_honorario");
  });

  it("juros pagos numa despesa viram despesa", () => {
    expect(
      planSettlement({ ...receivable, type: "despesa" }, [], {
        kind: "juros",
        amountCents: 500,
      }).companion,
    ).toEqual({ type: "despesa", nature: "despesa_operacional" });
  });

  it("cancelado e valor inválido são recusados", () => {
    expect(() =>
      planSettlement({ ...receivable, canceled: true }, [], {
        kind: "pagamento",
        amountCents: 1,
      }),
    ).toThrow(SettlementRuleError);
    expect(() =>
      planSettlement(receivable, [], { kind: "pagamento", amountCents: 0 }),
    ).toThrow(SettlementRuleError);
  });
});

describe("settlementCache", () => {
  it("soma só pagamentos e usa a data do último", () => {
    expect(
      settlementCache([
        pay(50000, "2027-01-10"),
        pay(30000, "2027-02-05"),
        { kind: "juros", amountCents: 999, settledAt: "2027-03-01" },
      ]),
    ).toEqual({ paidCents: 80000, paidAt: "2027-02-05" });
  });

  it("sem pagamento ativo: título volta a ficar em aberto", () => {
    expect(settlementCache([])).toEqual({ paidCents: null, paidAt: null });
  });
});

describe("planReversal", () => {
  it("estorno de desconto devolve o valor e limpa o original quando volta ao início", () => {
    expect(
      planReversal(
        { amountCents: 180000, originalAmountCents: 200000 },
        { kind: "desconto", amountCents: 20000 },
      ),
    ).toEqual({
      amountCents: 200000,
      originalAmountCents: null,
      cancelCompanion: false,
    });
  });

  it("estorno de juros cancela o acompanhante; de pagamento só recalcula", () => {
    expect(
      planReversal(
        { amountCents: 1000, originalAmountCents: null },
        { kind: "juros", amountCents: 5 },
      ).cancelCompanion,
    ).toBe(true);
    expect(
      planReversal(
        { amountCents: 1000, originalAmountCents: null },
        { kind: "pagamento", amountCents: 5 },
      ),
    ).toEqual({
      amountCents: 1000,
      originalAmountCents: null,
      cancelCompanion: false,
    });
  });
});

describe("createSettlementSchema", () => {
  const base = {
    kind: "pagamento",
    amount: 100,
    settledAt: "2026-12-01",
    requestKey: "0123456789abcdef0123456789abcdef", // gitleaks:allow
  };

  it("aceita o mínimo e exige chave", () => {
    expect(createSettlementSchema.safeParse(base).success).toBe(true);
    const { requestKey: _omit, ...withoutKey } = base;
    expect(createSettlementSchema.safeParse(withoutKey).success).toBe(false);
  });

  it("recusa data futura, valor zero e campo desconhecido", () => {
    expect(
      createSettlementSchema.safeParse({ ...base, settledAt: "2099-01-01" })
        .success,
    ).toBe(false);
    expect(
      createSettlementSchema.safeParse({ ...base, amount: 0 }).success,
    ).toBe(false);
    expect(
      createSettlementSchema.safeParse({ ...base, paidAt: "2026-12-01" })
        .success,
    ).toBe(false);
  });
});
