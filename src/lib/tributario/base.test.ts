import { describe, expect, it } from "vitest";
import {
  fiscalCompetenceKey,
  monthlyFiscalBase,
  type FiscalEntry,
} from "./base";

const entry = (over: Partial<FiscalEntry>): FiscalEntry => ({
  id: 1,
  type: "receita",
  nature: "receita_honorario",
  category: null,
  partnerLawyerId: null,
  partnerPayoutInstallmentId: null,
  amountCents: 1000_00,
  originalAmountCents: null,
  agreementFeeCents: null,
  fiscalStatus: null,
  fiscalCompetenceMonth: null,
  invoiceIssuedAt: null,
  serviceDate: null,
  competenceMonth: null,
  dueDate: "2027-03-10",
  canceled: false,
  payments: [],
  legacyPaid: null,
  ...over,
});

const MONTHS = ["2026-12", "2027-01", "2027-02", "2027-03"];

describe("monthlyFiscalBase", () => {
  it("2027+: competência, pelo valor cheio, mesmo sem recebimento", () => {
    const { byMonth } = monthlyFiscalBase(
      [entry({ fiscalCompetenceMonth: "2027-02-01" })],
      MONTHS,
    );
    expect(byMonth["2027-02"]).toBe(1000_00);
    expect(byMonth["2027-03"]).toBe(0);
  });

  it("2026: caixa, pelo recebido no mês", () => {
    const { byMonth } = monthlyFiscalBase(
      [
        entry({
          dueDate: "2026-11-10",
          payments: [{ date: "2026-12-05", amountCents: 600_00 }],
        }),
      ],
      MONTHS,
    );
    expect(byMonth["2026-12"]).toBe(600_00);
  });

  it("transição: competência 2026 recebida em 2027 entra no recebimento, salvo se já tributada", () => {
    const pending = entry({
      id: 7,
      dueDate: "2026-11-10",
      payments: [{ date: "2027-01-15", amountCents: 1000_00 }],
    });
    const taxed = entry({
      ...pending,
      id: 8,
      fiscalStatus: "tributado_anteriormente",
    });
    const r = monthlyFiscalBase([pending, taxed], MONTHS);
    expect(r.byMonth["2027-01"]).toBe(1000_00);
    expect(r.transitionEntryIds).toEqual([7]);
  });

  it("receita já tributada com competência 2027 também não entra de novo", () => {
    const r = monthlyFiscalBase(
      [
        entry({
          fiscalCompetenceMonth: "2027-01-01",
          fiscalStatus: "tributado_anteriormente",
        }),
      ],
      MONTHS,
    );
    expect(r.byMonth["2027-01"]).toBe(0);
  });

  it("parcela de acordo: só honorários (contratual + sucumbência); valor do cliente fora", () => {
    const { byMonth } = monthlyFiscalBase(
      [
        entry({
          amountCents: 2000_00,
          agreementFeeCents: 1100_00,
          competenceMonth: "2027-03-01",
        }),
      ],
      MONTHS,
    );
    expect(byMonth["2027-03"]).toBe(1100_00);
  });

  it("parcela de acordo recebida em 2026: só a fração do escritório", () => {
    const { byMonth } = monthlyFiscalBase(
      [
        entry({
          amountCents: 2000_00,
          agreementFeeCents: 600_00,
          dueDate: "2026-12-01",
          payments: [{ date: "2026-12-02", amountCents: 2000_00 }],
        }),
      ],
      MONTHS,
    );
    expect(byMonth["2026-12"]).toBe(600_00);
  });

  it("desconto não reduz a base; juros (receita financeira) e não aplicável ficam fora", () => {
    const { byMonth } = monthlyFiscalBase(
      [
        entry({
          id: 1,
          amountCents: 800_00,
          originalAmountCents: 1000_00,
          competenceMonth: "2027-03-01",
        }),
        entry({
          id: 2,
          nature: "receita_financeira",
          competenceMonth: "2027-03-01",
        }),
        entry({
          id: 3,
          fiscalStatus: "nao_aplicavel",
          competenceMonth: "2027-03-01",
        }),
        entry({
          id: 4,
          nature: "valor_cliente",
          competenceMonth: "2027-03-01",
        }),
        entry({ id: 5, canceled: true, competenceMonth: "2027-03-01" }),
      ],
      MONTHS,
    );
    expect(byMonth["2027-03"]).toBe(1000_00);
  });

  it("repasse a parceiro não reduz a base (sem parceria formalizada)", () => {
    const { byMonth } = monthlyFiscalBase(
      [
        entry({ id: 1, competenceMonth: "2027-03-01" }),
        entry({
          id: 2,
          type: "despesa",
          nature: "repasse_parceiro",
          competenceMonth: "2027-03-01",
        }),
      ],
      MONTHS,
    );
    expect(byMonth["2027-03"]).toBe(1000_00);
  });

  it("ordem da competência fiscal", () => {
    expect(
      fiscalCompetenceKey(
        entry({ serviceDate: "2027-01-20", competenceMonth: "2027-02-01" }),
      ),
    ).toBe("2027-01");
    expect(
      fiscalCompetenceKey(
        entry({ invoiceIssuedAt: "2027-02-03", serviceDate: "2027-01-20" }),
      ),
    ).toBe("2027-02");
    expect(fiscalCompetenceKey(entry({}))).toBe("2027-03");
  });

  it("baixa legada sem liquidação usa paidAt/paidAmount", () => {
    const { byMonth } = monthlyFiscalBase(
      [
        entry({
          dueDate: "2026-12-01",
          legacyPaid: { date: "2026-12-20", amountCents: 1000_00 },
        }),
      ],
      MONTHS,
    );
    expect(byMonth["2026-12"]).toBe(1000_00);
  });
});
