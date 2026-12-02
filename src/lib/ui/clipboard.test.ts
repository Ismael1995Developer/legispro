import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./clipboard";

const execResultFor = (result: boolean | "throw") => {
  const area = {
    value: "",
    style: {} as Record<string, string>,
    setAttribute: vi.fn(),
    select: vi.fn(),
    setSelectionRange: vi.fn(),
  };
  vi.stubGlobal("document", {
    createElement: vi.fn(() => area),
    body: { appendChild: vi.fn(), removeChild: vi.fn() },
    execCommand: vi.fn(() => {
      if (result === "throw") throw new Error("negado");
      return result;
    }),
  });
  return area;
};

afterEach(() => vi.unstubAllGlobals());

describe("copyText", () => {
  it("sem navegador ou sem texto: false, sem lançar", async () => {
    expect(await copyText("x")).toBe(false); // ambiente node: sem window
    vi.stubGlobal("window", {});
    expect(await copyText("")).toBe(false);
  });

  it("usa a API assíncrona quando existe", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyText("0001234-03.2026.8.26.0100")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("0001234-03.2026.8.26.0100");
  });

  it("API negada: cai para execCommand", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("negado")) },
    });
    const area = execResultFor(true);
    expect(await copyText("abc")).toBe(true);
    expect(area.value).toBe("abc");
  });

  it("tudo falha: false", async () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {});
    execResultFor("throw");
    expect(await copyText("abc")).toBe(false);
    execResultFor(false);
    expect(await copyText("abc")).toBe(false);
  });
});
