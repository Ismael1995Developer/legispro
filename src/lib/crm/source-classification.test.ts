import { describe, expect, it } from "vitest";
import { classifyLeadSource } from "./source-classification";

describe("classifyLeadSource", () => {
  it("utm_source=google -> GOOGLE_ADS (auto-tagging de anúncio pago)", () => {
    expect(
      classifyLeadSource({ utm: { utm_source: "google", utm_medium: "cpc" } }),
    ).toBe("GOOGLE_ADS");
  });

  it("gclid presente sem utm_source -> GOOGLE_ADS", () => {
    expect(classifyLeadSource({ utm: { gclid: "abc123" } })).toBe("GOOGLE_ADS");
  });

  it("fbclid presente sem utm_source -> META_ADS", () => {
    expect(classifyLeadSource({ utm: { fbclid: "xyz789" } })).toBe("META_ADS");
  });

  it("utm_source=instagram + utm_medium=cpc -> META_ADS (pago)", () => {
    expect(
      classifyLeadSource({
        utm: { utm_source: "instagram", utm_medium: "cpc" },
      }),
    ).toBe("META_ADS");
  });

  it("utm_source=instagram sem medium pago -> INSTAGRAM (orgânico)", () => {
    expect(
      classifyLeadSource({
        utm: { utm_source: "instagram", utm_medium: "social" },
      }),
    ).toBe("INSTAGRAM");
  });

  it("referrer facebook.com sem UTM -> FACEBOOK", () => {
    expect(
      classifyLeadSource({ firstReferrer: "https://www.facebook.com/" }),
    ).toBe("FACEBOOK");
  });

  it("referrer instagram.com sem UTM -> INSTAGRAM", () => {
    expect(
      classifyLeadSource({ firstReferrer: "https://www.instagram.com/" }),
    ).toBe("INSTAGRAM");
  });

  it("referrer google.com sem UTM -> ORGANICO (busca orgânica)", () => {
    expect(
      classifyLeadSource({
        firstReferrer: "https://www.google.com/search?q=advogado",
      }),
    ).toBe("ORGANICO");
  });

  it("referrer business.google.com -> GOOGLE_BUSINESS", () => {
    expect(
      classifyLeadSource({ firstReferrer: "https://business.google.com/" }),
    ).toBe("GOOGLE_BUSINESS");
  });

  it("referrer g.page -> GOOGLE_BUSINESS", () => {
    expect(classifyLeadSource({ firstReferrer: "https://g.page/r/abc" })).toBe(
      "GOOGLE_BUSINESS",
    );
  });

  it("utm_source contendo 'indic' -> INDICACAO", () => {
    expect(classifyLeadSource({ utm: { utm_source: "indicacao_maria" } })).toBe(
      "INDICACAO",
    );
  });

  it("sem UTM e sem referrer (acesso direto) -> SITE (fallback)", () => {
    expect(classifyLeadSource({})).toBe("SITE");
  });

  it("referrer inválido/não-URL não derruba a classificação -> SITE", () => {
    expect(classifyLeadSource({ firstReferrer: "não é uma url" })).toBe("SITE");
  });

  it("utm_source não reconhecido -> OUTRO (não inventa canal)", () => {
    expect(
      classifyLeadSource({ utm: { utm_source: "portal-juridico-xyz" } }),
    ).toBe("OUTRO");
  });

  it("prioriza UTM sobre referrer quando ambos presentes", () => {
    expect(
      classifyLeadSource({
        firstReferrer: "https://www.instagram.com/",
        utm: { utm_source: "google", utm_medium: "cpc" },
      }),
    ).toBe("GOOGLE_ADS");
  });
});
