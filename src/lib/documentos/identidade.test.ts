import { describe, expect, it } from "vitest";
import { EMPTY_OFFICE_IDENTITY, resolveOfficeIdentity } from "./identidade";

/** Dedução do timbrado a partir do cadastro do escritório (dados fictícios). */
describe("resolveOfficeIdentity — nome e OAB sempre juntos", () => {
  const primaryOab = (label: string | null) => ({
    uf: "SP",
    number: "123456",
    label,
  });

  it("OAB cadastrada com nome: deduz os dois, com a origem", () => {
    const r = resolveOfficeIdentity(EMPTY_OFFICE_IDENTITY, {
      tenantName: "Escritório Exemplo",
      primaryOab: primaryOab("Dra. Exemplo"),
    });
    expect(r.oab).toBe("OAB/SP 123.456");
    expect(r.lawyerName).toBe("Dra. Exemplo");
    expect(r.sources.oab).toBe("oab");
    expect(r.sources.lawyerName).toBe("oab");
  });

  it("OAB cadastrada sem nome: não deduz nem a OAB (nunca OAB sem a pessoa)", () => {
    for (const label of [null, "", "   "]) {
      const r = resolveOfficeIdentity(EMPTY_OFFICE_IDENTITY, {
        tenantName: "Escritório Exemplo",
        primaryOab: primaryOab(label),
      });
      expect(r.oab, String(label)).toBe("");
      expect(r.lawyerName, String(label)).toBe("");
    }
  });

  it("nome digitado no perfil: não completa com a OAB de outra pessoa", () => {
    const r = resolveOfficeIdentity(
      { ...EMPTY_OFFICE_IDENTITY, lawyerName: "Dr. Digitado" },
      { tenantName: "Escritório Exemplo", primaryOab: primaryOab("Outra") },
    );
    expect(r.lawyerName).toBe("Dr. Digitado");
    expect(r.oab).toBe("");
  });
});
