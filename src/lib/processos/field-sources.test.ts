import { describe, expect, it } from "vitest";
import {
  comparableFieldValue,
  describeFieldSource,
  keepUnchangedSources,
  parseFieldSources,
} from "./field-sources";

const SIJ = {
  origem: "MONITORAMENTO" as const,
  provedor: "SIJ",
  publicacaoId: 7,
  disponibilizadaEm: "2026-11-05",
  registradoEm: "2026-12-01T12:00:00.000Z",
};

describe("parseFieldSources", () => {
  it("lê o mapa gravado e ignora entradas fora do formato", () => {
    expect(
      parseFieldSources({
        court: SIJ,
        classe: { origem: "INVENTADA", registradoEm: "x" },
        tribunal: { origem: "NUMERO_CNJ" },
        outroCampo: SIJ,
      }),
    ).toEqual({ court: SIJ });
    expect(parseFieldSources(null)).toEqual({});
    expect(parseFieldSources([SIJ])).toEqual({});
  });
});

describe("comparableFieldValue", () => {
  it("compara valor monetário por centavos e UF sem caixa", () => {
    expect(comparableFieldValue("claimValue", "25000.00")).toBe("25000.00");
    expect(comparableFieldValue("claimValue", 25000)).toBe("25000.00");
    expect(comparableFieldValue("state", " rs ")).toBe("RS");
    expect(comparableFieldValue("court", null)).toBe("");
  });
});

describe("keepUnchangedSources — edição manual não herda a origem", () => {
  const stored = { court: "1ª Vara", tribunal: "TRT4", claimValue: 25000 };
  const current = { court: SIJ, tribunal: { ...SIJ }, claimValue: SIJ };

  it("campo alterado perde a origem; os demais ficam", () => {
    const next = keepUnchangedSources(current, stored, {
      court: "2ª Vara",
      tribunal: "trt4",
    });
    expect(next).toEqual({ tribunal: SIJ, claimValue: SIJ });
  });

  it("valor igual (mesmo com outra forma) mantém a origem", () => {
    expect(
      keepUnchangedSources(current, stored, {
        court: " 1ª Vara ",
        claimValue: "25000.00",
      }),
    ).toBeNull();
  });

  it("limpar o campo também remove a origem", () => {
    expect(keepUnchangedSources(current, stored, { court: null })).toEqual({
      tribunal: SIJ,
      claimValue: SIJ,
    });
  });
});

describe("describeFieldSource — linguagem do cliente", () => {
  it("não mostra o nome do fornecedor", () => {
    const text = describeFieldSource(SIJ, (d) =>
      d.split("-").reverse().join("/"),
    );
    expect(text).toBe("Monitoramento jurídico · comunicação de 05/11/2026");
    expect(text).not.toMatch(/\b(SIJ|DJEN)\b/);
    expect(describeFieldSource({ origem: "NUMERO_CNJ" }, (d) => d)).toBe(
      "Pelo número do processo (CNJ)",
    );
  });
});
