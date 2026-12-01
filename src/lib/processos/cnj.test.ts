import { describe, it, expect } from "vitest";
import {
  onlyDigits,
  maskCnj,
  formatCnj,
  isValidCnjFormat,
  cnjCheckDigits,
  cnjValidationMessage,
  isValidCnj,
} from "./cnj";

describe("onlyDigits", () => {
  it("remove não-dígitos e trata nulos", () => {
    expect(onlyDigits("1234567-89.1234.5.67.8901")).toBe(
      "12345678912345678901",
    );
    expect(onlyDigits(null)).toBe("");
    expect(onlyDigits(undefined)).toBe("");
  });
});

describe("maskCnj", () => {
  it("aplica máscara progressiva conforme digita", () => {
    expect(maskCnj("1234567")).toBe("1234567");
    expect(maskCnj("123456789")).toBe("1234567-89");
    expect(maskCnj("12345678912345")).toBe("1234567-89.1234.5");
    expect(maskCnj("12345678912345678901")).toBe("1234567-89.1234.5.67.8901");
  });

  it("ignora não-dígitos e limita a 20 dígitos", () => {
    expect(maskCnj("1234567-89.1234.5.67.8901999")).toBe(
      "1234567-89.1234.5.67.8901",
    );
  });
});

describe("formatCnj / isValidCnjFormat", () => {
  it("formata apenas quando completo (20 dígitos)", () => {
    expect(formatCnj("12345678912345678901")).toBe("1234567-89.1234.5.67.8901");
    expect(formatCnj("123")).toBe("123"); // incompleto: devolve original
  });

  it("valida o formato (20 dígitos)", () => {
    expect(isValidCnjFormat("1234567-89.1234.5.67.8901")).toBe(true);
    expect(isValidCnjFormat("12345678912345678901")).toBe(true);
    expect(isValidCnjFormat("123")).toBe(false);
    expect(isValidCnjFormat("")).toBe(false);
    expect(isValidCnjFormat(null)).toBe(false);
  });
});

describe("dígito verificador (módulo 97)", () => {
  // Números sintéticos com DD calculado pela regra da Resolução CNJ 65/2008.
  const VALIDOS = [
    "0001234-03.2026.8.26.0100",
    "1000123-38.2025.5.04.0011",
    "0710802-67.2024.8.13.0024",
    "5000123-27.2025.4.04.7100",
  ];

  it.each(VALIDOS)("aceita %s", (cnj) => {
    expect(isValidCnj(cnj)).toBe(true);
    expect(isValidCnj(onlyDigits(cnj))).toBe(true);
    expect(cnjValidationMessage(cnj)).toBeNull();
  });

  it("calcula o DD a partir dos demais dígitos", () => {
    expect(cnjCheckDigits("00012340020268260100")).toBe("03");
    expect(cnjCheckDigits("123")).toBeNull();
  });

  it("recusa DD errado e qualquer dígito trocado", () => {
    expect(isValidCnj("0001234-04.2026.8.26.0100")).toBe(false);
    expect(isValidCnj("0001235-03.2026.8.26.0100")).toBe(false);
    expect(isValidCnj("0001234-03.2026.8.26.0101")).toBe(false);
    expect(cnjValidationMessage("0001234-04.2026.8.26.0100")).toMatch(
      /dígito verificador/,
    );
  });

  it("recusa formato incompleto com a mensagem de comprimento", () => {
    expect(isValidCnj("0001234-03.2026")).toBe(false);
    expect(isValidCnj(null)).toBe(false);
    expect(cnjValidationMessage("123")).toBe("Número CNJ deve ter 20 dígitos");
  });
});
