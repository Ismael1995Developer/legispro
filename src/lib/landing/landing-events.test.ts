import { afterEach, describe, expect, it, vi } from "vitest";
import { trackLandingInteraction } from "./landing-events";

function browser(consent: string | null) {
  const gtag = vi.fn();
  const fbq = vi.fn();
  vi.stubGlobal("window", { gtag, fbq });
  vi.stubGlobal("document", {
    cookie: consent ? `lp_mkt_consent=${consent}` : "",
  });
  return { gtag, fbq };
}

afterEach(() => vi.unstubAllGlobals());

describe("eventos do funil", () => {
  it("com aceite saem com nome e parâmetros padronizados, uma vez só", () => {
    const { gtag, fbq } = browser("granted");
    trackLandingInteraction("start_trial_click", { placement: "hero" });
    trackLandingInteraction("whatsapp_demo_click", { placement: "final" });
    trackLandingInteraction("select_plan", {
      plan_name: "Plus",
      cycle: "yearly",
    });
    expect(gtag.mock.calls).toEqual([
      ["event", "start_trial_click", { placement: "hero" }],
      ["event", "whatsapp_demo_click", { placement: "final" }],
      ["event", "select_plan", { plan_name: "Plus", cycle: "yearly" }],
    ]);
    expect(fbq).toHaveBeenCalledTimes(3);
  });

  it("sem decisão ou com recusa nada sai", () => {
    for (const consent of [null, "denied"]) {
      const { gtag, fbq } = browser(consent);
      trackLandingInteraction("start_trial_click", { placement: "hero" });
      expect(gtag).not.toHaveBeenCalled();
      expect(fbq).not.toHaveBeenCalled();
    }
  });
});
