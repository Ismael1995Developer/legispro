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

  it("FQ-005: shell do painel recupera min-height de viewport", () => {
    expect(css).toMatch(/\[data-panel-shell\]\.flex\.flex-col/);
    expect(css).toMatch(/min-height:\s*100dvh\s*!important/);
    expect(css).toMatch(/\[data-panel-shell\]\s*\.min-h-0/);
  });
});
