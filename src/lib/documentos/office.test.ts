import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * DECOUPLE-DOC-01/TENANT-01 (docs/legispro/decoupling/KARINE_SITE_INVENTORY.md)
 * — OFFICE (usado em PDFs, variáveis de template e como OAB padrão do DJEN)
 * tinha a identidade real da Karine Paulino hardcoded como valor padrão.
 * Este teste prova que, sem configuração de ambiente, nenhum campo carrega
 * a identidade de ninguém (fica vazio) — e que, quando configurado via
 * env, o operador da plataforma controla o valor.
 */

const OFFICE_KEYS = [
  "OFFICE_NAME",
  "OFFICE_LAWYER_NAME",
  "OFFICE_OAB",
  "OFFICE_CNPJ",
  "OFFICE_ADDRESS",
  "OFFICE_CITY_STATE",
  "OFFICE_CITY",
  "OFFICE_STATE",
  "OFFICE_EMAIL",
  "OFFICE_PHONE",
] as const;

describe("OFFICE", () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    for (const key of OFFICE_KEYS) delete process.env[key];
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("sem variáveis de ambiente, nenhum campo carrega a identidade da Karine (tudo vazio)", async () => {
    const { OFFICE } = await import("./office");
    expect(OFFICE.name).toBe("");
    expect(OFFICE.lawyerName).toBe("");
    expect(OFFICE.oab).toBe("");
    expect(OFFICE.cnpj).toBe("");
    expect(OFFICE.address).toBe("");
    expect(OFFICE.cityState).toBe("");
    expect(OFFICE.city).toBe("");
    expect(OFFICE.state).toBe("");
    expect(OFFICE.email).toBe("");
    expect(OFFICE.phone).toBe("");
  });

  it("com variáveis de ambiente configuradas, reflete o operador da plataforma — nunca um valor fixo", async () => {
    process.env.OFFICE_NAME = "Escritório de Teste";
    process.env.OFFICE_LAWYER_NAME = "Fulano de Tal";
    process.env.OFFICE_OAB = "OAB/SP 999.999";
    process.env.OFFICE_EMAIL = "contato@escritorio-teste.com.br";
    process.env.OFFICE_PHONE = "  (11) 90000-0000  "; // espaço deve ser aparado

    const { OFFICE } = await import("./office");
    expect(OFFICE.name).toBe("Escritório de Teste");
    expect(OFFICE.lawyerName).toBe("Fulano de Tal");
    expect(OFFICE.oab).toBe("OAB/SP 999.999");
    expect(OFFICE.email).toBe("contato@escritorio-teste.com.br");
    expect(OFFICE.phone).toBe("(11) 90000-0000");
    // Campo não configurado neste teste continua vazio, nunca herda a
    // identidade da Karine nem de nenhum outro valor fixo.
    expect(OFFICE.cnpj).toBe("");
  });
});
