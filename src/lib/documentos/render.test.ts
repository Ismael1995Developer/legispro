import { describe, it, expect } from "vitest";
import { replaceVariables } from "./render";

describe("replaceVariables", () => {
  it("substitui as variáveis presentes", () => {
    const out = replaceVariables("Olá {{nome_cliente}}, CPF {{cpf}}.", {
      nome_cliente: "Maria",
      cpf: "111",
    });
    expect(out).toBe("Olá Maria, CPF 111.");
  });

  it("mantém a variável quando não há valor", () => {
    const out = replaceVariables("Vara: {{vara}}.", { vara: "" });
    expect(out).toBe("Vara: {{vara}}.");
  });

  it("aceita espaços dentro das chaves", () => {
    const out = replaceVariables("{{ nome_cliente }}", {
      nome_cliente: "Ana",
    });
    expect(out).toBe("Ana");
  });
});
