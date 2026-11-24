import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/script", () => ({
  default: (props: { id?: string; children?: string }) =>
    createElement("script", { id: props.id }, props.children),
}));

import { GoogleTag, GoogleTagNoscript } from "./GoogleTag";
import { GTM_ID, buildGoogleTagScript } from "@/lib/landing/google-tag";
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

  it("recusa um id que não seja de container", () => {
    expect(() => buildGoogleTagScript("G-ABC123")).toThrow(/inválido/);
  });
});
