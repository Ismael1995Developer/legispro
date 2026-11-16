import { describe, expect, it } from "vitest";
import { leadforgeEntryUrl } from "./leadforge-entry";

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
