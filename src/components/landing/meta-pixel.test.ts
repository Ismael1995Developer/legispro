import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/script", () => ({
  default: (props: { id?: string; children?: string }) =>
    createElement("script", { id: props.id }, props.children),
}));

import { LandingConsent } from "./LandingConsent";
import { MetaPixelNoscript, MetaPixelScript } from "./MetaPixel";
import { LEGISPRO_META_PIXEL_ID } from "@/lib/landing/meta-consent";
import type { MarketingConsent } from "@/lib/landing/meta-consent";

function markup(consent: MarketingConsent | null) {
  return renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(LandingConsent, { initial: consent }),
      createElement(MetaPixelScript, { initial: consent }),
      consent === "granted" ? createElement(MetaPixelNoscript) : null,
    ),
  );
}

describe("Pixel da landing no HTML", () => {
  it("sem decisão: banner no formato da LeadForge e nenhum tráfego da Meta", () => {
    const out = markup(null);
    expect(out).toContain("Sua privacidade é importante para nós");
    expect(out).toContain("Aceitar todos");
    expect(out).toContain("Rejeitar opcionais");
    expect(out).toContain("Configurar preferências");
    expect(out).not.toContain("facebook");
    expect(out).not.toContain(LEGISPRO_META_PIXEL_ID);
  });

  it("recusa: sem banner, sem Pixel e sem beacon", () => {
    const out = markup("denied");
    expect(out).not.toContain("Aceitar todos");
    expect(out).not.toContain("facebook");
    expect(out).not.toContain(LEGISPRO_META_PIXEL_ID);
  });

  it("aceite: PageView e beacon, sem pedir a decisão de novo", () => {
    const out = markup("granted");
    expect(out).not.toContain("Aceitar todos");
    expect(out).toContain(`fbq('init','${LEGISPRO_META_PIXEL_ID}')`);
    expect(out).toContain("fbq('track','PageView')");
    expect(out).toContain("www.facebook.com/tr");
    expect(out).toContain(`id=${LEGISPRO_META_PIXEL_ID}`);
    expect(out).toContain("noscript=1");
    expect(out).not.toContain("Purchase");
    expect(out).not.toContain("Aceitar");
  });
});
