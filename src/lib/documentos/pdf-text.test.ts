import { describe, expect, it } from "vitest";
import { isWinAnsi, toPdfSafeText } from "./pdf-text";

describe("toPdfSafeText — fontes padrão do PDF (WinAnsi)", () => {
  it("preserva acentuação, ª, º, §, aspas curvas, travessão e €", () => {
    const text = "CLÁUSULA 1ª — Ação, ônus, nº 3, § 2º, “aspas” … € ÇÃÕÜ";
    expect(toPdfSafeText(text)).toBe(text);
  });

  it("junta acento separado (NFD, colado do Word/macOS) num caractere só", () => {
    const nfd = "Ação"; // "Ação" decomposto
    expect(toPdfSafeText(nfd)).toBe("Ação");
  });

  it("troca símbolos fora da fonte por equivalentes legíveis", () => {
    expect(toPdfSafeText("x ≤ 10 → ok ✓")).toBe("x <= 10 -> ok v");
  });

  it("substitui emoji e caracteres sem equivalente por '?'", () => {
    const out = toPdfSafeText("Olá 😀 漢");
    expect([...out].every(isWinAnsi)).toBe(true);
    expect(out).toBe("Olá ? ?");
  });

  it("tira o acento que não existe em Latin-1, sem apagar a letra", () => {
    expect(toPdfSafeText("Erdős")).toBe("Erdos");
  });

  it("remove caracteres invisíveis e normaliza quebras e tabulação", () => {
    expect(toPdfSafeText("a​b\r\nc\td")).toBe("ab\nc    d");
  });
});
