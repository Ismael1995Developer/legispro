import { describe, expect, it } from "vitest";
import {
  buildUniformInstallments,
  computeAgreementAggregateStatus,
  computeAgreementStatus,
  installmentDueDate,
} from "./status";

const NOW = new Date("2026-08-04T15:00:00-03:00");

describe("computeAgreementStatus", () => {
  it("deriva previsto, pendente e atrasado no fuso de São Paulo", () => {
    expect(
      computeAgreementStatus(
        new Date("2026-08-05T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("previsto");
    expect(
      computeAgreementStatus(
        new Date("2026-08-04T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("pendente");
    expect(
      computeAgreementStatus(
        new Date("2026-08-03T12:00:00-03:00"),
        null,
        null,
        NOW,
      ),
    ).toBe("atrasado");
  });

  it("prioriza cancelamento e pagamento", () => {
    const due = new Date("2026-08-01T12:00:00-03:00");
    expect(computeAgreementStatus(due, NOW, null, NOW)).toBe("pago");
    expect(computeAgreementStatus(due, NOW, NOW, NOW)).toBe("cancelado");
  });
});

describe("computeAgreementAggregateStatus", () => {
  it("PENDENTE: nenhuma parcela paga e nenhuma atrasada", () => {
    expect(computeAgreementAggregateStatus(["previsto", "previsto"])).toBe(
      "pendente",
    );
    expect(computeAgreementAggregateStatus(["pendente"])).toBe("pendente");
  });

  it("EM_ANDAMENTO: pelo menos uma paga e pelo menos uma ainda não", () => {
    expect(
      computeAgreementAggregateStatus(["pago", "previsto", "pendente"]),
    ).toBe("em_andamento");
  });

  it("QUITADO: todas as parcelas ativas pagas", () => {
    expect(computeAgreementAggregateStatus(["pago", "pago"])).toBe("quitado");
  });

  it("ATRASADO: qualquer parcela atrasada tem prioridade sobre as demais", () => {
    expect(
      computeAgreementAggregateStatus(["pago", "previsto", "atrasado"]),
    ).toBe("atrasado");
    expect(computeAgreementAggregateStatus(["atrasado"])).toBe("atrasado");
  });

  it("ignora parcelas canceladas na agregação", () => {
    expect(
      computeAgreementAggregateStatus(["pago", "cancelado", "cancelado"]),
    ).toBe("quitado");
    expect(computeAgreementAggregateStatus(["previsto", "cancelado"])).toBe(
      "pendente",
    );
  });

  it("CANCELADO: só quando todas as parcelas estão canceladas", () => {
    expect(computeAgreementAggregateStatus(["cancelado", "cancelado"])).toBe(
      "cancelado",
    );
  });
});

describe("installmentDueDate", () => {
  it("mantém o último dia possível nos vencimentos mensais", () => {
    expect(
      installmentDueDate("2026-01-31", 1, "monthly").toISOString(),
    ).toContain("2026-02-28");
  });

  it("gera periodicidade semanal e quinzenal", () => {
    expect(
      installmentDueDate("2026-08-04", 1, "weekly").toISOString(),
    ).toContain("2026-08-11");
    expect(
      installmentDueDate("2026-08-04", 1, "fortnightly").toISOString(),
    ).toContain("2026-08-18");
  });
});

describe("buildUniformInstallments", () => {
  it("gera N parcelas iguais sem reforço/desconto", () => {
    const rows = buildUniformInstallments(6, 300, "2026-09-05", "monthly");
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row.baseAmount).toBe(300);
      expect(row.adjustmentAmount).toBe(0);
      expect(row.discountAmount).toBe(0);
    }
    expect(rows[0].dueDate).toBe("2026-09-05");
    expect(rows[5].dueDate).toBe("2027-02-05");
  });

  it("retorna lista vazia para quantidade zero", () => {
    expect(buildUniformInstallments(0, 300, "2026-09-05", "monthly")).toEqual(
      [],
    );
  });
});
