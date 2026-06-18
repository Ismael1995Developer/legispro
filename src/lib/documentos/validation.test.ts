import { describe, it, expect } from "vitest";
import { createTemplateSchema, generateDocumentSchema } from "./validation";
import { extractVariableKeys } from "./variables";

describe("createTemplateSchema", () => {
  it("aceita um modelo válido e aplica defaults", () => {
    const r = createTemplateSchema.safeParse({
      name: "Contrato de honorários",
      content: "Pelo presente, {{nome_cliente}} contrata {{nome_escritorio}}.",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.type).toBe("outros");
      expect(r.data.isActive).toBe(true);
    }
  });

  it("rejeita nome curto", () => {
    const r = createTemplateSchema.safeParse({
      name: "x",
      content: "conteúdo longo o suficiente",
    });
    expect(r.success).toBe(false);
  });

  it("rejeita conteúdo muito curto", () => {
    const r = createTemplateSchema.safeParse({
      name: "Procuração",
      content: "curto",
    });
    expect(r.success).toBe(false);
  });

  it("aceita área válida e normaliza string vazia para undefined", () => {
    const r = createTemplateSchema.safeParse({
      name: "Procuração ad judicia",
      content: "Outorgo poderes a {{nome_advogado}} ({{oab}}).",
      area: "",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.area).toBeUndefined();
  });
});

describe("generateDocumentSchema", () => {
  it("exige modelo e cliente, coage strings em número", () => {
    const r = generateDocumentSchema.safeParse({
      templateId: "3",
      clientId: "7",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.templateId).toBe(3);
      expect(r.data.clientId).toBe(7);
      expect(r.data.processId).toBeUndefined();
    }
  });

  it("rejeita quando falta o cliente", () => {
    const r = generateDocumentSchema.safeParse({ templateId: 3 });
    expect(r.success).toBe(false);
  });
});

describe("extractVariableKeys", () => {
  it("extrai chaves únicas na ordem de aparição", () => {
    const keys = extractVariableKeys(
      "{{nome_cliente}} {{cpf}} {{nome_cliente}} {{ oab }}",
    );
    expect(keys).toEqual(["nome_cliente", "cpf", "oab"]);
  });

  it("retorna vazio quando não há variáveis", () => {
    expect(extractVariableKeys("texto sem variáveis")).toEqual([]);
  });
});
