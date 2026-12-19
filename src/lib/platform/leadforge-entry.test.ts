import { describe, expect, it } from "vitest";
import { leadforgeEntryUrl, leadforgeSocialVias } from "./leadforge-entry";

describe("leadforgeEntryUrl (033.D2)", () => {
  it("monta o endereço de entrada na LeadForge só com https (ou http em loopback)", () => {
    expect(
      leadforgeEntryUrl({
        LEADFORGE_BRIDGE_URL: "https://leadforgedigital.com.br/",
      }),
    ).toBe("https://leadforgedigital.com.br/api/saas/legispro/entrar");
    expect(
      leadforgeEntryUrl({ LEADFORGE_BRIDGE_URL: "http://localhost:3000" }),
    ).toBe("http://localhost:3000/api/saas/legispro/entrar");
  });

  it("valor ausente, http público ou lixo não vira redirect", () => {
    for (const bad of [
      undefined,
      "",
      "http://leadforgedigital.com.br",
      "javascript:alert(1)",
      "lixo",
    ]) {
      expect(leadforgeEntryUrl({ LEADFORGE_BRIDGE_URL: bad })).toBeNull();
    }
  });
});

describe("login social pela LeadForge (076.8)", () => {
  const BRIDGE = { LEADFORGE_BRIDGE_URL: "https://leadforgedigital.com.br" };
  const ON = { ...BRIDGE, SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED: "true" };

  it("desligado por padrão; ligado só com a flag e a ponte válida; só o Google", () => {
    expect(leadforgeSocialVias(BRIDGE)).toEqual([]);
    expect(
      leadforgeSocialVias({
        ...BRIDGE,
        SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED: "1",
      }),
    ).toEqual([]);
    expect(
      leadforgeSocialVias({ SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED: "true" }),
    ).toEqual([]);
    expect(leadforgeSocialVias(ON)).toEqual(["google"]);
  });

  it("`via` só vai junto quando o provedor é oferecido; o resto é ignorado", () => {
    const entry = "https://leadforgedigital.com.br/api/saas/legispro/entrar";
    expect(leadforgeEntryUrl(ON, "google")).toBe(`${entry}?via=google`);
    expect(leadforgeEntryUrl(BRIDGE, "google")).toBe(entry);
    for (const bad of [
      "microsoft",
      "Google",
      "https://evil.test",
      "google&next=//evil.test",
      "",
      null,
      undefined,
    ]) {
      expect(leadforgeEntryUrl(ON, bad)).toBe(entry);
    }
  });
});
