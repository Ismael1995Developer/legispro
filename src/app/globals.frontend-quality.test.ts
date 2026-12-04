import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

describe("globals.css — mitigações FQ-003/004/005", () => {
  it("FQ-003: text-shadow de .text-white é isento em superfícies escuras do painel", () => {
    expect(css).toMatch(/\[data-surface="dark"\]\s*\.text-white/);
    expect(css).toMatch(/\[data-panel-shell\]\s*\.text-white/);
    expect(css).toMatch(/text-shadow:\s*none\s*!important/);
  });

  it("FQ-004: alvos de toque 44px excluem header/sidebar densos", () => {
    expect(css).toMatch(/data-panel-header/);
    expect(css).toMatch(/data-compact-touch/);
    expect(css).toMatch(/data-surface="dark"/);
  });

  it("FQ-005: shell do painel tem altura de viewport sem regra de isenção", () => {
    // Hotfix de layout: a regra legada `.flex.flex-col { height:auto
    // !important }` saiu; o shell não precisa mais ser isento dela.
    const shell = readFileSync(
      join(process.cwd(), "src/components/painel/PanelShell.tsx"),
      "utf8",
    );
    expect(shell).toMatch(/data-panel-shell[\s\S]*min-h-\[100dvh\]/);
    expect(css).not.toMatch(/(^|[\s,}])\.flex\.flex-col\s*\{/m);
  });
});
