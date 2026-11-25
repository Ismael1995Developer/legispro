import { describe, expect, it } from "vitest";
import { contratarUrl } from "@/lib/ia/contratar-url";

const PLANO = "https://lf.test/conta/plano?produto=erp_juridico";

describe("contratarUrl", () => {
  it("sem URL da LeadForge, sem botão", () => {
    expect(contratarUrl(null, "/conta/plano")).toBeNull();
  });

  it("caminho relativo vira endereço na mesma origem", () => {
    expect(
      contratarUrl(PLANO, "/conta/plano?produto=erp_juridico&plano=premium"),
    ).toBe("https://lf.test/conta/plano?produto=erp_juridico&plano=premium");
  });

  it("URL absoluta, // ou esquema estranho nunca saem do domínio", () => {
    expect(contratarUrl(PLANO, "https://evil.test/x")).toBe(PLANO);
    expect(contratarUrl(PLANO, "//evil.test/x")).toBe(PLANO);
    expect(contratarUrl(PLANO, "javascript:alert(1)")).toBe(PLANO);
  });

  it("sem caminho usa a área do titular", () => {
    expect(contratarUrl(PLANO, null)).toBe(PLANO);
  });
});
