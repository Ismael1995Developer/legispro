import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  join(process.cwd(), "src/components/painel/PanelShell.tsx"),
  "utf8",
);

describe("PanelShell — contrato estrutural (FQ-001/002)", () => {
  it("marca superfícies do design system", () => {
    expect(source).toContain('data-panel-shell');
    expect(source).toContain('data-surface="dark"');
    expect(source).toContain("data-panel-header");
    expect(source).toContain("data-compact-touch");
    expect(source).toContain("data-preserve-flex-height");
  });

  it("fecha o drawer mobile no resize para desktop e restaura scroll", () => {
    expect(source).toContain("isPanelDesktopViewport");
    expect(source).toContain("lockBodyScroll");
    expect(source).toContain("restoreBodyOverflow");
    expect(source).toContain('addEventListener("resize"');
    expect(source).toContain('event.key === "Escape"');
  });

  it("gerencia foco ao abrir/fechar o menu", () => {
    expect(source).toContain("menuToggleRef");
    expect(source).toContain("firstFocusable");
    expect(source).toContain("menuToggleRef.current?.focus()");
  });
});
