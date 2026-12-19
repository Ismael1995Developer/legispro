import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "./route";

// Feature-076.8 — "Continuar com o Google" passa por esta rota.

const KEYS = ["LEADFORGE_BRIDGE_URL", "SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED"];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const go = (query: string) =>
  GET(
    new NextRequest(
      `https://legispro.exemplo.test/painel/login/leadforge${query}`,
    ),
  );

describe("/painel/login/leadforge com via (076.8)", () => {
  it("ligado: leva à ponte da LeadForge com via=google (303)", () => {
    process.env.LEADFORGE_BRIDGE_URL = "https://leadforgedigital.com.br";
    process.env.SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED = "true";
    const res = go("?via=google");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(
      "https://leadforgedigital.com.br/api/saas/legispro/entrar?via=google",
    );
  });

  it("valor fora da lista ou login social desligado: ponte sem via, nunca outro destino", () => {
    process.env.LEADFORGE_BRIDGE_URL = "https://leadforgedigital.com.br";
    process.env.SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED = "true";
    for (const q of ["?via=https%3A%2F%2Fevil.test", "?via=microsoft", ""]) {
      expect(go(q).headers.get("location")).toBe(
        "https://leadforgedigital.com.br/api/saas/legispro/entrar",
      );
    }
    delete process.env.SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED;
    expect(go("?via=google").headers.get("location")).toBe(
      "https://leadforgedigital.com.br/api/saas/legispro/entrar",
    );
  });

  it("sem ponte configurada: volta ao login com aviso", () => {
    delete process.env.LEADFORGE_BRIDGE_URL;
    process.env.SOCIAL_LOGIN_VIA_LEADFORGE_ENABLED = "true";
    const target = new URL(go("?via=google").headers.get("location")!);
    expect(`${target.pathname}${target.search}`).toBe(
      "/painel/login?acesso=indisponivel",
    );
  });
});
