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
  it("sem decisão: banner com os dois botões iguais e nenhum tráfego da Meta", () => {
    const out = markup(null);
    expect(out).toContain("Aceitar");
    expect(out).toContain("Recusar");
    const classes = [...out.matchAll(/<button[^>]*class="([^"]*)"/g)].map(
      (match) => match[1],
    );
    expect(classes).toHaveLength(2);
    expect(classes[0]).toBe(classes[1]);
    expect(out).not.toContain("facebook");
    expect(out).not.toContain(LEGISPRO_META_PIXEL_ID);
    expect(out).not.toContain("Revogar");
  });

  it("recusa: sem banner, sem Pixel e sem beacon", () => {
    const out = markup("denied");
    expect(out).not.toContain("Aceitar");
    expect(out).not.toContain("facebook");
    expect(out).not.toContain(LEGISPRO_META_PIXEL_ID);
  });

  it("aceite: PageView, beacon e o botão de revogar", () => {
    const out = markup("granted");
    expect(out).toContain("Revogar rastreamento de marketing");
    expect(out).toContain(`fbq('init','${LEGISPRO_META_PIXEL_ID}')`);
    expect(out).toContain("fbq('track','PageView')");
    expect(out).toContain("www.facebook.com/tr");
    expect(out).toContain(`id=${LEGISPRO_META_PIXEL_ID}`);
    expect(out).toContain("noscript=1");
    expect(out).not.toContain("Purchase");
    expect(out).not.toContain("Aceitar");
  });
});
