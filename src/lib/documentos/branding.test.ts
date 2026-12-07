import { describe, expect, it } from "vitest";
import {
  DEFAULT_BRANDING,
  MARGIN_MAX_MM,
  MARGIN_MIN_MM,
  WATERMARK_OPACITY_MAX,
  documentBrandingSchema,
  normalizeBranding,
  parseStoredBranding,
} from "./branding";

describe("identidade visual — padrão e normalização", () => {
  it("padrão: logotipo ligado (se houver), marca-d'água DESLIGADA", () => {
    expect(DEFAULT_BRANDING.showLogo).toBe(true);
    expect(DEFAULT_BRANDING.watermark.enabled).toBe(false);
  });

  it("valor vazio, velho ou quebrado volta ao padrão", () => {
    expect(normalizeBranding(null)).toEqual(DEFAULT_BRANDING);
    expect(parseStoredBranding("{")).toEqual(DEFAULT_BRANDING);
    expect(parseStoredBranding(null)).toEqual(DEFAULT_BRANDING);
  });

  it("limita margens e opacidade às faixas permitidas", () => {
    const b = normalizeBranding({
      margins: { top: 0, bottom: 999, left: "x", right: 30 },
      watermark: { enabled: true, opacity: 0.9 },
      logoAlign: "diagonal",
    });
    expect(b.margins.top).toBe(MARGIN_MIN_MM);
    expect(b.margins.bottom).toBe(MARGIN_MAX_MM);
    expect(b.margins.left).toBe(DEFAULT_BRANDING.margins.left);
    expect(b.margins.right).toBe(30);
    expect(b.watermark.opacity).toBe(WATERMARK_OPACITY_MAX);
    expect(b.logoAlign).toBe(DEFAULT_BRANDING.logoAlign);
  });

  it("personalização parte do padrão do escritório, sem mexer nele", () => {
    const office = normalizeBranding({
      logoAlign: "right",
      logoSize: "grande",
    });
    const doc = normalizeBranding({ logoAlign: "center" }, office);
    expect(doc.logoAlign).toBe("center");
    expect(doc.logoSize).toBe("grande");
    expect(office.logoAlign).toBe("right");
  });

  it("schema da API recusa valores fora da faixa (não corrige calado)", () => {
    const bad = {
      ...DEFAULT_BRANDING,
      margins: { ...DEFAULT_BRANDING.margins, top: 2 },
    };
    expect(documentBrandingSchema.safeParse(bad).success).toBe(false);
    expect(documentBrandingSchema.safeParse(DEFAULT_BRANDING).success).toBe(
      true,
    );
  });
});
