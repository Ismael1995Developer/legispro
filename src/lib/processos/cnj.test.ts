import { describe, it, expect } from "vitest";
import { onlyDigits, maskCnj, formatCnj, isValidCnjFormat } from "./cnj";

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
