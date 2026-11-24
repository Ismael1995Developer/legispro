import { describe, expect, it } from "vitest";
import { safePanelHref } from "./panel-href";

describe("safePanelHref", () => {
  it("aceita só caminho do painel", () => {
    expect(safePanelHref("/painel/clientes")).toBe("/painel/clientes");
    expect(safePanelHref("/painel/configuracoes/publicacoes")).toBe(
      "/painel/configuracoes/publicacoes",
    );
  });
  it("recusa host, esquema, barras duplas e caminhos de fora", () => {
    for (const v of [
      "//evil.test",
      "https://x.test",
      "/painel//x",
      "/outro",
      "javascript:1",
      "/painel/x?a=1",
      "/painel/../x",
      "",
    ]) {
      expect(safePanelHref(v)).toBeNull();
    }
  });
});
