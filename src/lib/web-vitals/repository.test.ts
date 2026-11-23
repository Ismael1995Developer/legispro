import { describe, expect, it } from "vitest";
import { normalizeVitalPage, webVitalSchema } from "./repository";

describe("Web Vitals — entrada (Feature-046.9)", () => {
  it("página sem query nem âncora, ids agrupados em :id", () => {
    expect(normalizeVitalPage("/painel/clientes/123?tab=processos#x")).toBe(
      "/painel/clientes/:id",
    );
    expect(
      normalizeVitalPage("/painel/acoes/cmwnccd9i00004vleo7x107fy/editar"),
    ).toBe("/painel/acoes/:id/editar");
    expect(normalizeVitalPage("/")).toBe("/");
  });

  it("aceita só LCP, INP e CLS com valor válido", () => {
    const ok = { metrica: "LCP", valor: 2512, pagina: "/", nota: "good" };
    expect(webVitalSchema.safeParse(ok).success).toBe(true);
    expect(webVitalSchema.safeParse({ ...ok, metrica: "FCP" }).success).toBe(
      false,
    );
    expect(webVitalSchema.safeParse({ ...ok, valor: -1 }).success).toBe(false);
    expect(
      webVitalSchema.safeParse({ ...ok, pagina: "https://x.test/" }).success,
    ).toBe(false);
  });
});
