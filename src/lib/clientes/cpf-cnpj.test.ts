import { describe, it, expect } from "vitest";
import {
  onlyDigits,
  isValidCpf,
  isValidCnpj,
  formatCpf,
  formatCnpj,
  formatCpfCnpj,
  maskCpf,
  maskCnpj,
} from "./cpf-cnpj";

describe("onlyDigits", () => {
  it("remove tudo que não for dígito e trata nulos", () => {
    expect(onlyDigits("529.982.247-25")).toBe("52998224725");
    expect(onlyDigits("(51) 99999-0000")).toBe("51999990000");
    expect(onlyDigits(null)).toBe("");
    expect(onlyDigits(undefined)).toBe("");
  });
});

describe("isValidCpf", () => {
  it("aceita CPFs válidos com e sem máscara", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("111.444.777-35")).toBe(true);
  });

  it("rejeita CPFs inválidos", () => {
    expect(isValidCpf("111.111.111-11")).toBe(false); // todos iguais
    expect(isValidCpf("123.456.789-00")).toBe(false); // dígito verificador errado
    expect(isValidCpf("529982247")).toBe(false); // curto demais
    expect(isValidCpf("")).toBe(false);
    expect(isValidCpf(null)).toBe(false);
  });
});

describe("isValidCnpj", () => {
  it("aceita CNPJ válido com e sem máscara", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11222333000181")).toBe(true);
  });

  it("rejeita CNPJs inválidos", () => {
    expect(isValidCnpj("11.222.333/0001-00")).toBe(false); // DV errado
    expect(isValidCnpj("00000000000000")).toBe(false); // todos iguais
    expect(isValidCnpj("112223330001")).toBe(false); // curto demais
    expect(isValidCnpj(null)).toBe(false);
  });
});

describe("formatadores e máscaras", () => {
  it("formata CPF e CNPJ completos", () => {
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });

  it("formatCpfCnpj detecta o tipo pelo número de dígitos", () => {
    expect(formatCpfCnpj("52998224725")).toBe("529.982.247-25");
    expect(formatCpfCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatCpfCnpj("123")).toBe("123"); // fallback: devolve original
  });

  it("aplica máscara progressiva durante a digitação", () => {
    expect(maskCpf("529982")).toBe("529.982");
    expect(maskCpf("52998224725")).toBe("529.982.247-25");
    expect(maskCnpj("112223330001")).toBe("11.222.333/0001");
    expect(maskCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });
});
