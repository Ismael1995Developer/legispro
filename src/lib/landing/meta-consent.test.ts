import { describe, expect, it } from "vitest";
import {
  buildLandingPixelScript,
  consumeLandingPageView,
  LANDING_PAGEVIEW_KEY,
  LEGISPRO_META_PIXEL_ID,
  consentCookieDomain,
  marketingConsentCookie,
  META_CONSENT_COOKIE,
  parseMarketingConsent,
  readCookie,
} from "./meta-consent";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("consentimento de marketing da landing", () => {
  it("só aceita granted ou denied", () => {
    expect(parseMarketingConsent("granted")).toBe("granted");
    expect(parseMarketingConsent("denied")).toBe("denied");
    expect(parseMarketingConsent(undefined)).toBeNull();
    expect(parseMarketingConsent("true")).toBeNull();
    expect(parseMarketingConsent("granted; Domain=.evil.test")).toBeNull();
  });

  it("fora da LeadForge o cookie fica no host, sem Domain", () => {
    const cookie = marketingConsentCookie("denied", true);
    expect(cookie.startsWith(`${META_CONSENT_COOKIE}=denied`)).toBe(true);
    expect(cookie).toContain("Secure");
    expect(cookie).not.toContain("Domain=");
    expect(marketingConsentCookie("granted", false)).not.toContain("Secure");
    expect(consentCookieDomain("localhost")).toBeNull();
    expect(consentCookieDomain("evil-leadforgedigital.com.br")).toBeNull();
  });

  it("no domínio da LeadForge a decisão chega ao checkout", () => {
    expect(consentCookieDomain("legispro.leadforgedigital.com.br")).toBe(
      ".leadforgedigital.com.br",
    );
    expect(consentCookieDomain("leadforgedigital.com.br")).toBe(
      ".leadforgedigital.com.br",
    );
    const cookie = marketingConsentCookie(
      "granted",
      true,
      ".leadforgedigital.com.br",
    );
    expect(cookie).toContain("Domain=.leadforgedigital.com.br");
    expect(cookie).toContain(`${META_CONSENT_COOKIE}=granted`);
    expect(marketingConsentCookie("granted", true, ".evil.test")).not.toContain(
      "Domain=",
    );
  });

  it("lê o valor certo no meio de outros cookies", () => {
    expect(
      readCookie(
        "_fbp=fb.1.1.a; lp_mkt_consent=granted; tema=claro",
        META_CONSENT_COOKIE,
      ),
    ).toBe("granted");
  });
});

describe("PageView uma vez por aba", () => {
  it("a primeira leitura dispara e a recarga, com o mesmo storage, não", () => {
    const storage = memoryStorage();
    expect(consumeLandingPageView(storage)).toBe(true);
    expect(consumeLandingPageView(storage)).toBe(false);
    expect(storage.getItem(LANDING_PAGEVIEW_KEY)).toBe("1");
  });

  it("o snippet usa o dataset da landing, o mesmo marcador, e não mede compra", () => {
    const script = buildLandingPixelScript(LEGISPRO_META_PIXEL_ID);
    expect(script).toContain(`fbq('init','${LEGISPRO_META_PIXEL_ID}')`);
    expect(script).toContain("fbq('consent','grant')");
    expect(script).toContain(
      `sessionStorage.getItem('${LANDING_PAGEVIEW_KEY}')!=='1'`,
    );
    expect(script).toContain("fbq('track','PageView')");
    expect(script).not.toContain("Purchase");
    expect(script).not.toContain("ViewContent");
    expect(script).not.toContain("value");
    expect(script).not.toContain("currency");
    expect(script).not.toContain("NEXT_PUBLIC_FB_PIXEL_ID");
  });

  it("recusa pixel id que não seja só dígitos", () => {
    expect(() => buildLandingPixelScript("1484249093573500';alert(1)")).toThrow(
      /inválido/,
    );
  });
});
