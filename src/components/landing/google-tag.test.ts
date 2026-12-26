import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/script", () => ({
  default: (props: { id?: string; children?: string }) =>
    createElement("script", { id: props.id }, props.children),
}));

import { GoogleTag, GoogleTagNoscript } from "./GoogleTag";
import {
  GTM_ID,
  buildGoogleTagScript,
  googleConsent,
} from "@/lib/landing/google-tag";
import type { MarketingConsent } from "@/lib/landing/meta-consent";

function markup(consent: MarketingConsent | null) {
  return renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(GoogleTag, { initial: consent }),
      consent === "granted" ? createElement(GoogleTagNoscript) : null,
    ),
  );
}

describe("Google Tag da landing", () => {
  it("sem aceite não carrega o GTM", () => {
    expect(markup(null)).not.toContain("googletagmanager.com");
    expect(markup("denied")).not.toContain("googletagmanager.com");
  });

  it("com aceite inclui o dataLayer, o gtag e o container", () => {
    const out = markup("granted");
    const script = buildGoogleTagScript(GTM_ID);
    expect(script).toContain("window.dataLayer=window.dataLayer||[]");
    expect(script).toContain("function gtag()");
    expect(script).toContain("gtag('js',new Date())");
    expect(script).toContain(
      `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`,
    );
    expect(out).toContain(`gtm.js?id=${GTM_ID}`);
    expect(out).toContain(`ns.html?id=${GTM_ID}`);
  });

  it("Consent Mode v2: nega os quatro sinais antes de carregar e atualiza no aceite", () => {
    const script = buildGoogleTagScript(GTM_ID);
    const order = [
      script.indexOf("gtag('consent','default'"),
      script.indexOf("gtag('consent','update'"),
      script.indexOf("gtm.js?id="),
    ];
    expect(order[0]).toBeGreaterThan(0);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(Object.keys(googleConsent("denied")).sort()).toEqual([
      "ad_personalization",
      "ad_storage",
      "ad_user_data",
      "analytics_storage",
    ]);
    expect(script).toContain('"analytics_storage":"denied"');
    expect(script).toContain('"analytics_storage":"granted"');
  });

  it("recusa um id que não seja de container", () => {
    expect(() => buildGoogleTagScript("G-ABC123")).toThrow(/inválido/);
  });
});
