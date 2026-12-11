import { describe, expect, it } from "vitest";
import { forecastPeriodWhere } from "./competence";
import {
  ENTRY_NATURES,
  NATURE_BUCKET,
  isNatureCompatible,
  isOutsideResult,
  resolveEntryNature,
} from "./nature";
import { createEntrySchema, updateEntrySchema } from "./validation";
import {
  isRequestKeyConflict,
  newRequestKey,
  requestKeyField,
} from "@/lib/request-key";

describe("natureza efetiva", () => {
  it("todas as naturezas têm grupo de indicador", () => {
    for (const nature of ENTRY_NATURES) {
      expect(NATURE_BUCKET[nature]).toBeTruthy();
    }
  });

  it("natureza gravada e compatível vence a categoria", () => {
    expect(
      resolveEntryNature({
        type: "despesa",
        nature: "marketing",
        category: "impostos",
      }),
    ).toBe("marketing");
  });

  it("natureza gravada incompatível com o tipo é ignorada", () => {
    expect(
      resolveEntryNature({
        type: "receita",
        nature: "pro_labore",
        category: "honorarios_contratuais",
      }),
    ).toBe("receita_honorario");
  });

  it("despesa ligada a repasse de parceiro é repasse, qualquer que seja a categoria", () => {
    expect(
      resolveEntryNature({
        type: "despesa",
        category: "outros",
        partnerLawyerId: 3,
      }),
    ).toBe("repasse_parceiro");
  });

  it("sem natureza nem categoria conhecida: fallback pelo tipo", () => {
    expect(resolveEntryNature({ type: "receita" })).toBe("receita_outros");
    expect(resolveEntryNature({ type: "despesa", category: "x" })).toBe(
      "despesa_operacional",
    );
  });

  it("distribuição, aporte e valor do cliente ficam fora do resultado", () => {
    expect(isOutsideResult("distribuicao_lucro")).toBe(true);
    expect(isOutsideResult("aporte_socio")).toBe(true);
    expect(isOutsideResult("valor_cliente")).toBe(true);
    expect(isOutsideResult("pro_labore")).toBe(false);
    expect(isOutsideResult("imposto")).toBe(false);
  });

  it("compatibilidade por tipo", () => {
    expect(isNatureCompatible("receita", "receita_financeira")).toBe(true);
    expect(isNatureCompatible("receita", "imposto")).toBe(false);
    expect(isNatureCompatible("despesa", "receita_honorario")).toBe(false);
  });
});

describe("validação de natureza e datas fiscais", () => {
  const base = {
    type: "despesa",
    description: "DAS",
    amount: 900,
    dueDate: "2027-02-20",
  };

  it("aceita natureza compatível, competência fiscal e status fiscal", () => {
    const parsed = createEntrySchema.safeParse({
      ...base,
      nature: "imposto",
      fiscalCompetenceMonth: "01-2027",
      fiscalStatus: "reconhecido",
    });
    expect(parsed.success).toBe(true);
  });

  it("recusa natureza incompatível com o tipo", () => {
    expect(
      createEntrySchema.safeParse({ ...base, nature: "receita_honorario" })
        .success,
    ).toBe(false);
  });

  it("recusa natureza e status fiscal desconhecidos", () => {
    expect(
      createEntrySchema.safeParse({ ...base, nature: "qualquer" }).success,
    ).toBe(false);
    expect(
      createEntrySchema.safeParse({ ...base, fiscalStatus: "talvez" }).success,
    ).toBe(false);
  });

  it("PATCH pode limpar a natureza (null)", () => {
    expect(updateEntrySchema.safeParse({ nature: null }).success).toBe(true);
  });
});

describe("chave de idempotência", () => {
  it("newRequestKey gera 32 hex válidos e diferentes", () => {
    const a = newRequestKey();
    const b = newRequestKey();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
    expect(requestKeyField.safeParse(a).success).toBe(true);
  });

  it("recusa chave curta ou com caracteres fora do padrão; vazio vira ausente", () => {
    expect(requestKeyField.safeParse("curta").success).toBe(false);
    expect(requestKeyField.safeParse("a".repeat(20) + " ;drop").success).toBe(
      false,
    );
    expect(requestKeyField.safeParse("").data).toBeUndefined();
  });

  it("createEntrySchema aceita requestKey", () => {
    expect(
      createEntrySchema.safeParse({
        type: "receita",
        description: "Consulta",
        amount: 300,
        dueDate: "2027-01-10",
        requestKey: newRequestKey(),
      }).success,
    ).toBe(true);
  });

  it("isRequestKeyConflict só reconhece P2002 no índice da chave", () => {
    expect(
      isRequestKeyConflict({
        code: "P2002",
        meta: { target: ["tenantId", "requestKey"] },
      }),
    ).toBe(true);
    expect(
      isRequestKeyConflict({
        code: "P2002",
        meta: { target: ["tenantId", "agreementNumber"] },
      }),
    ).toBe(false);
    expect(isRequestKeyConflict(new Error("x"))).toBe(false);
  });
});

describe("eixo do previsto", () => {
  it("vencimento filtra só por dueDate", () => {
    const where = forecastPeriodWhere("vencimento", "2027-01-01", "2027-01-31");
    expect(where).toHaveProperty("dueDate");
    expect(where).not.toHaveProperty("OR");
  });

  it("competência usa a competência informada e cai no vencimento sem ela", () => {
    const where = forecastPeriodWhere(
      "competencia",
      "2027-01-01",
      "2027-01-31",
    );
    expect(where?.OR).toHaveLength(2);
  });

  it("sem período: sem recorte", () => {
    expect(forecastPeriodWhere("vencimento")).toBeUndefined();
    expect(forecastPeriodWhere("competencia")).toBeUndefined();
  });
});
