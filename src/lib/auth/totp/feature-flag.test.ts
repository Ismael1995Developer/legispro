import { describe, it, expect } from "vitest";
import { isTotpFeatureEnabled } from "./feature-flag";

describe("isTotpFeatureEnabled", () => {
  it("default DESATIVADO quando a env var está ausente", () => {
    expect(isTotpFeatureEnabled({})).toBe(false);
  });

  it("desativado para qualquer valor que não seja a string 'true'", () => {
    expect(isTotpFeatureEnabled({ TOTP_2FA_ENABLED: "1" })).toBe(false);
    expect(isTotpFeatureEnabled({ TOTP_2FA_ENABLED: "TRUE" })).toBe(false);
    expect(isTotpFeatureEnabled({ TOTP_2FA_ENABLED: "false" })).toBe(false);
  });

  it("ativado só com a string exata 'true'", () => {
    expect(isTotpFeatureEnabled({ TOTP_2FA_ENABLED: "true" })).toBe(true);
  });
});
