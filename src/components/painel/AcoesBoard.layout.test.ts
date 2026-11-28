import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const board = readFileSync(
  join(process.cwd(), "src/components/painel/AcoesBoard.tsx"),
  "utf8",
);
const shell = readFileSync(
  join(process.cwd(), "src/components/painel/PanelShell.tsx"),
  "utf8",
);
const processos = readFileSync(
  join(process.cwd(), "src/components/painel/ProcessosList.tsx"),
  "utf8",
);
const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

describe("FQ-008 — AcoesBoard altura via shell", () => {
  it("não calcula altura com 100dvh na página do quadro", () => {
    expect(board).not.toMatch(/h-\[calc\(100dvh/);
    expect(board).toContain("flex-1");
    expect(board).toContain("data-preserve-flex-height");
  });

  it("main do PanelShell propaga altura com flex-col", () => {
    expect(shell).toMatch(/id="main-content"[\s\S]*flex-col/);
  });
});

describe("FQ-009 — ProcessosList overflow local", () => {
  it("filtros e tabela usam min-w-0 e scroll horizontal local", () => {
    expect(processos).toContain("min-w-0");
    expect(processos).toContain("overflow-x-auto");
    expect(processos).toContain("overscroll-x-contain");
    expect(processos).toContain("min-w-[40rem]");
  });
});

describe("FQ-007 — overflow-x no mobile", () => {
  it("usa clip em vez de hidden no html/body", () => {
    expect(css).toMatch(/overflow-x:\s*clip/);
    expect(css).not.toMatch(
      /html,\s*body\s*\{\s*overflow-x:\s*hidden/,
    );
  });
});
