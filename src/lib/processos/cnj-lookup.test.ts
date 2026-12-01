import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { buildSuggestions, requireValidCnj } from "./cnj-lookup";
import { tribunalFromCnj } from "@/lib/publicacoes/prefill";

const TRT4 = "10001233820255040011"; // 1000123-38.2025.5.04.0011

function row(
  id: number,
  day: string,
  extra: Partial<{
    tribunal: string | null;
    orgao: string | null;
    classe: string | null;
    category: string;
    text: string;
  }> = {},
) {
  return {
    id,
    availableAt: new Date(`${day}T15:00:00.000Z`),
    lastSeenAt: new Date(`${day}T15:00:00.000Z`),
    provider: "SIJ",
    tribunal: null,
    orgao: null,
    classe: null,
    tipoComunicacao: "Intimação",
    category: "INTIMACAO",
    text: "Fica a parte intimada.",
    processId: null,
    ...extra,
  };
}

describe("buildSuggestions — só o que as comunicações informam", () => {
  it("cada campo vem da comunicação mais recente que o informa", () => {
    const s = buildSuggestions(TRT4, [
      row(3, "2026-11-10", { classe: "AÇÃO TRABALHISTA - RITO SUMARÍSSIMO" }),
      row(1, "2026-11-03", {
        tribunal: "trt4",
        orgao: "1ª Vara do Trabalho de Porto Alegre",
        classe: "AÇÃO TRABALHISTA - RITO ORDINÁRIO",
      }),
    ]);
    expect(s.classe).toMatchObject({
      value: "AÇÃO TRABALHISTA - RITO SUMARÍSSIMO",
      source: { origem: "MONITORAMENTO", publicacaoId: 3 },
    });
    expect(s.court).toMatchObject({
      value: "1ª Vara do Trabalho de Porto Alegre",
      source: { publicacaoId: 1, disponibilizadaEm: "2026-11-03" },
    });
    expect(s.tribunal).toMatchObject({
      value: "TRT4",
      source: { publicacaoId: 1 },
    });
    expect(s.state).toMatchObject({
      value: "RS",
      source: { origem: "NUMERO_CNJ" },
    });
    // Área e valor da causa nunca entram sozinhos.
    expect(s.area).toMatchObject({
      value: "trabalhista",
      requiresConfirmation: true,
    });
    expect(s.claimValue).toBeUndefined();
  });

  it("comunicação sigilosa não fornece nenhum valor", () => {
    const s = buildSuggestions(TRT4, [
      row(9, "2026-11-20", {
        category: "SIGILOSO",
        tribunal: "TRT4",
        orgao: "Vara sigilosa",
        classe: "Classe sigilosa",
        text: "Valor da causa: R$ 99.000,00",
      }),
    ]);
    expect(s.court).toBeUndefined();
    expect(s.classe).toBeUndefined();
    expect(s.claimValue).toBeUndefined();
    expect(s.tribunal).toMatchObject({ source: { origem: "NUMERO_CNJ" } });
  });

  it("valor da causa do texto pede conferência e leva o trecho", () => {
    const s = buildSuggestions(TRT4, [
      row(4, "2026-11-04", {
        text: "Fica a parte intimada. Valor da causa: R$ 25.000,00.",
      }),
    ]);
    expect(s.claimValue).toMatchObject({
      value: "25000.00",
      requiresConfirmation: true,
      source: { publicacaoId: 4 },
    });
    expect(s.claimValue?.excerpt).toMatch(/25\.000,00/);
  });

  it("sem comunicação, nada é inventado além do que o número diz", () => {
    expect(buildSuggestions("00012340320268260100", [])).toEqual({
      tribunal: { value: "TJSP", source: { origem: "NUMERO_CNJ" } },
      state: { value: "SP", source: { origem: "NUMERO_CNJ" } },
    });
    // Segmento sem regra fixa (ex.: Justiça Eleitoral, J=6): nada.
    expect(buildSuggestions("00000016820266210001", [])).toEqual({});
  });
});

describe("tribunalFromCnj", () => {
  it("TJ, TRT e TRF pela regra do número; o resto fica nulo", () => {
    expect(tribunalFromCnj("00012340320268260100")).toBe("TJSP");
    expect(tribunalFromCnj("00000000000008070000")).toBe("TJDFT");
    expect(tribunalFromCnj(TRT4)).toBe("TRT4");
    expect(tribunalFromCnj("50001232720254047100")).toBe("TRF4");
    expect(tribunalFromCnj("00000000000006210000")).toBeNull();
    expect(tribunalFromCnj("123")).toBeNull();
  });
});

describe("requireValidCnj", () => {
  it("recusa comprimento e dígito verificador antes de consultar", () => {
    expect(requireValidCnj("1000123-38.2025.5.04.0011")).toBe(TRT4);
    expect(() => requireValidCnj("1000123-39.2025.5.04.0011")).toThrow(
      /dígito verificador/,
    );
    expect(() => requireValidCnj("1000123")).toThrow(/20 dígitos/);
  });
});
