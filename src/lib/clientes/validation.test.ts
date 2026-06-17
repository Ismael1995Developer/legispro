import { describe, it, expect } from "vitest";
import { createClientSchema, updateClientSchema } from "./validation";

describe("createClientSchema", () => {
  it("aceita um PF mínimo (apenas tipo + nome)", () => {
    const r = createClientSchema.safeParse({ type: "PF", name: "Maria Silva" });
    expect(r.success).toBe(true);
  });

  it("normaliza '' para undefined e o CPF para dígitos", () => {
    const r = createClientSchema.safeParse({
      type: "PF",
      name: "Maria Silva",
      email: "",
      cpf: "529.982.247-25",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.email).toBeUndefined();
      expect(r.data.cpf).toBe("52998224725");
    }
  });

  it("rejeita CPF inválido", () => {
    const r = createClientSchema.safeParse({
      type: "PF",
      name: "Maria Silva",
      cpf: "123.456.789-00",
    });
    expect(r.success).toBe(false);
  });

  it("rejeita e-mail inválido", () => {
    const r = createClientSchema.safeParse({
      type: "PF",
      name: "Maria Silva",
      email: "nao-e-um-email",
    });
    expect(r.success).toBe(false);
  });

  it("exige CNPJ para Pessoa Jurídica", () => {
    const r = createClientSchema.safeParse({
      type: "PJ",
      name: "Empresa LTDA",
    });
    expect(r.success).toBe(false);
  });

  it("aceita PJ com CNPJ válido e normaliza para dígitos", () => {
    const r = createClientSchema.safeParse({
      type: "PJ",
      name: "Empresa LTDA",
      cnpj: "11.222.333/0001-81",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.cnpj).toBe("11222333000181");
  });

  it("rejeita nome muito curto", () => {
    const r = createClientSchema.safeParse({ type: "PF", name: "A" });
    expect(r.success).toBe(false);
  });
});

describe("updateClientSchema", () => {
  it("aceita atualização parcial (só isActive)", () => {
    const r = updateClientSchema.safeParse({ isActive: false });
    expect(r.success).toBe(true);
  });

  it("valida o documento mesmo numa atualização parcial", () => {
    const r = updateClientSchema.safeParse({ cpf: "111.111.111-11" });
    expect(r.success).toBe(false);
  });
});
