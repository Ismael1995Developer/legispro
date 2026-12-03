import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** Remove comentários para olhar só as regras. */
const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("globals.css — sem regra global em <header> (A5.7)", () => {
  it("nenhum seletor estiliza a tag header solta", () => {
    // `header {`, `header,`, `header:not(...)`, `header .x` — só vale o
    // atributo/ classe do painel (`[data-panel-header]`).
    const bare = rules.match(/(^|[\s,{}>+~])header(?![\w-])(?!\])/gm) ?? [];
    expect(bare).toEqual([]);
  });

  it("o cabeçalho do painel continua marcado para o design system", () => {
    expect(rules).toContain("[data-panel-header]");
  });
});
