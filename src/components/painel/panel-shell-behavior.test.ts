import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PANEL_LG_MIN_PX,
  isPanelDesktopViewport,
  lockBodyScroll,
  restoreBodyOverflow,
} from "./panel-shell-behavior";

describe("panel-shell-behavior (FQ-001)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("trata >= lg (1024) como desktop", () => {
    expect(PANEL_LG_MIN_PX).toBe(1024);
    expect(isPanelDesktopViewport(1023)).toBe(false);
    expect(isPanelDesktopViewport(1024)).toBe(true);
    expect(isPanelDesktopViewport(1440)).toBe(true);
  });

  it("lockBodyScroll guarda o overflow anterior e restaura", () => {
    const body = { style: { overflow: "auto" } };
    vi.stubGlobal("document", { body });

    const previous = lockBodyScroll();
    expect(previous).toBe("auto");
    expect(body.style.overflow).toBe("hidden");

    restoreBodyOverflow(previous);
    expect(body.style.overflow).toBe("auto");
  });

  it("restoreBodyOverflow aceita string vazia (estado inicial)", () => {
    const body = { style: { overflow: "hidden" } };
    vi.stubGlobal("document", { body });
    restoreBodyOverflow("");
    expect(body.style.overflow).toBe("");
  });
});
